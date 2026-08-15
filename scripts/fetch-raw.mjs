/**
 * Downloads the raw Natural Earth files that `prepare-data.mjs` chews on.
 *
 * The processed output in data/ is committed, so you only need this when
 * regenerating from source. Both datasets are public domain.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson"
const FILES = ["ne_10m_populated_places_simple", "ne_50m_geography_marine_polys"]

const target = resolve(dirname(fileURLToPath(import.meta.url)), "raw")
mkdirSync(target, { recursive: true })

for (const name of FILES) {
  process.stdout.write(`Fetching ${name}… `)
  const response = await fetch(`${BASE}/${name}.geojson`)
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
  const body = Buffer.from(await response.arrayBuffer())
  writeFileSync(resolve(target, `${name}.geojson`), body)
  console.log(`${(body.length / 1024 / 1024).toFixed(1)} MB`)
}

console.log("Now run: npm run data:prepare")
