/**
 * The nice-to-haves for wherever you surfaced: what the place is actually
 * called, how high it is, and what the weather is doing there this minute.
 *
 * Split out from /api/dig on purpose — this one talks to other people's
 * servers, and the answer must never wait on those.
 */
import { elevationAt, reverseGeocode, weatherAt } from "@/lib/enrich"

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const lat = Number(params.get("lat"))
  const lon = Number(params.get("lon"))
  const onLand = params.get("land") === "1"

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return Response.json({ error: "lat and lon are required numbers" }, { status: 400 })
  }

  // Reverse geocoding open ocean returns nothing useful, so don't bother asking.
  const [address, weather, elevation] = await Promise.all([
    onLand ? reverseGeocode(lat, lon) : Promise.resolve(null),
    weatherAt(lat, lon),
    onLand ? elevationAt(lat, lon) : Promise.resolve(null),
  ])

  return Response.json(
    { address, weather, elevation },
    { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } },
  )
}
