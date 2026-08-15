import type { Metadata, Viewport } from "next"
import Script from "next/script"
import "./globals.css"

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://digthrough.app"
const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Dig Through — where would you come out?",
    template: "%s",
  },
  description:
    "Dig straight down from anywhere on Earth and see exactly where you'd come up on the other side. Spoiler: it's almost never Australia.",
  keywords: [
    "antipode", "dig through the earth", "other side of the world",
    "where would I end up if I dug a hole", "antipodes map",
  ],
  openGraph: {
    type: "website",
    siteName: "Dig Through",
    title: "Dig Through — where would you come out?",
    description: "Pick any spot on Earth and find out where you'd surface on the other side.",
    images: [{ url: "/api/og", width: 1200, height: 630, alt: "Dig Through" }],
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: "/icon.svg" },
  robots: { index: true, follow: true },
}

export const viewport: Viewport = {
  themeColor: "#fbfaf7",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className="h-full">
      <body className="flex min-h-full flex-col bg-paper">
        {children}
        <Footer />
        {ADSENSE_CLIENT && (
          <Script
            async
            strategy="afterInteractive"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
            crossOrigin="anonymous"
          />
        )}
      </body>
    </html>
  )
}

function Footer() {
  return (
    <footer className="mt-auto border-t border-line px-4 py-10 text-sm text-muted">
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <p className="text-base font-black text-ink">Dig Through</p>
        <p className="max-w-2xl text-pretty leading-relaxed">
          Your antipode is the point directly opposite you through the centre of the Earth. We work
          it out from your coordinates, then look up what&rsquo;s there in a bundled atlas of
          countries, oceans and 7,000-odd towns — no guessing, no rounding to the nearest continent.
        </p>
        <p className="text-pretty">
          Coastlines, oceans and towns from{" "}
          <a className="underline hover:text-flame" href="https://www.naturalearthdata.com" target="_blank" rel="noopener noreferrer">
            Natural Earth
          </a>{" "}
          (public domain). Search and maps from{" "}
          <a className="underline hover:text-flame" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            OpenStreetMap
          </a>{" "}
          contributors. Weather from{" "}
          <a className="underline hover:text-flame" href="https://open-meteo.com" target="_blank" rel="noopener noreferrer">
            Open-Meteo
          </a>
          .
        </p>
        <p className="text-muted/70">Please don&rsquo;t actually dig through the Earth.</p>
      </div>
    </footer>
  )
}
