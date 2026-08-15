/**
 * Turns the raw Natural Earth / world-atlas downloads into the small, fast
 * files the app actually reads at runtime.
 *
 * Inputs (scripts/raw/, downloaded by `npm run data:fetch`):
 *   ne_10m_populated_places_simple.geojson  — ~7,300 named settlements
 *   ne_50m_geography_marine_polys.geojson   — oceans, seas, bays, straits
 *   node_modules/world-atlas/countries-50m.json — country polygons (TopoJSON)
 *
 * Outputs:
 *   data/places.json     — server-side gazetteer (tuples, not objects)
 *   data/marine.json     — server-side ocean/sea polygons
 *   data/countries.json  — server-side country polygons + ISO codes
 *   public/land-110m.json — coarse land for the client-side globes
 *
 * All three Natural Earth datasets are public domain. world-atlas is ISC.
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { feature } from "topojson-client"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const raw = (name) => JSON.parse(readFileSync(resolve(root, "scripts/raw", name), "utf8"))
const out = (name, value) => {
  const path = resolve(root, name)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(value))
  const kb = (readFileSync(path).length / 1024).toFixed(0)
  console.log(`  ${name.padEnd(24)} ${kb.padStart(6)} KB`)
}

/** Coordinates carry ~7 decimals of precision we have no use for. 4dp ≈ 11 m. */
const round = (n, dp = 4) => Number(n.toFixed(dp))
const roundDeep = (coords, dp = 4) =>
  typeof coords[0] === "number"
    ? [round(coords[0], dp), round(coords[1], dp)]
    : coords.map((c) => roundDeep(c, dp))

/** "SOUTHERN OCEAN" and "Ross Sea" both arrive; only one of them reads well. */
const titleCase = (name) =>
  name === name.toUpperCase()
    ? name
        .toLowerCase()
        .replace(/(^|[\s-])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase())
    : name

console.log("Preparing data…")

// ── Populated places ────────────────────────────────────────────────────────
const placesRaw = raw("ne_10m_populated_places_simple.geojson")
const isoByCountry = new Map()

const places = placesRaw.features
  .map((f) => {
    const p = f.properties
    const [lon, lat] = f.geometry.coordinates
    if (p.adm0name && p.iso_a2 && p.iso_a2 !== "-99") isoByCountry.set(p.adm0name, p.iso_a2)
    return [
      p.name ?? p.nameascii,
      p.adm1name ?? "",
      p.adm0name ?? "",
      p.iso_a2 && p.iso_a2 !== "-99" ? p.iso_a2 : "",
      Math.max(0, p.pop_max ?? 0),
      round(lon),
      round(lat),
    ]
  })
  .filter(([name]) => Boolean(name))

out("data/places.json", places)

// ── Marine polygons ─────────────────────────────────────────────────────────
// Sorted smallest-feature-first so a point inside the Bay of Biscay reports the
// bay rather than the North Atlantic that also contains it.
const marineRaw = raw("ne_50m_geography_marine_polys.geojson")
const bboxArea = (geometry) => {
  let minX = 180, minY = 90, maxX = -180, maxY = -90
  const walk = (c) => {
    if (typeof c[0] === "number") {
      minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0])
      minY = Math.min(minY, c[1]); maxY = Math.max(maxY, c[1])
    } else c.forEach(walk)
  }
  walk(geometry.coordinates)
  return (maxX - minX) * (maxY - minY)
}

const marine = marineRaw.features
  .filter((f) => f.properties.name && f.properties.featurecla !== "river")
  .map((f) => ({
    type: "Feature",
    properties: {
      name: titleCase(f.properties.name),
      kind: f.properties.featurecla,
      area: bboxArea(f.geometry),
    },
    geometry: { type: f.geometry.type, coordinates: roundDeep(f.geometry.coordinates, 3) },
  }))
  .sort((a, b) => a.properties.area - b.properties.area)

out("data/marine.json", { type: "FeatureCollection", features: marine })

// ── Country polygons ────────────────────────────────────────────────────────
const countriesTopo = JSON.parse(
  readFileSync(resolve(root, "node_modules/world-atlas/countries-50m.json"), "utf8"),
)
const countriesGeo = feature(countriesTopo, countriesTopo.objects.countries)

/**
 * Antarctica arrives in two useless halves: a coastline ring that closes itself
 * with a straight line across the map at about 84.4°S, and a separate zero-area
 * ring drawn along 89.999°S. Point-in-polygon on those as given puts the South
 * Pole — and everything within 500 km of it — out in open water.
 *
 * Everything below that closing line is continent, so the fix is to swap the
 * zero-area line for a band running from the pole up to exactly it. The band
 * meets the coastline ring along the same latitude without overlapping it, so
 * even-odd testing stays correct on both sides of the join.
 */
const POLE_EPSILON = 0.05

function closePolarCap(rings) {
  const isDegeneratePolar = (ring) => {
    const lats = ring.map(([, lat]) => lat)
    const min = Math.min(...lats)
    const max = Math.max(...lats)
    return max - min < POLE_EPSILON && Math.abs(min) > 90 - POLE_EPSILON
  }

  const degenerate = rings.findIndex(isDegeneratePolar)
  if (degenerate === -1) return rings

  const others = rings.filter((_, i) => i !== degenerate)
  if (!others.length) return rings

  // The coastline ring opens and closes at the same vertex, and the segment
  // joining them is the artificial edge we need to meet.
  const main = others.reduce((a, b) => (b.length > a.length ? b : a))
  const edge = main[0][1]
  const pole = rings[degenerate][0][1] < 0 ? -90 : 90

  return [...others, [[-180, pole], [180, pole], [180, edge], [-180, edge], [-180, pole]]]
}

let capped = 0
const countries = countriesGeo.features
  .filter((f) => f.properties?.name && f.geometry)
  .map((f) => {
    const isPolygon = f.geometry.type === "Polygon"
    const polygons = isPolygon ? [f.geometry.coordinates] : f.geometry.coordinates
    const fixed = polygons.map((rings) => {
      const closed = closePolarCap(rings)
      if (closed !== rings) capped++
      return closed
    })

    return {
      type: "Feature",
      properties: { name: f.properties.name, iso2: isoByCountry.get(f.properties.name) ?? "" },
      geometry: {
        type: f.geometry.type,
        coordinates: roundDeep(isPolygon ? fixed[0] : fixed, 3),
      },
    }
  })

const missingIso = countries.filter((c) => !c.properties.iso2).map((c) => c.properties.name)
out("data/countries.json", { type: "FeatureCollection", features: countries })
console.log(
  `  ${countries.length} countries (${missingIso.length} without an ISO code, ${capped} polar cap${capped === 1 ? "" : "s"} closed)`,
)

// ── Client globe ────────────────────────────────────────────────────────────
copyFileSync(
  resolve(root, "node_modules/world-atlas/land-110m.json"),
  resolve(root, "public/land-110m.json"),
)
console.log("  public/land-110m.json     copied")
console.log("Done.")
