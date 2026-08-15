/**
 * Spherical geometry. No dependencies, safe to import from client or server.
 */

export type LatLon = { lat: number; lon: number }

const DEG = Math.PI / 180
const EARTH_MEAN_RADIUS_KM = 6371.0088

/** Wrap a longitude into [-180, 180). */
export function normalizeLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180
}

export function clampLat(lat: number): number {
  return Math.max(-90, Math.min(90, lat))
}

/**
 * The point directly opposite through the centre of the Earth: flip the
 * hemisphere, then swing half a turn around the axis.
 */
export function antipode({ lat, lon }: LatLon): LatLon {
  return { lat: -clampLat(lat), lon: normalizeLon(lon + 180) }
}

/**
 * Geocentric radius on the WGS84 ellipsoid. The Earth is 21 km fatter at the
 * equator than at the poles, so "how far down is the other side" genuinely
 * depends on where you start — which makes it a better fact than 12,742.
 */
export function geocentricRadiusKm(lat: number): number {
  const a = 6378.137 // equatorial radius
  const b = 6356.752314245 // polar radius
  const p = lat * DEG
  const cos = Math.cos(p)
  const sin = Math.sin(p)
  const num = (a * a * cos) ** 2 + (b * b * sin) ** 2
  const den = (a * cos) ** 2 + (b * sin) ** 2
  return Math.sqrt(num / den)
}

/**
 * Length of the straight line between a point and its antipode. That line
 * passes through the centre, and the geocentric radius is the same at +lat and
 * -lat, so it is simply twice the radius under your feet.
 */
export function throughEarthKm(lat: number): number {
  return 2 * geocentricRadiusKm(lat)
}

/** Great-circle distance along the surface, in km. */
export function distanceKm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * DEG
  const dLon = (b.lon - a.lon) * DEG
  const lat1 = a.lat * DEG
  const lat2 = b.lat * DEG
  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2)
  return 2 * EARTH_MEAN_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Initial bearing from a to b, in degrees clockwise from north. */
export function bearingDeg(a: LatLon, b: LatLon): number {
  const lat1 = a.lat * DEG
  const lat2 = b.lat * DEG
  const dLon = (b.lon - a.lon) * DEG
  const y = Math.sin(dLon) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon)
  return (Math.atan2(y, x) / DEG + 360) % 360
}

const COMPASS = [
  "north", "north-north-east", "north-east", "east-north-east",
  "east", "east-south-east", "south-east", "south-south-east",
  "south", "south-south-west", "south-west", "west-south-west",
  "west", "west-north-west", "north-west", "north-north-west",
] as const

export function compassPoint(bearing: number): string {
  return COMPASS[Math.round((bearing % 360) / 22.5) % 16]
}

/** Unit vector on the sphere. Used for fast nearest-neighbour searches. */
export function toVector({ lat, lon }: LatLon): [number, number, number] {
  const p = lat * DEG
  const l = lon * DEG
  const c = Math.cos(p)
  return [c * Math.cos(l), c * Math.sin(l), Math.sin(p)]
}

/** Turn a dot product between unit vectors back into surface km. */
export function dotToKm(dot: number): number {
  return Math.acos(Math.max(-1, Math.min(1, dot))) * EARTH_MEAN_RADIUS_KM
}

// ── Formatting ──────────────────────────────────────────────────────────────

export function formatCoords({ lat, lon }: LatLon, dp = 4): string {
  const ns = lat >= 0 ? "N" : "S"
  const ew = lon >= 0 ? "E" : "W"
  return `${Math.abs(lat).toFixed(dp)}° ${ns}, ${Math.abs(lon).toFixed(dp)}° ${ew}`
}

export function formatKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`
  if (km < 10) return `${km.toFixed(1)} km`
  return `${Math.round(km).toLocaleString("en-GB")} km`
}

export function formatMiles(km: number): string {
  return `${Math.round(km * 0.621371).toLocaleString("en-GB")} miles`
}

/** Regional indicator pair, e.g. "GB" -> 🇬🇧. Empty string for unknown codes. */
export function flagEmoji(iso2: string): string {
  if (!/^[A-Za-z]{2}$/.test(iso2)) return ""
  return String.fromCodePoint(
    ...iso2
      .toUpperCase()
      .split("")
      .map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  )
}
