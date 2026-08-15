"use client"

import { useState } from "react"
import { flagEmoji } from "@/lib/geo"
import { closestTwins, twinStats, type Twin, type TwinEnd } from "@/lib/twins"

/**
 * The pairs where the answer isn't water.
 *
 * Nearly every dig comes out at sea, which stops being funny quickly. These are
 * the real town-to-town tunnels — few enough to be genuinely surprising, and
 * each one is a dig you can take yourself.
 */
type Props = {
  onPick: (pick: { lat: number; lon: number; label: string }) => void
}

const INITIAL = 8

export default function TunnelTwins({ onPick }: Props) {
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? closestTwins : closestTwins.slice(0, INITIAL)

  return (
    <section className="border-t border-line bg-surface px-4 py-14 sm:py-20">
      <div className="mx-auto max-w-3xl">
        <header className="text-center">
          <h2 className="text-balance text-3xl font-black sm:text-4xl">
            The towns that really are opposite each other
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-pretty text-muted">
            Dig in one of these and you&rsquo;d come up in the other — not the same country,
            the actual town. We checked{" "}
            {twinStats.townsChecked.toLocaleString("en-GB")} towns and only{" "}
            {closestTwins.length} pairs line up within {twinStats.matchKm} km.
          </p>
        </header>

        <ul className="mt-8 flex flex-col gap-2">
          {shown.map((twin) => (
            <TwinRow key={`${twin.a.name}-${twin.b.name}`} twin={twin} onPick={onPick} />
          ))}
        </ul>

        {!showAll && closestTwins.length > INITIAL && (
          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="rounded-full border border-line bg-paper px-6 py-3 text-sm font-bold transition hover:border-flame hover:text-flame"
            >
              Show all {closestTwins.length} pairs
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

function TwinRow({ twin, onPick }: { twin: Twin } & Props) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick({ lat: twin.a.lat, lon: twin.a.lon, label: label(twin.a) })}
        className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-paper px-4 py-3 text-left transition hover:border-flame hover:bg-flame-soft"
      >
        <End end={twin.a} />
        <span
          aria-hidden
          className="shrink-0 text-lg text-muted transition group-hover:text-flame"
        >
          ⇄
        </span>
        <End end={twin.b} align="right" />
      </button>
    </li>
  )
}

function End({ end, align = "left" }: { end: TwinEnd; align?: "left" | "right" }) {
  return (
    // Names wrap rather than truncate: "Santa Vitória do Palmar…" tells you
    // nothing, and half these places are the whole point of the row.
    <span className={`flex min-w-0 flex-1 flex-col ${align === "right" ? "text-right" : ""}`}>
      <span className="text-pretty font-bold">
        {align === "left" && <Flag iso2={end.iso2} />}
        {end.name}
        {align === "right" && <Flag iso2={end.iso2} trailing />}
      </span>
      <span className="text-sm text-muted">{end.country}</span>
    </span>
  )
}

function Flag({ iso2, trailing = false }: { iso2: string; trailing?: boolean }) {
  const flag = flagEmoji(iso2)
  if (!flag) return null
  return (
    <span aria-hidden className={trailing ? "ml-1.5" : "mr-1.5"}>
      {flag}
    </span>
  )
}

function label(end: TwinEnd) {
  return end.country && end.country !== end.name ? `${end.name}, ${end.country}` : end.name
}
