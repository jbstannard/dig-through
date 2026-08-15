/**
 * The site claims "most people would come out in water". This works out exactly
 * how true that is, from the same polygons the app uses, so the headline number
 * is our own measurement rather than a half-remembered figure off the internet.
 *
 * Samples a 0.5° grid, weighting each cell by cos(latitude) because cells near
 * the poles cover far less ground than cells at the equator.
 *
 * Run with `npm run data:stats`. Writes data/stats.json.
 */
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { antipode } from "../lib/geo"
import { countryAt } from "../lib/atlas"

const STEP = 0.5

let totalWeight = 0
let landWeight = 0
let landToLandWeight = 0
let landToWaterWeight = 0

console.log(`Sampling the globe on a ${STEP}° grid…`)
const started = Date.now()

for (let lat = -90 + STEP / 2; lat < 90; lat += STEP) {
  const weight = Math.cos((lat * Math.PI) / 180)
  for (let lon = -180 + STEP / 2; lon < 180; lon += STEP) {
    totalWeight += weight
    if (!countryAt({ lat, lon })) continue
    landWeight += weight
    if (countryAt(antipode({ lat, lon }))) landToLandWeight += weight
    else landToWaterWeight += weight
  }
}

const stats = {
  /** Share of the Earth's surface that is land, per these polygons. */
  landSharePct: Number(((landWeight / totalWeight) * 100).toFixed(1)),
  /** Of all land, the share whose antipode is also land. */
  landWithLandAntipodePct: Number(((landToLandWeight / landWeight) * 100).toFixed(1)),
  /** Of all land, the share whose antipode is water. */
  landWithWaterAntipodePct: Number(((landToWaterWeight / landWeight) * 100).toFixed(1)),
  gridStepDegrees: STEP,
  source: "Natural Earth 1:50m country polygons",
  computedAt: new Date().toISOString().slice(0, 10),
}

writeFileSync(resolve(import.meta.dirname, "../data/stats.json"), JSON.stringify(stats, null, 2))
console.log(stats)
console.log(`Took ${((Date.now() - started) / 1000).toFixed(1)}s`)
