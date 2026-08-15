# Dig Through

> If you dug straight down, where would you come out?

Every kid gets told they'd end up in Australia. Almost nobody would. This works
out where you'd *actually* surface — your antipode — and tells you what's there.

Type a beach, a postcode or a landmark; get the exact spot on the far side of
the planet, what's there, how far down it is, what time it is when you arrive,
and a handful of facts worth repeating.

## How it works

The maths is the easy half: your antipode is `(-lat, lon ± 180)`. The
interesting half is saying something useful about where that lands, which is
almost always open ocean.

**The answer is computed offline.** Country outlines, ocean and sea polygons,
and a gazetteer of ~7,300 towns are bundled with the app and queried in-process:
point-in-polygon for "what is this place", and a unit-vector nearest-neighbour
sweep for "how far to the nearest land / nearest people". No API keys, no rate
limits, and nothing that falls over the day the site gets shared widely.

Live weather and a street-level name are layered on afterwards by a separate
request, so a slow third party can never hold up the answer itself.

| Concern | Where |
| --- | --- |
| Antipode, distances, bearings, formatting | `lib/geo.ts` |
| Sun position, day/night, seasons | `lib/sun.ts` |
| Offline atlas and spatial lookups | `lib/atlas.ts` |
| Assembling the answer and its facts | `lib/dig.ts` |
| Optional third-party enrichment | `lib/enrich.ts` |

### Endpoints

| Route | Does |
| --- | --- |
| `GET /api/dig?lat&lon&label` | The full answer. Offline, cached an hour at the edge. |
| `GET /api/geocode?q` | Place search. Nominatim first, bundled gazetteer as backup. |
| `GET /api/nearby?lat&lon&land` | Weather, elevation, reverse geocode. All optional. |
| `GET /api/og?lat&lon&q` | The share card: a world map with both ends marked. |

## Running it

```bash
npm install
npm run dev
```

Nothing needs configuring. See `.env.example` for the optional bits.

```bash
npm test          # checks the atlas still gives the right answers
npm run build
```

## Regenerating the data

The processed data in `data/` is committed, so a normal install and build never
touch the network. To rebuild it from source:

```bash
npm run data:fetch     # download the raw Natural Earth files
npm run data:prepare   # compact them into data/ and public/
npm run data:stats     # recompute the antipodal-land statistics
```

`data:stats` samples the whole globe on a 0.5° grid and writes `data/stats.json`.
That's where the site's "only 13.7% of land has land on the other side" figure
comes from — our own measurement, not a number off the internet.

## Deploying

Vercel, as-is. The only thing worth setting is `NEXT_PUBLIC_SITE_URL`, so share
links and Open Graph images point at the right host.

Set `NEXT_PUBLIC_ADSENSE_CLIENT` to turn the two ad slots on; leave it unset and
they stay as placeholders, holding their space so nothing reflows the day you
switch them on.

## Data

- Coastlines, countries, oceans and towns — [Natural Earth](https://www.naturalearthdata.com), public domain
- Country topology — [world-atlas](https://github.com/topojson/world-atlas), ISC
- Search and map embeds — [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL
- Weather and elevation — [Open-Meteo](https://open-meteo.com), CC BY 4.0

Attribution for all four is in the site footer. Nominatim's usage policy asks
for an identifying `User-Agent`; set `CONTACT_EMAIL` before pushing real traffic
at it.
