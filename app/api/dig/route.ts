/**
 * The main answer. Entirely offline, so it stays fast under a traffic spike.
 */
import { dig } from "@/lib/dig"
import { clampLat, normalizeLon } from "@/lib/geo"

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const lat = Number(params.get("lat"))
  const lon = Number(params.get("lon"))

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return Response.json({ error: "lat and lon are required numbers" }, { status: 400 })
  }

  const label = (params.get("label") ?? "").slice(0, 120)
  const result = dig({ lat: clampLat(lat), lon: normalizeLon(lon) }, label)

  return Response.json(result, {
    headers: {
      // The answer only changes as the sun moves, so an hour at the edge is
      // plenty — and it means a viral spike mostly never reaches the function.
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  })
}
