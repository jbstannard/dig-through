"use client"

import { useEffect, useRef } from "react"

/**
 * A sponsor slot.
 *
 * With NEXT_PUBLIC_ADSENSE_CLIENT set it renders a real AdSense unit; without
 * it, it renders a quiet placeholder so the layout is honest about where ads
 * will sit — no reflow surprises the day they're switched on.
 *
 * Slots sit *after* the answer, never between the question and the payoff.
 */
type Props = {
  slot: string
  format?: string
  className?: string
  label?: string
}

declare global {
  interface Window {
    adsbygoogle?: unknown[]
  }
}

export default function AdSlot({ slot, format = "auto", className = "", label = "Sponsored" }: Props) {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT
  const pushed = useRef(false)

  useEffect(() => {
    if (!client || pushed.current) return
    pushed.current = true
    try {
      ;(window.adsbygoogle = window.adsbygoogle ?? []).push({})
    } catch {
      // An ad that fails to load is not worth breaking the page over.
    }
  }, [client])

  if (!client) {
    return (
      <div
        className={`flex min-h-[110px] items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 text-center text-xs uppercase tracking-[0.25em] text-white/25 ${className}`}
      >
        Ad space — {slot}
      </div>
    )
  }

  return (
    <div className={className}>
      <p className="mb-1 text-[0.6rem] uppercase tracking-[0.25em] text-white/30">{label}</p>
      <ins
        className="adsbygoogle block"
        style={{ display: "block" }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  )
}
