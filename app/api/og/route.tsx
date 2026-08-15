/**
 * The share card. This image is what actually travels — it gets pasted into
 * group chats far more often than the site gets typed into a browser — so it
 * carries the whole answer: a world map with both ends of the hole marked.
 */
import { geoEquirectangular, geoPath } from "d3-geo"
import type { GeoPermissibleObjects } from "d3-geo"
import { ImageResponse } from "next/og"
import { feature } from "topojson-client"
import landTopology from "world-atlas/land-110m.json"
import { dig } from "@/lib/dig"
import { clampLat, normalizeLon, type LatLon } from "@/lib/geo"

const WIDTH = 1200
const HEIGHT = 630
// The whole world sits in its own column, so a marker in the deep south is
// never buried under the headline.
const MAP_WIDTH = 540
const MAP_HEIGHT = 280
// Breathing room, so a marker out at 180° isn't sliced in half by the edge.
const MAP_PAD = 22

const projection = geoEquirectangular()
  .translate([MAP_WIDTH / 2, MAP_HEIGHT / 2])
  .scale((MAP_WIDTH - MAP_PAD * 2) / (2 * Math.PI))

// Built once per server process: every landmass as a single path.
const landPath =
  geoPath(projection)(
    feature(
      landTopology as never,
      (landTopology as never as { objects: { land: unknown } }).objects.land as never,
    ) as GeoPermissibleObjects,
  ) ?? ""

/**
 * Satori renders `<svg>` children as opaque markup rather than a React tree, so
 * the map is assembled as a string and handed over as an image.
 */
function mapImage(points: { point: LatLon; colour: string }[]): string {
  const markers = points
    .map(({ point, colour }) => {
      const projected = projection([point.lon, point.lat])
      if (!projected) return ""
      const [x, y] = projected
      return (
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="18" fill="${colour}" opacity="0.3"/>` +
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="${colour}" stroke="#fff" stroke-width="3"/>`
      )
    })
    .join("")

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_WIDTH}" height="${MAP_HEIGHT}" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}">` +
    `<path d="${landPath}" fill="#20486b" stroke="#356e9e" stroke-width="1"/>` +
    markers +
    `</svg>`

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const lat = Number(params.get("lat"))
  const lon = Number(params.get("lon"))
  const label = (params.get("q") ?? "").slice(0, 60)

  const hasPoint = Number.isFinite(lat) && Number.isFinite(lon)
  const result = hasPoint ? dig({ lat: clampLat(lat), lon: normalizeLon(lon) }, label) : null

  const heading = result
    ? `…you'd come up in ${result.headline.replace("You'd come up in ", "")}`
    : "Where would you come out?"
  const kicker = result
    ? `Dig straight down from ${result.origin.label}…`
    : "Dig straight down from anywhere on Earth"

  const image = mapImage(
    result
      ? [
          { point: { lat: result.origin.lat, lon: result.origin.lon }, colour: "#ff5a1f" },
          { point: { lat: result.target.lat, lon: result.target.lon }, colour: "#ffd166" },
        ]
      : [],
  )

  return new ImageResponse(
    (
      <div
        style={{
          width: WIDTH,
          height: HEIGHT,
          display: "flex",
          alignItems: "center",
          gap: 40,
          padding: "0 60px",
          background: "linear-gradient(150deg, #0a1626 0%, #132741 60%, #2b1a10 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 27, color: "#ffb27a" }}>{kicker}</div>
          <div
            style={{
              display: "flex",
              fontSize: heading.length > 44 ? 54 : 66,
              fontWeight: 800,
              color: "#ffffff",
              lineHeight: 1.07,
              marginTop: 16,
            }}
          >
            {heading}
          </div>
          <div style={{ display: "flex", fontSize: 25, color: "#8fa9c4", marginTop: 24 }}>
            digthrough.app
          </div>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} width={MAP_WIDTH} height={MAP_HEIGHT} alt="" />
      </div>
    ),
    { width: WIDTH, height: HEIGHT },
  )
}
