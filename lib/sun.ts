/**
 * Where the sun is, computed rather than fetched.
 *
 * The single best fact about your antipode is that it is night there when it is
 * day here — so it would be daft to make that fact depend on a weather API
 * being up. NOAA's solar position algorithm, good to about a minute.
 */
import type { LatLon } from "./geo"

const DEG = Math.PI / 180

function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5
}

type SolarPosition = { elevationDeg: number; declinationDeg: number; equationOfTimeMin: number }

export function solarPosition(date: Date, { lat, lon }: LatLon): SolarPosition {
  const d = julianDay(date) - 2451545.0

  const meanLongitude = (280.46646 + 0.9856474 * d) % 360
  const meanAnomaly = (357.52911 + 0.9856003 * d) % 360
  const eclipticLongitude =
    meanLongitude +
    1.914602 * Math.sin(meanAnomaly * DEG) +
    0.019993 * Math.sin(2 * meanAnomaly * DEG)
  const obliquity = 23.439291 - 0.0000004 * d

  const declination =
    Math.asin(Math.sin(obliquity * DEG) * Math.sin(eclipticLongitude * DEG)) / DEG

  // Equation of time: the sun runs up to ~16 minutes fast or slow against the clock.
  const y = Math.tan((obliquity / 2) * DEG) ** 2
  const equationOfTime =
    4 *
    (y * Math.sin(2 * meanLongitude * DEG) -
      2 * 0.016708634 * Math.sin(meanAnomaly * DEG) +
      4 * 0.016708634 * y * Math.sin(meanAnomaly * DEG) * Math.cos(2 * meanLongitude * DEG) -
      0.5 * y * y * Math.sin(4 * meanLongitude * DEG) -
      1.25 * 0.016708634 ** 2 * Math.sin(2 * meanAnomaly * DEG)) /
    DEG

  const utcMinutes = (date.getTime() / 60000) % 1440
  const trueSolarTime = (utcMinutes + equationOfTime + 4 * lon + 1440) % 1440
  const hourAngle = trueSolarTime / 4 - 180

  const elevation =
    Math.asin(
      Math.sin(lat * DEG) * Math.sin(declination * DEG) +
        Math.cos(lat * DEG) * Math.cos(declination * DEG) * Math.cos(hourAngle * DEG),
    ) / DEG

  return { elevationDeg: elevation, declinationDeg: declination, equationOfTimeMin: equationOfTime }
}

/**
 * The point on Earth with the sun directly overhead. Everything more than 90°
 * away from it is in darkness — which is how the globes get their night side.
 */
export function subsolarPoint(date: Date): LatLon {
  const { declinationDeg, equationOfTimeMin } = solarPosition(date, { lat: 0, lon: 0 })
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60
  const lon = (720 - utcMinutes - equationOfTimeMin) / 4
  return { lat: declinationDeg, lon: ((((lon + 180) % 360) + 360) % 360) - 180 }
}

export type SkyState = "day" | "golden" | "twilight" | "night"

export function skyState(elevationDeg: number): SkyState {
  if (elevationDeg > 6) return "day"
  if (elevationDeg > 0) return "golden"
  if (elevationDeg > -18) return "twilight"
  return "night"
}

export function describeSky(state: SkyState): string {
  switch (state) {
    case "day": return "broad daylight"
    case "golden": return "low golden sun"
    case "twilight": return "twilight"
    case "night": return "the dead of night"
  }
}

/**
 * Mean solar time — clock time as the sun sees it, before politics moved the
 * time zones around. Accurate enough to say "they're fast asleep", and it works
 * in the middle of the Pacific where no time zone applies.
 */
export function solarClock(date: Date, lon: number): { hours: number; minutes: number; label: string } {
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes()
  const local = (((utcMinutes + 4 * lon) % 1440) + 1440) % 1440
  const hours = Math.floor(local / 60)
  const minutes = Math.floor(local % 60)
  const suffix = hours < 12 ? "am" : "pm"
  const twelve = hours % 12 === 0 ? 12 : hours % 12
  return { hours, minutes, label: `${twelve}:${String(minutes).padStart(2, "0")} ${suffix}` }
}

export type Season = "spring" | "summer" | "autumn" | "winter"

/** Astronomical season, flipped for the southern hemisphere. */
export function season(date: Date, lat: number): Season {
  const northern: Season[] = ["winter", "winter", "spring", "spring", "spring", "summer",
    "summer", "summer", "autumn", "autumn", "autumn", "winter"]
  const s = northern[date.getUTCMonth()]
  if (lat >= 0) return s
  return ({ winter: "summer", summer: "winter", spring: "autumn", autumn: "spring" } as const)[s]
}
