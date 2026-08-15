"use client"

import { useState } from "react"

/**
 * Sharing is the whole growth model, so it gets a real row rather than a
 * tucked-away icon: the native sheet on phones, a copy button everywhere, and
 * direct links for the two places these actually get sent.
 */
export default function ShareRow({ text, url }: { text: string; url: string }) {
  const [copied, setCopied] = useState(false)

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Dig Through", text, url })
        return
      } catch {
        // Cancelled, or refused — fall through to copying.
      }
    }
    copy()
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text} ${url}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
    }
  }

  const encoded = encodeURIComponent(`${text} ${url}`)

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={share}
        className="rounded-full bg-flame px-6 py-3 text-base font-extrabold text-white transition hover:opacity-90 active:scale-[0.98]"
      >
        Share where you&rsquo;d come out
      </button>
      <button
        type="button"
        onClick={copy}
        className="rounded-full border border-line px-5 py-3 text-sm font-semibold transition hover:border-flame hover:text-flame"
      >
        {copied ? "Copied!" : "Copy link"}
      </button>
      <a
        href={`https://wa.me/?text=${encoded}`}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-full border border-line px-5 py-3 text-sm font-semibold transition hover:border-flame hover:text-flame"
      >
        WhatsApp
      </a>
      <a
        href={`https://twitter.com/intent/tweet?text=${encoded}`}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-full border border-line px-5 py-3 text-sm font-semibold transition hover:border-flame hover:text-flame"
      >
        X
      </a>
    </div>
  )
}
