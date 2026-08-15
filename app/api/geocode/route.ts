/**
 * Place search. Tries OpenStreetMap first, because people type things like
 * "scarborough beach" and "my nan's house in Filey", then falls back to the
 * bundled gazetteer so the box never simply stops working.
 */
import { searchPlaces } from "@/lib/atlas"
import { geocode, type GeocodeHit } from "@/lib/enrich"

/**
 * Nominatim asks for no more than one request a second. This keeps a lid on
 * what we send them per instance; the offline gazetteer covers anyone we turn
 * away, so a rate-limited visitor still gets results.
 */
const WINDOW_MS = 10_000
const MAX_PER_WINDOW = 8
const hits = new Map<string, { count: number; resetAt: number }>()

function withinRateLimit(key: string): boolean {
  const now = Date.now()
  const entry = hits.get(key)
  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS })
    if (hits.size > 5000) for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k)
    return true
  }
  entry.count++
  return entry.count <= MAX_PER_WINDOW
}

function fromAtlas(query: string): GeocodeHit[] {
  return searchPlaces(query, 6).map((place) => ({
    name: place.name,
    detail: [place.admin1, place.country].filter(Boolean).join(", "),
    lat: place.lat,
    lon: place.lon,
    source: "atlas" as const,
  }))
}

export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 120)
  if (query.length < 2) return Response.json({ results: [] })

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  const online = withinRateLimit(ip) ? await geocode(query) : []

  // Offline results fill any gap, skipping anywhere OSM already found.
  const seen = new Set(online.map((r) => `${r.name}|${r.lat.toFixed(1)}`))
  const offline = fromAtlas(query).filter((r) => !seen.has(`${r.name}|${r.lat.toFixed(1)}`))

  return Response.json(
    { results: [...online, ...offline].slice(0, 8) },
    { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } },
  )
}
