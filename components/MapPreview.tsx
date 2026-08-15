"use client"

import { useState } from "react"

/**
 * A real map of the spot you'd surface at, plus the links out.
 *
 * The embed is OpenStreetMap's, which needs no key and no billing account — it
 * loads only after a click so a hundred thousand curious visitors don't each
 * pull an iframe they never looked at.
 */
export default function MapPreview({ lat, lon, name }: { lat: number; lon: number; name: string }) {
  const [showMap, setShowMap] = useState(false)

  const pad = 1.2
  const bbox = [lon - pad, lat - pad / 2, lon + pad, lat + pad / 2].join(",")
  const embed = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lon}`

  const googleMaps = `https://www.google.com/maps?q=${lat},${lon}&t=k&z=9`
  const streetView = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`
  const osm = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=8/${lat}/${lon}`

  return (
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/5">
      {showMap ? (
        <iframe
          title={`Map of ${name}`}
          src={embed}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="h-64 w-full border-0 sm:h-80"
        />
      ) : (
        <button
          type="button"
          onClick={() => setShowMap(true)}
          className="flex h-40 w-full flex-col items-center justify-center gap-2 bg-white/5 text-white/80 transition hover:bg-white/10 sm:h-48"
        >
          <span className="text-3xl">🗺️</span>
          <span className="font-semibold">Show the map</span>
          <span className="text-sm text-white/50">Have a proper look at where you came up</span>
        </button>
      )}

      <div className="flex flex-wrap gap-2 p-3">
        <a
          href={googleMaps}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/20"
        >
          Satellite view ↗
        </a>
        <a
          href={streetView}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/20"
        >
          Street View ↗
        </a>
        <a
          href={osm}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/20"
        >
          OpenStreetMap ↗
        </a>
      </div>
    </div>
  )
}
