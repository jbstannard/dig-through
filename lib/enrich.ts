/**
 * Optional extras from free, key-less third parties: a street-level name for
 * the spot you surface at, and what the weather is doing there right now.
 *
 * Every function here fails soft. If OpenStreetMap or Open-Meteo is slow, rate
 * limiting us, or down, the site still answers the question — it just says a
 * little less. Nothing in the main result path waits on these.
 */

const TIMEOUT_MS = 4000

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://digthrough.app"
const CONTACT = process.env.CONTACT_EMAIL || "hello@digthrough.app"

/** Nominatim's usage policy requires a real, identifying User-Agent. */
const USER_AGENT = `DigThrough/1.0 (${SITE}; ${CONTACT})`

async function getJson<T>(url: string, revalidate: number): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate },
    })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

// ── Geocoding ───────────────────────────────────────────────────────────────

export type GeocodeHit = {
  name: string
  detail: string
  lat: number
  lon: number
  source: "osm" | "atlas"
}

type NominatimPlace = {
  lat: string
  lon: string
  name?: string
  display_name: string
  addresstype?: string
  type?: string
}

/** Free-text search: "scarborough beach", "eiffel tower", "SW1A 1AA". */
export async function geocode(query: string, limit = 6): Promise<GeocodeHit[]> {
  const url =
    "https://nominatim.openstreetmap.org/search" +
    `?q=${encodeURIComponent(query)}&format=jsonv2&limit=${limit}&accept-language=en`

  const results = await getJson<NominatimPlace[]>(url, 60 * 60 * 24 * 30)
  if (!results) return []

  return results.map((place) => {
    const parts = place.display_name.split(", ")
    return {
      name: place.name || parts[0],
      detail: parts.slice(place.name ? 0 : 1).join(", "),
      lat: Number(place.lat),
      lon: Number(place.lon),
      source: "osm" as const,
    }
  })
}

type NominatimReverse = { name?: string; display_name?: string; address?: Record<string, string> }

/** What is actually at these coordinates — a village, a farm, a mountain. */
export async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  const url =
    "https://nominatim.openstreetmap.org/reverse" +
    `?lat=${lat}&lon=${lon}&format=jsonv2&zoom=14&accept-language=en`

  const result = await getJson<NominatimReverse>(url, 60 * 60 * 24 * 30)
  if (!result?.address) return null

  const a = result.address
  const locality =
    a.village ?? a.hamlet ?? a.town ?? a.city ?? a.suburb ?? a.municipality ?? a.county
  const region = a.state ?? a.region ?? a.province
  return [locality, region, a.country].filter(Boolean).join(", ") || result.display_name || null
}

// ── Weather ─────────────────────────────────────────────────────────────────

export type Weather = {
  temperatureC: number
  windKph: number
  isDay: boolean
  code: number
  description: string
  timezone: string
  localTime: string
}

/** WMO weather interpretation codes, in plain English. */
const WMO: Record<number, string> = {
  0: "clear skies", 1: "mostly clear", 2: "partly cloudy", 3: "overcast",
  45: "fog", 48: "freezing fog", 51: "light drizzle", 53: "drizzle", 55: "heavy drizzle",
  56: "freezing drizzle", 57: "freezing drizzle", 61: "light rain", 63: "rain", 65: "heavy rain",
  66: "freezing rain", 67: "freezing rain", 71: "light snow", 73: "snow", 75: "heavy snow",
  77: "snow grains", 80: "rain showers", 81: "rain showers", 82: "violent rain showers",
  85: "snow showers", 86: "heavy snow showers", 95: "a thunderstorm",
  96: "a thunderstorm with hail", 99: "a thunderstorm with hail",
}

type OpenMeteo = {
  timezone?: string
  current?: {
    time?: string
    temperature_2m?: number
    weather_code?: number
    is_day?: number
    wind_speed_10m?: number
  }
}

export async function weatherAt(lat: number, lon: number): Promise<Weather | null> {
  const url =
    "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    "&current=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=auto"

  const data = await getJson<OpenMeteo>(url, 60 * 15)
  const current = data?.current
  if (!data || !current || typeof current.temperature_2m !== "number") return null

  const code = current.weather_code ?? 0
  return {
    temperatureC: Math.round(current.temperature_2m),
    windKph: Math.round(current.wind_speed_10m ?? 0),
    isDay: current.is_day === 1,
    code,
    description: WMO[code] ?? "hard to say",
    timezone: data.timezone ?? "UTC",
    localTime: current.time?.slice(11, 16) ?? "",
  }
}

// ── Elevation ───────────────────────────────────────────────────────────────

/** Height above sea level in metres. Reads 0 over open water. */
export async function elevationAt(lat: number, lon: number): Promise<number | null> {
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}`
  const data = await getJson<{ elevation?: number[] }>(url, 60 * 60 * 24 * 365)
  const value = data?.elevation?.[0]
  return typeof value === "number" ? Math.round(value) : null
}
