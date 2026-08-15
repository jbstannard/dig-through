"use client"

import { useEffect, useId, useRef, useState } from "react"

export type Pick = { lat: number; lon: number; label: string }

type Suggestion = { name: string; detail: string; lat: number; lon: number; source: string }

type Props = {
  onPick: (pick: Pick) => void
  busy?: boolean
  defaultValue?: string
}

export default function SearchBox({ onPick, busy = false, defaultValue = "" }: Props) {
  const [query, setQuery] = useState(defaultValue)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(0)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState("")
  const listId = useId()
  const boxRef = useRef<HTMLDivElement>(null)
  // Lets us ignore a slow response that lands after a newer one.
  const requestId = useRef(0)
  // A shared link arrives with the place already in the box. Searching for it
  // again would pop the suggestions open over an answer they can already see.
  const typed = useRef(false)

  useEffect(() => {
    const trimmed = query.trim()
    if (!typed.current || trimmed.length < 2) {
      setSuggestions([])
      return
    }
    const id = ++requestId.current
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`)
        const data = await response.json()
        if (id !== requestId.current) return
        setSuggestions(data.results ?? [])
        setHighlighted(0)
        setOpen(true)
      } catch {
        if (id === requestId.current) setSuggestions([])
      }
    }, 220)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [])

  const choose = (suggestion: Suggestion) => {
    // Filling the box with the chosen name must not kick off a fresh search and
    // reopen the list underneath them.
    typed.current = false
    setQuery(suggestion.name)
    setOpen(false)
    setError("")
    onPick({
      lat: suggestion.lat,
      lon: suggestion.lon,
      label: [suggestion.name, suggestion.detail.split(", ").pop()]
        .filter(Boolean)
        .join(", "),
    })
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (suggestions.length) return choose(suggestions[highlighted] ?? suggestions[0])

    const trimmed = query.trim()
    if (trimmed.length < 2) return
    // Nothing suggested yet — ask directly rather than making them press twice.
    try {
      const response = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`)
      const data = await response.json()
      if (data.results?.length) return choose(data.results[0])
      setError(
        `Couldn't find "${trimmed}". Try the nearest town, or a postcode — and if it's a small place, the town it sits in usually works.`,
      )
    } catch {
      setError("Search is having a moment. Try again?")
    }
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError("Your browser won't share a location.")
      return
    }
    setLocating(true)
    setError("")
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false)
        setQuery("")
        onPick({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          label: "where you are now",
        })
      },
      () => {
        setLocating(false)
        setError("Couldn't get your location — type a place instead.")
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    )
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!open || !suggestions.length) return
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setHighlighted((i) => (i + 1) % suggestions.length)
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setHighlighted((i) => (i - 1 + suggestions.length) % suggestions.length)
    } else if (event.key === "Escape") {
      setOpen(false)
    }
  }

  return (
    <div ref={boxRef} className="relative w-full max-w-xl">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <input
            value={query}
            onChange={(event) => {
              typed.current = true
              setQuery(event.target.value)
              setError("")
            }}
            onFocus={() => suggestions.length && setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Scarborough beach, Bondi, SW1A 1AA…"
            aria-label="Where are you digging from?"
            aria-autocomplete="list"
            aria-controls={listId}
            aria-expanded={open}
            role="combobox"
            autoComplete="off"
            enterKeyHint="search"
            className="w-full rounded-2xl border-2 border-white/70 bg-white/95 px-5 py-4 text-lg text-ink shadow-lg shadow-sky-900/10 outline-none placeholder:text-ink/40 focus:border-orange-400"
          />
          {open && suggestions.length > 0 && (
            <ul
              id={listId}
              role="listbox"
              className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border border-black/5 bg-white shadow-2xl"
            >
              {suggestions.map((suggestion, index) => (
                <li key={`${suggestion.lat},${suggestion.lon},${suggestion.name}`} role="option" aria-selected={index === highlighted}>
                  <button
                    type="button"
                    onMouseEnter={() => setHighlighted(index)}
                    onClick={() => choose(suggestion)}
                    className={`flex w-full flex-col items-start gap-0.5 px-5 py-3 text-left ${
                      index === highlighted ? "bg-orange-50" : "bg-white"
                    }`}
                  >
                    <span className="font-semibold text-ink">{suggestion.name}</span>
                    {suggestion.detail && (
                      <span className="line-clamp-1 text-sm text-ink/55">{suggestion.detail}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          type="submit"
          disabled={busy}
          className="rounded-2xl bg-orange-600 px-7 py-4 text-lg font-extrabold text-white shadow-lg shadow-orange-900/20 transition hover:bg-orange-500 active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? "Digging…" : "Dig!"}
        </button>
      </form>

      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="rounded-full bg-white/80 px-4 py-2 text-sm font-semibold text-ink/80 shadow-sm transition hover:bg-white disabled:opacity-60"
        >
          {locating ? "Finding you…" : "📍 Dig from where I am"}
        </button>
      </div>

      {error && <p className="mt-2 text-sm font-medium text-red-700">{error}</p>}
    </div>
  )
}
