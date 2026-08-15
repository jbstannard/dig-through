"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { DigResult } from "@/lib/dig"
import ResultPanel, { type Enrichment } from "./ResultPanel"
import SearchBox, { type Pick } from "./SearchBox"

/** Places that give a good answer, for people who can't think of one. */
const PRESETS: (Pick & { emoji: string })[] = [
  { label: "Scarborough", lat: 54.2831, lon: -0.3996, emoji: "🏖️" },
  { label: "Bondi Beach", lat: -33.8908, lon: 151.2743, emoji: "🏄" },
  { label: "Santa Monica", lat: 34.01, lon: -118.4962, emoji: "🎡" },
  { label: "Madrid", lat: 40.4168, lon: -3.7038, emoji: "🇪🇸" },
  { label: "Waikiki", lat: 21.2793, lon: -157.8292, emoji: "🌺" },
  { label: "Shanghai", lat: 31.2304, lon: 121.4737, emoji: "🏙️" },
  { label: "Bali", lat: -8.4095, lon: 115.1889, emoji: "🌴" },
  { label: "Cape Town", lat: -33.9249, lon: 18.4241, emoji: "🏔️" },
]

type Props = {
  initialResult: DigResult | null
  initialQuery: string
  /** Canonical origin, so shared links are clean rather than whatever is in the address bar. */
  siteUrl: string
}

export default function DigApp({ initialResult, initialQuery, siteUrl }: Props) {
  const [result, setResult] = useState<DigResult | null>(initialResult)
  const [enrichment, setEnrichment] = useState<Enrichment | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const resultRef = useRef<HTMLDivElement>(null)

  const dig = useCallback(async (pick: Pick) => {
    setBusy(true)
    setError("")
    setEnrichment(null)
    try {
      const params = new URLSearchParams({
        lat: pick.lat.toFixed(5),
        lon: pick.lon.toFixed(5),
        label: pick.label,
      })
      const response = await fetch(`/api/dig?${params}`)
      if (!response.ok) throw new Error("dig failed")
      const data: DigResult = await response.json()
      setResult(data)

      // Put the answer in the address bar without a full navigation, so a
      // copied URL — or a refresh — lands on the same hole.
      const url = new URL(window.location.href)
      url.searchParams.set("lat", pick.lat.toFixed(5))
      url.searchParams.set("lon", pick.lon.toFixed(5))
      url.searchParams.set("q", pick.label)
      window.history.replaceState({}, "", url)

      requestAnimationFrame(() =>
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      )
    } catch {
      setError("Something went wrong down there. Have another go?")
    } finally {
      setBusy(false)
    }
  }, [])

  // Layer on weather and the street-level name once the answer is up.
  useEffect(() => {
    if (!result) return
    const controller = new AbortController()
    const params = new URLSearchParams({
      lat: result.target.lat.toFixed(4),
      lon: result.target.lon.toFixed(4),
      land: result.target.onLand ? "1" : "0",
    })
    fetch(`/api/nearby?${params}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => data && setEnrichment(data))
      .catch(() => {
        // Enrichment is a bonus. The answer already stands on its own.
      })
    return () => controller.abort()
  }, [result])

  // Somebody who clicked "you'd come up in the South Pacific" came for that,
  // not for the hero — so take them straight to it, leaving the search box one
  // scroll away for when they want to try their own.
  useEffect(() => {
    if (initialResult) resultRef.current?.scrollIntoView({ block: "start" })
  }, [initialResult])

  const shareUrl = result
    ? `${siteUrl}/?lat=${result.origin.lat.toFixed(5)}&lon=${result.origin.lon.toFixed(5)}` +
      `&q=${encodeURIComponent(result.origin.label)}`
    : siteUrl

  return (
    <>
      <section className="bg-above px-4 pb-20 pt-10 sm:pt-16">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <p className="rounded-full bg-white/60 px-4 py-1.5 text-sm font-bold uppercase tracking-[0.18em] text-ink/70">
            The question every kid asks on the beach
          </p>
          <h1 className="mt-5 max-w-2xl text-balance text-[2.6rem] font-black leading-[1.04] text-ink sm:text-6xl">
            If you dug straight down, where would you come out?
          </h1>
          <p className="mt-5 max-w-xl text-pretty text-lg text-ink/70 sm:text-xl">
            Not Australia. Probably not anywhere. Put in a beach, a town, your back garden —
            we&rsquo;ll show you the exact spot on the other side of the world.
          </p>

          <div className="mt-8 flex w-full flex-col items-center">
            <SearchBox onPick={dig} busy={busy} defaultValue={initialQuery} />
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
            <span className="text-sm font-semibold text-ink/50">Or try:</span>
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => dig(preset)}
                className="rounded-full bg-white/70 px-4 py-2 text-sm font-semibold text-ink/80 shadow-sm transition hover:bg-white hover:shadow active:scale-[0.98]"
              >
                <span aria-hidden>{preset.emoji}</span> {preset.label}
              </button>
            ))}
          </div>

          {error && <p className="mt-6 font-semibold text-red-800">{error}</p>}
        </div>
      </section>

      <div ref={resultRef}>
        {result ? (
          <ResultPanel result={result} enrichment={enrichment} shareUrl={shareUrl} />
        ) : (
          <EmptyState />
        )}
      </div>
    </>
  )
}

function EmptyState() {
  return (
    <section className="bg-below px-4 py-20">
      <div className="mx-auto max-w-2xl text-center">
        <p className="animate-bob text-6xl" aria-hidden>
          🕳️
        </p>
        <h2 className="mt-6 text-3xl font-black text-white sm:text-4xl">
          Nobody comes out in Australia
        </h2>
        <p className="mt-4 text-pretty text-lg leading-relaxed text-white/65">
          Unless you started in the middle of the Atlantic. Britain comes out in the South
          Pacific, hundreds of miles from anywhere. Most of the United States comes up in the
          Indian Ocean. Type somewhere in and find out where your hole really goes.
        </p>
      </div>
    </section>
  )
}
