"use client"

import type { DigResult } from "@/lib/dig"
import { formatCoords, formatKm, formatMiles } from "@/lib/geo"
import AdSlot from "./AdSlot"
import Globe from "./Globe"
import MapPreview from "./MapPreview"
import ShareRow from "./ShareRow"

export type Enrichment = {
  address: string | null
  weather: {
    temperatureC: number
    windKph: number
    isDay: boolean
    description: string
    timezone: string
    localTime: string
  } | null
  elevation: number | null
}

type Props = {
  result: DigResult
  enrichment: Enrichment | null
  shareUrl: string
}

export default function ResultPanel({ result, enrichment, shareUrl }: Props) {
  const { origin, target } = result

  return (
    <section className="bg-below px-4 py-14 sm:py-20" aria-live="polite">
      <div className="mx-auto flex max-w-5xl flex-col gap-12">
        {/* The journey through the middle. */}
        <div className="flex flex-col items-center gap-4 md:flex-row md:justify-center md:gap-6">
          <Globe lat={origin.lat} lon={origin.lon} variant="here" size={220} label="You are here" />

          <div className="flex flex-col items-center gap-2 md:flex-1 md:max-w-xs">
            <div className="core-column h-24 w-3 rounded-full shadow-[0_0_28px_rgba(240,120,23,0.55)] md:h-3 md:w-full" />
            <p className="text-center text-xs font-bold uppercase tracking-[0.18em] text-inner-core">
              {formatKm(result.throughEarthKm)} straight through
            </p>
          </div>

          <Globe lat={target.lat} lon={target.lon} variant="there" size={220} label="You'd come up here" />
        </div>

        {/* The answer. */}
        <header className="animate-rise text-center">
          <p className="text-sm font-bold uppercase tracking-[0.22em] text-white/45">
            Digging from {origin.label}
          </p>
          <h2 className="mt-3 text-balance text-4xl font-black leading-tight text-white sm:text-6xl">
            {result.headline}
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-pretty text-lg text-white/70 sm:text-xl">
            {result.subhead}
          </p>

          {enrichment?.address && (
            <p className="mt-4 inline-block rounded-full bg-white/10 px-5 py-2 text-sm font-semibold text-white/85">
              Precisely: {enrichment.address}
            </p>
          )}
        </header>

        {/* Conditions on arrival. */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Tile
            label="Local time there"
            value={enrichment?.weather?.localTime || result.sky.solarTime}
            hint={enrichment?.weather ? enrichment.weather.timezone.replace(/_/g, " ") : "by the sun"}
          />
          <Tile
            label="Right now it's"
            value={
              enrichment?.weather
                ? `${enrichment.weather.temperatureC}°C`
                : result.sky.description
            }
            hint={enrichment?.weather ? enrichment.weather.description : `sun ${result.sky.elevationDeg}° above the horizon`}
          />
          <ThirdTile
            target={target}
            enrichment={enrichment}
            throughEarthKm={result.throughEarthKm}
          />
        </div>

        {/* Both ends of the hole. */}
        <div className="grid gap-4 sm:grid-cols-2">
          <CoordCard
            title="Hole goes in"
            place={origin.label}
            sub={origin.onLand ? origin.region : `in the ${origin.region}`}
            lat={origin.lat}
            lon={origin.lon}
            tone="here"
          />
          <CoordCard
            title="Hole comes out"
            place={target.region}
            sub={
              target.nearestPlace
                ? `nearest town: ${target.nearestPlace.name} (${formatKm(target.nearestPlace.distanceKm)})`
                : ""
            }
            lat={target.lat}
            lon={target.lon}
            tone="there"
          />
        </div>

        <MapPreview lat={target.lat} lon={target.lon} name={target.region} />

        <div className="flex flex-col gap-4">
          <ShareRow text={result.shareText} url={shareUrl} />
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="self-start text-sm font-semibold text-white/60 underline underline-offset-4 transition hover:text-white"
          >
            ↑ Dig from somewhere else
          </button>
        </div>

        <AdSlot slot="below-result" className="mx-auto w-full max-w-3xl" />

        {/* The bit people screenshot. */}
        <div>
          <h3 className="mb-4 text-center text-2xl font-black text-white sm:text-3xl">
            Things worth knowing about your hole
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {result.facts.map((fact) => (
              <article
                key={fact.id}
                className="rounded-3xl border border-white/10 bg-white/[0.06] p-5 transition hover:bg-white/[0.09]"
              >
                <h4 className="flex items-start gap-3 text-lg font-bold text-white">
                  <span aria-hidden className="text-2xl leading-none">{fact.icon}</span>
                  <span className="text-pretty">{fact.title}</span>
                </h4>
                <p className="mt-2 text-pretty leading-relaxed text-white/65">{fact.body}</p>
              </article>
            ))}
          </div>
        </div>

        <p className="text-center text-sm text-white/40">
          Distance through the Earth is measured on the WGS84 ellipsoid, so it changes with
          latitude — {formatKm(result.throughEarthKm)} ({formatMiles(result.throughEarthKm)}) for
          this hole.
        </p>
      </div>
    </section>
  )
}

/**
 * Whichever of these we can actually say something about. Elevation needs a
 * third-party lookup that may not answer, so it never gets to leave a dash
 * sitting on the page.
 */
function ThirdTile({
  target,
  enrichment,
  throughEarthKm,
}: {
  target: DigResult["target"]
  enrichment: Enrichment | null
  throughEarthKm: number
}) {
  if (!target.onLand && target.nearestLand) {
    return (
      <Tile
        label="Nearest dry land"
        value={formatKm(target.nearestLand.distanceKm)}
        hint={`${target.nearestLand.bearing}, ${target.nearestLand.country}`}
      />
    )
  }
  if (target.onLand && typeof enrichment?.elevation === "number") {
    return (
      <Tile
        label="Height above sea"
        value={`${enrichment.elevation.toLocaleString("en-GB")} m`}
        hint="above sea level"
      />
    )
  }
  if (target.nearestPlace) {
    return (
      <Tile
        label="Nearest town"
        value={formatKm(target.nearestPlace.distanceKm)}
        hint={`${target.nearestPlace.bearing} to ${target.nearestPlace.name}`}
      />
    )
  }
  return <Tile label="Length of hole" value={formatKm(throughEarthKm)} hint="through the middle" />
}

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-5 text-center">
      <p className="text-[0.7rem] font-bold uppercase tracking-[0.18em] text-white/45">{label}</p>
      <p className="mt-1 text-3xl font-black text-white">{value}</p>
      {hint && <p className="mt-1 text-sm text-white/50">{hint}</p>}
    </div>
  )
}

function CoordCard({
  title, place, sub, lat, lon, tone,
}: {
  title: string
  place: string
  sub: string
  lat: number
  lon: number
  tone: "here" | "there"
}) {
  const accent = tone === "here" ? "text-orange-400" : "text-inner-core"
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-5">
      <p className={`text-[0.7rem] font-bold uppercase tracking-[0.18em] ${accent}`}>{title}</p>
      <p className="mt-1 text-xl font-bold text-white">{place}</p>
      {sub && <p className="text-sm text-white/55">{sub}</p>}
      <p className="mt-3 font-mono text-sm text-white/70">{formatCoords({ lat, lon })}</p>
    </div>
  )
}
