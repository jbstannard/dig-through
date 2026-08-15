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
    <section className="px-4 pb-16" aria-live="polite">
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        {/* The journey through the middle: the one dark panel on the page. */}
        <div className="flex flex-col items-center gap-4 rounded-3xl bg-deep px-6 py-8 md:flex-row md:justify-center md:gap-6">
          <Globe lat={origin.lat} lon={origin.lon} variant="here" size={168} label="You are here" />
          <div className="flex flex-col items-center gap-2 md:flex-1 md:max-w-[14rem]">
            <div className="core-column h-20 w-2.5 rounded-full shadow-[0_0_24px_rgba(240,120,23,0.5)] md:h-2.5 md:w-full" />
            <p className="text-center text-[0.65rem] font-bold uppercase tracking-[0.16em] text-inner-core">
              {formatKm(result.throughEarthKm)} straight through
            </p>
          </div>
          <Globe lat={target.lat} lon={target.lon} variant="there" size={168} label="You'd come up here" />
        </div>

        {/* The answer. */}
        <header className="animate-rise rounded-3xl border border-line bg-surface p-6 text-center sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">
            Digging from {origin.label}
          </p>
          <h2 className="mt-2 text-balance text-3xl font-black leading-tight sm:text-5xl">
            {result.headline}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-pretty text-lg text-muted">{result.subhead}</p>
          {enrichment?.address && (
            <p className="mt-4 inline-block rounded-full bg-flame-soft px-4 py-1.5 text-sm font-semibold text-flame">
              {enrichment.address}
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
            value={enrichment?.weather ? `${enrichment.weather.temperatureC}°C` : result.sky.description}
            hint={
              enrichment?.weather
                ? enrichment.weather.description
                : `sun ${result.sky.elevationDeg}° above the horizon`
            }
          />
          <ThirdTile target={target} enrichment={enrichment} throughEarthKm={result.throughEarthKm} />
        </div>

        {/* Both ends of the hole. */}
        <div className="grid gap-3 sm:grid-cols-2">
          <CoordCard
            title="Hole goes in"
            place={origin.label}
            sub={origin.onLand ? origin.region : `in the ${origin.region}`}
            lat={origin.lat}
            lon={origin.lon}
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
          />
        </div>

        <MapPreview lat={target.lat} lon={target.lon} name={target.region} />

        <div className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-6">
          <ShareRow text={result.shareText} url={shareUrl} />
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="self-start text-sm font-semibold text-muted underline underline-offset-4 transition hover:text-flame"
          >
            ↑ Dig from somewhere else
          </button>
        </div>

        <AdSlot slot="below-result" />

        {/* The bit people screenshot. */}
        <h3 className="mt-4 text-center text-2xl font-black sm:text-3xl">
          Things worth knowing about your hole
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {result.facts.map((fact) => (
            <article key={fact.id} className="rounded-2xl border border-line bg-surface p-5">
              <h4 className="flex items-start gap-2.5 font-bold">
                <span aria-hidden className="text-xl leading-none">{fact.icon}</span>
                <span className="text-pretty">{fact.title}</span>
              </h4>
              <p className="mt-2 text-pretty leading-relaxed text-muted">{fact.body}</p>
            </article>
          ))}
        </div>

        <p className="text-center text-sm text-muted">
          Measured on the WGS84 ellipsoid, so it changes with latitude —{" "}
          {formatKm(result.throughEarthKm)} ({formatMiles(result.throughEarthKm)}) for this hole.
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
    <div className="rounded-2xl border border-line bg-surface p-4 text-center">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-muted">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
      {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
    </div>
  )
}

function CoordCard({
  title, place, sub, lat, lon,
}: {
  title: string
  place: string
  sub: string
  lat: number
  lon: number
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-flame">{title}</p>
      <p className="mt-1 text-lg font-bold">{place}</p>
      {sub && <p className="text-sm text-muted">{sub}</p>}
      <p className="mt-3 font-mono text-sm tabular-nums text-muted">{formatCoords({ lat, lon })}</p>
    </div>
  )
}
