/**
 * Checks the atlas still gives the right answers. Run with `npm test`.
 *
 * These are the cases people will actually try, plus the ones most likely to
 * break quietly: the antimeridian, the equator, the poles, and points in open
 * ocean where the nearest land is thousands of kilometres away.
 */
import { antipode, formatCoords } from "../lib/geo"
import { countryAt, nearestLand, nearestPlace, searchPlaces, waterAt } from "../lib/atlas"
import { dig } from "../lib/dig"

type Expectation = {
  name: string
  lat: number
  lon: number
  /** Country name at the antipode, or null when it should be water. */
  expect: string | null
}

const CASES: Expectation[] = [
  { name: "Scarborough, UK", lat: 54.2831, lon: -0.3996, expect: null },
  { name: "Madrid, Spain", lat: 40.4168, lon: -3.7038, expect: "New Zealand" },
  { name: "Wellington, NZ", lat: -41.2866, lon: 174.7756, expect: "Spain" },
  { name: "Jakarta, Indonesia", lat: -6.2088, lon: 106.8456, expect: "Colombia" },
  { name: "Manila, Philippines", lat: 14.5995, lon: 120.9842, expect: "Brazil" },
  { name: "Beijing, China", lat: 39.9042, lon: 116.4074, expect: "Argentina" },
  { name: "Honolulu, Hawaii", lat: 21.3069, lon: -157.8583, expect: "Botswana" },
  { name: "Santa Monica, USA", lat: 34.01, lon: -118.4962, expect: null },
  { name: "Buenos Aires", lat: -34.6037, lon: -58.3816, expect: null },
  { name: "Null Island", lat: 0, lon: 0, expect: null },
  { name: "North Pole", lat: 90, lon: 0, expect: "Antarctica" },
]

let failures = 0
const fail = (message: string) => {
  console.error(`  ✗ ${message}`)
  failures++
}

console.log("Antipodes")
for (const testCase of CASES) {
  const there = antipode({ lat: testCase.lat, lon: testCase.lon })
  const country = countryAt(there)
  const actual = country?.name ?? null
  const label = actual ?? waterAt(there)?.name ?? "open ocean"

  if (actual !== testCase.expect) {
    fail(`${testCase.name}: expected ${testCase.expect ?? "water"}, got ${actual ?? "water"}`)
  } else {
    console.log(`  ✓ ${testCase.name} → ${label} (${formatCoords(there, 2)})`)
  }

  // Whatever the answer, we must be able to name the nearest people.
  if (!nearestPlace(there, 1000)) fail(`${testCase.name}: no nearest place found`)
  if (!country && !nearestLand(there)) fail(`${testCase.name}: in water but no nearest land`)
}

console.log("\nSearch")
const searches: [string, string][] = [
  ["london", "London"],
  ["scarbor", "Scarborough"],
  ["tokyo", "Tokyo"],
  ["reykjav", "Reykjavík"],
]
for (const [query, expected] of searches) {
  const top = searchPlaces(query, 5)[0]
  if (top?.name !== expected) fail(`search "${query}": expected ${expected}, got ${top?.name}`)
  else console.log(`  ✓ "${query}" → ${top.name}, ${top.country}`)
}

console.log("\nSanity")
const result = dig({ lat: 54.2831, lon: -0.3996 }, "Scarborough")
if (result.throughEarthKm < 12700 || result.throughEarthKm > 12760) {
  fail(`through-earth distance out of range: ${result.throughEarthKm}`)
}
if (!result.facts.length) fail("no facts generated")
if (!result.shareText.includes("Scarborough")) fail("share text lost the origin label")
console.log(`  ✓ ${result.facts.length} facts, ${result.throughEarthKm} km through the middle`)

// The far side is always roughly twelve hours out of step, so somewhere in
// daylight must have darkness opposite it.
const daySide = dig({ lat: 0, lon: 0 })
const nightSide = dig({ lat: 0, lon: 180 })
if (daySide.sky.state === nightSide.sky.state) {
  fail(`opposite sides of the world share a sky state: ${daySide.sky.state}`)
} else {
  console.log(`  ✓ opposite skies: ${daySide.sky.state} vs ${nightSide.sky.state}`)
}

console.log(failures ? `\n${failures} failure(s)` : "\nAll good.")
process.exit(failures ? 1 : 0)
