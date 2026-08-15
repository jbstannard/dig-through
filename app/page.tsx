import type { Metadata } from "next"
import DigApp from "@/components/DigApp"
import { dig, type DigResult } from "@/lib/dig"
import { clampLat, normalizeLon } from "@/lib/geo"

/**
 * A shared link carries the answer in the URL, so the server works it out and
 * ships it rendered: whoever clicks sees the payoff immediately, and link
 * previews have something real to quote.
 */
function resolve(params: Record<string, string | string[] | undefined>): {
  result: DigResult | null
  query: string
} {
  const single = (key: string) => {
    const value = params[key]
    return Array.isArray(value) ? value[0] : value
  }

  const lat = Number(single("lat"))
  const lon = Number(single("lon"))
  const query = (single("q") ?? "").slice(0, 120)

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return { result: null, query }
  return { result: dig({ lat: clampLat(lat), lon: normalizeLon(lon) }, query), query }
}

export async function generateMetadata({ searchParams }: PageProps<"/">): Promise<Metadata> {
  const { result } = resolve(await searchParams)
  if (!result) return {}

  const destination = result.headline.replace("You'd come up in ", "")
  const title = `${result.origin.label} → ${destination}`
  const image =
    `/api/og?lat=${result.origin.lat.toFixed(4)}&lon=${result.origin.lon.toFixed(4)}` +
    `&q=${encodeURIComponent(result.origin.label)}`

  return {
    title: `${title} | Dig Through`,
    description: result.shareText,
    openGraph: {
      title,
      description: result.shareText,
      images: [{ url: image, width: 1200, height: 630, alt: result.headline }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: result.shareText,
      images: [image],
    },
  }
}

export default async function Page({ searchParams }: PageProps<"/">) {
  const { result, query } = resolve(await searchParams)
  return (
    <DigApp
      initialResult={result}
      initialQuery={query}
      siteUrl={process.env.NEXT_PUBLIC_SITE_URL || "https://digthrough.app"}
    />
  )
}
