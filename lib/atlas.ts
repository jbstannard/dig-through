/**
 * The offline atlas: country polygons, ocean/sea polygons and a 7,300-entry
 * gazetteer, plus the lookups the app runs against them.
 *
 * Everything here is bundled with the app. No API keys, no rate limits, no
 * network — which matters, because the whole point of this site is that one
 * person shares it and ten thousand people click it in an hour.
 *
 * Server-side only: the data is a few megabytes and has no business in a
 * browser bundle.
 */
import countriesData from "@/data/countries.json"
import marineData from "@/data/marine.json"
import placesData from "@/data/places.json"
import { dotToKm, toVector, type LatLon } from "./geo"

type Ring = number[][]
type Bbox = [number, number, number, number]

type Polygon = { rings: Ring[]; bbox: Bbox }

type Region = {
  name: string
  /** ISO 3166-1 alpha-2 for countries; "" for water. */
  iso2: string
  /** "ocean" | "sea" | "bay" | … for water; "" for countries. */
  kind: string
  polygons: Polygon[]
  bbox: Bbox
}

export type Place = {
  name: string
  admin1: string
  country: string
  iso2: string
  population: number
  lat: number
  lon: number
}

type GeoJsonFeature = {
  properties: Record<string, unknown>
  geometry: { type: string; coordinates: number[][][] | number[][][][] }
}

// ── Building the index ──────────────────────────────────────────────────────

function ringBbox(rings: Ring[]): Bbox {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const ring of rings) {
    for (const [x, y] of ring) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  return [minX, minY, maxX, maxY]
}

function mergeBbox(boxes: Bbox[]): Bbox {
  return [
    Math.min(...boxes.map((b) => b[0])),
    Math.min(...boxes.map((b) => b[1])),
    Math.max(...boxes.map((b) => b[2])),
    Math.max(...boxes.map((b) => b[3])),
  ]
}

function toRegion(feature: GeoJsonFeature, name: string, iso2: string, kind: string): Region {
  const raw =
    feature.geometry.type === "Polygon"
      ? [feature.geometry.coordinates as Ring[]]
      : (feature.geometry.coordinates as Ring[][])

  const polygons = raw.map((rings) => ({ rings, bbox: ringBbox(rings) }))
  return { name, iso2, kind, polygons, bbox: mergeBbox(polygons.map((p) => p.bbox)) }
}

/**
 * Even-odd ray casting in plate carrée. Natural Earth already splits its
 * polygons at the antimeridian, so treating lon/lat as a plane is safe here and
 * avoids the winding-order ambiguity that trips up spherical containment.
 */
function ringContains(ring: Ring, x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function bboxContains(bbox: Bbox, x: number, y: number): boolean {
  return x >= bbox[0] && x <= bbox[2] && y >= bbox[1] && y <= bbox[3]
}

function regionContains(region: Region, x: number, y: number): boolean {
  if (!bboxContains(region.bbox, x, y)) return false
  for (const polygon of region.polygons) {
    if (!bboxContains(polygon.bbox, x, y)) continue
    // Even-odd across every ring, rather than trusting that ring 0 is the
    // outline and the rest are holes. Antarctica arrives with a zero-area line
    // along 89.999°S as its first ring and the actual coastline second, which
    // would otherwise read as a hole and put the South Pole out at sea.
    let crossings = 0
    for (const ring of polygon.rings) if (ringContains(ring, x, y)) crossings++
    if (crossings % 2 === 1) return true
  }
  return false
}

/**
 * Every coastline vertex as a unit vector, so "how far to the nearest land" is
 * one pass of dot products rather than trigonometry per point.
 */
type VectorIndex = { xs: Float32Array; ys: Float32Array; zs: Float32Array; owner: Uint16Array }

function buildVectorIndex(regions: Region[]): VectorIndex {
  let count = 0
  for (const region of regions) {
    for (const polygon of region.polygons) for (const ring of polygon.rings) count += ring.length
  }
  const xs = new Float32Array(count)
  const ys = new Float32Array(count)
  const zs = new Float32Array(count)
  const owner = new Uint16Array(count)

  let i = 0
  regions.forEach((region, regionIndex) => {
    for (const polygon of region.polygons) {
      for (const ring of polygon.rings) {
        for (const [lon, lat] of ring) {
          const [x, y, z] = toVector({ lat, lon })
          xs[i] = x; ys[i] = y; zs[i] = z; owner[i] = regionIndex
          i++
        }
      }
    }
  })
  return { xs, ys, zs, owner }
}

function buildAtlas() {
  const countries = (countriesData.features as unknown as GeoJsonFeature[]).map((f) =>
    toRegion(f, String(f.properties.name), String(f.properties.iso2 ?? ""), ""),
  )

  // marine.json is pre-sorted smallest-first, so the first hit is the most
  // specific: the Bay of Biscay rather than the Atlantic that contains it.
  const water = (marineData.features as unknown as GeoJsonFeature[]).map((f) =>
    toRegion(f, String(f.properties.name), "", String(f.properties.kind ?? "sea")),
  )

  const places: Place[] = (placesData as unknown as [
    string, string, string, string, number, number, number,
  ][]).map(([name, admin1, country, iso2, population, lon, lat]) => ({
    name, admin1, country, iso2, population, lat, lon,
  }))

  const placeVectors = { xs: new Float32Array(places.length), ys: new Float32Array(places.length), zs: new Float32Array(places.length) }
  places.forEach((place, i) => {
    const [x, y, z] = toVector(place)
    placeVectors.xs[i] = x; placeVectors.ys[i] = y; placeVectors.zs[i] = z
  })

  return { countries, water, places, placeVectors, coastline: buildVectorIndex(countries) }
}

type Atlas = ReturnType<typeof buildAtlas>

let cached: Atlas | undefined
/** Built once per server process and reused across requests. */
export function atlas(): Atlas {
  cached ??= buildAtlas()
  return cached
}

// ── Lookups ─────────────────────────────────────────────────────────────────

/**
 * Exactly ±90° sits on the top and bottom edges of every polygon that reaches
 * the pole, where "is this inside?" has no answer — Antarctica would come back
 * as open water. A few metres in from the pole behaves itself.
 */
function probe({ lat, lon }: LatLon): [number, number] {
  return [lon, Math.max(-89.9, Math.min(89.9, lat))]
}

export function countryAt(point: LatLon): { name: string; iso2: string } | undefined {
  const [lon, lat] = probe(point)
  const hit = atlas().countries.find((c) => regionContains(c, lon, lat))
  return hit && { name: hit.name, iso2: hit.iso2 }
}

export function waterAt(point: LatLon): { name: string; kind: string } | undefined {
  const [lon, lat] = probe(point)
  const hit = atlas().water.find((w) => regionContains(w, lon, lat))
  return hit && { name: hit.name, kind: hit.kind }
}

export type NearestPlace = Place & { distanceKm: number }

/**
 * Nearest settlement. `minPopulation` lets the caller ask for somewhere a
 * person has actually heard of rather than the closest hamlet.
 */
export function nearestPlace(point: LatLon, minPopulation = 0): NearestPlace | undefined {
  const { places, placeVectors } = atlas()
  const [x, y, z] = toVector(point)
  let best = -Infinity
  let bestIndex = -1
  for (let i = 0; i < places.length; i++) {
    if (places[i].population < minPopulation) continue
    const dot = x * placeVectors.xs[i] + y * placeVectors.ys[i] + z * placeVectors.zs[i]
    if (dot > best) { best = dot; bestIndex = i }
  }
  if (bestIndex < 0) return undefined
  return { ...places[bestIndex], distanceKm: dotToKm(best) }
}

export type NearestLand = { lat: number; lon: number; country: string; iso2: string; distanceKm: number }

/** Nearest point on any coastline, for when you surface in open water. */
export function nearestLand(point: LatLon): NearestLand | undefined {
  const { coastline, countries } = atlas()
  const [x, y, z] = toVector(point)
  let best = -Infinity
  let bestIndex = -1
  for (let i = 0; i < coastline.xs.length; i++) {
    const dot = x * coastline.xs[i] + y * coastline.ys[i] + z * coastline.zs[i]
    if (dot > best) { best = dot; bestIndex = i }
  }
  if (bestIndex < 0) return undefined

  const country = countries[coastline.owner[bestIndex]]
  const vx = coastline.xs[bestIndex]
  const vy = coastline.ys[bestIndex]
  const vz = coastline.zs[bestIndex]
  return {
    lat: (Math.asin(vz) * 180) / Math.PI,
    lon: (Math.atan2(vy, vx) * 180) / Math.PI,
    country: country.name,
    iso2: country.iso2,
    distanceKm: dotToKm(best),
  }
}

/**
 * Offline place search. Backs up the online geocoder so the search box keeps
 * working when Nominatim is slow, rate-limiting us, or down.
 */
export function searchPlaces(query: string, limit = 5): Place[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const { places } = atlas()

  const scored: { place: Place; score: number }[] = []
  for (const place of places) {
    const name = place.name.toLowerCase()
    let score: number
    if (name === needle) score = 0
    else if (name.startsWith(needle)) score = 1
    else if (name.includes(needle)) score = 2
    else if (`${name}, ${place.country.toLowerCase()}`.includes(needle)) score = 3
    else continue
    // Break ties by population: "London" should mean the big one.
    scored.push({ place, score: score * 1e12 - place.population })
  }
  return scored
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((s) => s.place)
}
