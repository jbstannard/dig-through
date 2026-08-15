/**
 * Finds "tunnel twins": pairs of real towns that sit almost exactly opposite
 * each other through the centre of the Earth.
 *
 * Most digs come out in open water, which is funny once and then flat. These
 * pairs are the genuinely surprising cases — dig in this town, surface in that
 * one — and there are far fewer of them than people expect.
 *
 * Run with `npm run data:twins`. Writes data/twins.json.
 */
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { atlas, countryAt, nearestPlace, type Place } from "../lib/atlas"
import { antipode, distanceKm } from "../lib/geo"

/** How close the far end must be to count as "you'd come up in that town". */
const MATCH_KM = 60
/** Both ends need enough people to be a place someone has heard of. */
const MIN_POPULATION = 20_000
/** Stops one antipodal region (Spain/New Zealand) filling the entire list. */
const MAX_PER_COUNTRY_PAIR = 3
/**
 * Neighbouring towns share an antipode, so Auckland, North Shore and Manukau
 * all pair with Marbella. Keep the biggest and drop the rest.
 */
const DISTINCT_KM = 80

type Twin = {
  a: { name: string; admin1: string; country: string; iso2: string; lat: number; lon: number; population: number }
  b: { name: string; admin1: string; country: string; iso2: string; lat: number; lon: number; population: number }
  /** How far the antipode of a lands from b, in km. */
  offsetKm: number
}

const brief = (place: Place) => ({
  name: place.name,
  admin1: place.admin1,
  country: place.country,
  iso2: place.iso2,
  lat: place.lat,
  lon: place.lon,
  population: place.population,
})

const { places } = atlas()
const candidates = places.filter((place) => place.population >= MIN_POPULATION)
console.log(`Checking ${candidates.length} towns of ${MIN_POPULATION.toLocaleString("en-GB")}+ people…`)

const found: Twin[] = []
const seen = new Set<string>()

for (const place of candidates) {
  const there = antipode(place)

  // Only interesting if the far side is dry land in the first place.
  if (!countryAt(there)) continue

  const match = nearestPlace(there, MIN_POPULATION)
  if (!match || match.distanceKm > MATCH_KM) continue

  // A pair is the same pair from either end.
  const key = [place.name + place.country, match.name + match.country].sort().join(" ⇄ ")
  if (seen.has(key)) continue
  seen.add(key)

  found.push({
    a: brief(place),
    b: brief(match),
    offsetKm: Number(distanceKm(there, match).toFixed(1)),
  })
}

// Best first: both ends large, and the far end genuinely close.
found.sort((x, y) => {
  const size = Math.min(y.a.population, y.b.population) - Math.min(x.a.population, x.b.population)
  return size !== 0 ? size : x.offsetKm - y.offsetKm
})

const perPair = new Map<string, number>()
const kept: Twin[] = []

for (const twin of found) {
  const key = [twin.a.country, twin.b.country].sort().join("|")
  if ((perPair.get(key) ?? 0) >= MAX_PER_COUNTRY_PAIR) continue

  // Sorted biggest-first, so anything this close to a pair we already have is
  // the same tunnel seen from a neighbouring suburb.
  const overlaps = kept.some((other) =>
    [other.a, other.b].some(
      (end) =>
        distanceKm(end, twin.a) < DISTINCT_KM || distanceKm(end, twin.b) < DISTINCT_KM,
    ),
  )
  if (overlaps) continue

  perPair.set(key, (perPair.get(key) ?? 0) + 1)
  kept.push(twin)
}

const twins = kept

writeFileSync(
  resolve(import.meta.dirname, "../data/twins.json"),
  JSON.stringify(
    {
      matchKm: MATCH_KM,
      minPopulation: MIN_POPULATION,
      /** How many towns were tested, so the site can say so honestly. */
      townsChecked: candidates.length,
      twins,
    },
    null,
    0,
  ),
)

console.log(`\n${found.length} pairs found, ${twins.length} kept after capping each country pair.\n`)
for (const twin of twins.slice(0, 30)) {
  console.log(
    `  ${twin.a.name}, ${twin.a.country}`.padEnd(40) +
      `⇄  ${twin.b.name}, ${twin.b.country}`.padEnd(40) +
      `${twin.offsetKm} km off`,
  )
}
console.log(`\nCountry pairs: ${[...perPair.keys()].join(", ")}`)
