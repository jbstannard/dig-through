/**
 * The answer. Takes a point on Earth and works out everything we can say about
 * the spot directly beneath it, on the far side of the planet.
 *
 * Deliberately offline: every field here comes from bundled data or arithmetic.
 * Live weather and street-level addresses are layered on afterwards by
 * /api/nearby, so a slow third-party can never hold up the actual answer.
 */
import stats from "@/data/stats.json"
import {
  countryAt, nearestLand, nearestPlace, waterAt,
  type NearestLand, type NearestPlace,
} from "./atlas"
import {
  antipode, bearingDeg, compassPoint, flagEmoji, formatKm, throughEarthKm, type LatLon,
} from "./geo"
import { describeSky, season, skyState, solarClock, solarPosition, type Season } from "./sun"

export type Fact = { id: string; icon: string; title: string; body: string }

export type PlaceSummary = {
  lat: number
  lon: number
  onLand: boolean
  /** Country name when on land, ocean/sea name when in water. */
  region: string
  iso2: string
  flag: string
  waterKind: string
  nearestPlace: (NearestPlace & { bearing: string }) | null
  nearestLand: (NearestLand & { bearing: string }) | null
}

export type DigResult = {
  origin: PlaceSummary & { label: string }
  target: PlaceSummary
  headline: string
  subhead: string
  shareText: string
  throughEarthKm: number
  sky: { elevationDeg: number; state: string; description: string; solarTime: string }
  seasons: { here: Season; there: Season }
  facts: Fact[]
  computedAt: string
}

const KOLA_BOREHOLE_M = 12262 // deepest hole humans have ever dug, in metres
const GRAVITY_TUNNEL_MINUTES = 42.2 // the classic "fall through the Earth" figure

function summarise(point: LatLon): PlaceSummary {
  const country = countryAt(point)
  const water = country ? undefined : waterAt(point)
  const place = nearestPlace(point, 1000)
  const land = country ? undefined : nearestLand(point)

  return {
    lat: point.lat,
    lon: point.lon,
    onLand: Boolean(country),
    region: country?.name ?? water?.name ?? "the open ocean",
    iso2: country?.iso2 ?? "",
    flag: country?.iso2 ? flagEmoji(country.iso2) : "",
    waterKind: water?.kind ?? "",
    nearestPlace: place ? { ...place, bearing: compassPoint(bearingDeg(point, place)) } : null,
    nearestLand: land ? { ...land, bearing: compassPoint(bearingDeg(point, land)) } : null,
  }
}

/** "Wellington, New Zealand" — or just the country, when that's all we have. */
function placeLabel(summary: PlaceSummary): string {
  const place = summary.nearestPlace
  if (!place) return summary.region
  return place.country && place.country !== place.name
    ? `${place.name}, ${place.country}`
    : place.name
}

function buildHeadline(target: PlaceSummary): { headline: string; subhead: string } {
  const place = target.nearestPlace

  if (target.onLand) {
    if (place && place.distanceKm < 25) {
      return {
        headline: `You'd come up in ${place.name}`,
        subhead: `${place.admin1 ? `${place.admin1}, ` : ""}${target.region}${target.flag ? ` ${target.flag}` : ""}`,
      }
    }
    return {
      headline: `You'd come up in ${target.region}`,
      subhead: place
        ? `Out in the open, about ${formatKm(place.distanceKm)} ${place.bearing} of ${place.name}`
        : "Somewhere well away from anywhere",
    }
  }

  const land = target.nearestLand
  const water = target.region === "the open ocean" ? "open water" : `the ${target.region}`
  return {
    headline: `You'd come up in ${water}`,
    subhead: land
      ? `Start treading water — the nearest land is ${formatKm(land.distanceKm)} ${land.bearing}, in ${land.country}`
      : "Start treading water.",
  }
}

function buildFacts(origin: PlaceSummary, target: PlaceSummary, chordKm: number, sky: DigResult["sky"], seasons: DigResult["seasons"]): Fact[] {
  const facts: Fact[] = []
  const metres = chordKm * 1000

  facts.push({
    id: "depth",
    icon: "⬇︎",
    title: `${Math.round(chordKm).toLocaleString("en-GB")} km straight down`,
    body: `That's the true distance through the middle. The Earth bulges at the equator, so the hole under your feet is ${
      chordKm > 12742 ? "longer" : "shorter"
    } than one dug at ${chordKm > 12742 ? "the poles" : "the equator"}.`,
  })

  facts.push({
    id: "night",
    icon: sky.state === "night" || sky.state === "twilight" ? "🌙" : "☀︎",
    title: `It's ${sky.solarTime} over there`,
    body: `You'd surface into ${sky.description}. Wherever you dig from, the far side is always running about twelve hours behind you.`,
  })

  if (seasons.here !== seasons.there) {
    facts.push({
      id: "season",
      icon: "🍂",
      title: `${seasons.here[0].toUpperCase()}${seasons.here.slice(1)} here, ${seasons.there} there`,
      body: "Crossing the equator flips the calendar. Dig on a summer holiday and you'll come out in the middle of their winter.",
    })
  }

  facts.push({
    id: "kola",
    icon: "⛏︎",
    title: `The deepest hole ever dug got ${((KOLA_BOREHOLE_M / metres) * 100).toFixed(3)}% of the way`,
    body: `The Kola Superdeep Borehole in Russia took 20 years to reach 12,262 m. It stopped because the rock down there was 180 °C and behaving like plastic.`,
  })

  facts.push({
    id: "spade",
    icon: "🕰︎",
    title: `${Math.round(metres / 24 / 365.25).toLocaleString("en-GB")} years with a bucket and spade`,
    body: "At a metre an hour, digging around the clock and never stopping to eat. Bring sun cream.",
  })

  facts.push({
    id: "fall",
    icon: "🕳︎",
    title: `Falling through takes ${GRAVITY_TUNNEL_MINUTES} minutes`,
    body: "Empty the hole of air and jump in: gravity pulls you to about 28,000 km/h at the centre, then slows you to a dead stop just as you reach the far side. Grab something.",
  })

  facts.push({
    id: "core",
    icon: "🔥",
    title: "You'd pass through 5,200 °C on the way",
    body: "The inner core is roughly as hot as the surface of the Sun, and under enough pressure to keep iron solid.",
  })

  facts.push({
    id: "odds",
    icon: "🌊",
    title: target.onLand
      ? "You're in the lucky minority"
      : "Almost everyone lands in the sea",
    body: `Only ${stats.landWithLandAntipodePct}% of the world's land has land on the other side — we measured it across a ${stats.gridStepDegrees}° grid of the whole planet. ${
      target.onLand
        ? "Yours is one of the rare spots that does."
        : `Yours is one of the other ${stats.landWithWaterAntipodePct}%.`
    }`,
  })

  if (!target.onLand && target.nearestPlace) {
    facts.push({
      id: "neighbours",
      icon: "🏝︎",
      title: `Nearest people: ${target.nearestPlace.name}`,
      body: `${placeLabel(target)}, about ${formatKm(target.nearestPlace.distanceKm)} to the ${target.nearestPlace.bearing}, population ${target.nearestPlace.population.toLocaleString("en-GB")}.`,
    })
  }

  if (origin.onLand && target.onLand) {
    facts.push({
      id: "rare-pair",
      icon: "🎯",
      title: "Land to land",
      body: `${origin.region} and ${target.region} are antipodes — dig from one and you really would come out in the other.`,
    })
  }

  return facts
}

export function dig(point: LatLon, label = ""): DigResult {
  const now = new Date()
  const target = antipode(point)

  const origin = summarise(point)
  const targetSummary = summarise(target)

  const position = solarPosition(now, target)
  const state = skyState(position.elevationDeg)
  const sky = {
    elevationDeg: Number(position.elevationDeg.toFixed(1)),
    state,
    description: describeSky(state),
    solarTime: solarClock(now, target.lon).label,
  }

  const seasons = { here: season(now, point.lat), there: season(now, target.lat) }
  const chordKm = throughEarthKm(point.lat)
  const { headline, subhead } = buildHeadline(targetSummary)

  const from = label || placeLabel(origin)
  const to = targetSummary.onLand
    ? placeLabel(targetSummary)
    : targetSummary.region === "the open ocean"
      ? "the middle of the ocean"
      : `the ${targetSummary.region}`

  return {
    origin: { ...origin, label: from },
    target: targetSummary,
    headline,
    subhead,
    shareText: `Dig straight down from ${from} and you'd come up in ${to}. Where would you come up?`,
    throughEarthKm: Number(chordKm.toFixed(1)),
    sky,
    seasons,
    facts: buildFacts(origin, targetSummary, chordKm, sky, seasons),
    computedAt: now.toISOString(),
  }
}
