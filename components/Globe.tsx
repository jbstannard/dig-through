"use client"

/**
 * An orthographic globe on a canvas: land, graticule, the night side, and a
 * marker pin. Drag it to spin it; it eases back round to the marker when the
 * location changes, which is most of the charm.
 */
import { geoCircle, geoGraticule10, geoOrthographic, geoPath } from "d3-geo"
import type { GeoPermissibleObjects, GeoProjection } from "d3-geo"
import { useCallback, useEffect, useRef } from "react"
import { feature } from "topojson-client"
import { subsolarPoint } from "@/lib/sun"

type Palette = {
  ocean: string
  oceanEdge: string
  land: string
  landEdge: string
  graticule: string
  pin: string
  pinGlow: string
}

const PALETTES: Record<"here" | "there", Palette> = {
  here: {
    ocean: "#2b7cb3", oceanEdge: "#b6e3ff", land: "#8ccd7a", landEdge: "#59a049",
    graticule: "rgba(255,255,255,0.16)", pin: "#ff5a1f", pinGlow: "rgba(255,90,31,0.4)",
  },
  there: {
    ocean: "#1c5b86", oceanEdge: "#ffd8a8", land: "#79b96a", landEdge: "#4a883d",
    graticule: "rgba(255,255,255,0.14)", pin: "#ffc21f", pinGlow: "rgba(255,194,31,0.45)",
  },
}

let landCache: GeoPermissibleObjects | null = null
let landRequest: Promise<GeoPermissibleObjects | null> | null = null

/** One fetch per page, shared by both globes. */
function loadLand(): Promise<GeoPermissibleObjects | null> {
  if (landCache) return Promise.resolve(landCache)
  landRequest ??= fetch("/land-110m.json")
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error("land"))))
    .then((topology) => {
      landCache = feature(topology, topology.objects.land) as GeoPermissibleObjects
      return landCache
    })
    .catch(() => null)
  return landRequest
}

/** Is a lat/lon on the hemisphere currently facing us? */
function isVisible(lat: number, lon: number, rotate: [number, number]): boolean {
  const rad = Math.PI / 180
  const centreLon = -rotate[0]
  const centreLat = -rotate[1]
  return (
    Math.sin(lat * rad) * Math.sin(centreLat * rad) +
      Math.cos(lat * rad) * Math.cos(centreLat * rad) * Math.cos((lon - centreLon) * rad) >
    0
  )
}

type Props = {
  lat: number
  lon: number
  variant: "here" | "there"
  /** Rendered size in CSS pixels. */
  size?: number
  label?: string
}

export default function Globe({ lat, lon, variant, size = 260, label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Rotation lives in refs: spinning the globe shouldn't re-render React.
  const rotation = useRef<[number, number]>([-lon, -lat])
  const target = useRef<[number, number]>([-lon, -lat])
  const dragging = useRef(false)
  const drawRef = useRef<(() => void) | null>(null)
  const frame = useRef(0)

  /** Ease toward the target rotation, redrawing until we get there. */
  const animate = useCallback(() => {
    cancelAnimationFrame(frame.current)
    const step = () => {
      const [tx, ty] = target.current
      const [rx, ry] = rotation.current
      // Take the short way round rather than spinning most of the way home.
      const dx = ((tx - rx + 540) % 360) - 180
      const dy = ty - ry
      const settled = Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05

      if (!dragging.current) {
        rotation.current = settled ? [tx, ty] : [rx + dx * 0.12, ry + dy * 0.12]
      }
      drawRef.current?.()
      if (!settled || dragging.current) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    if (!canvas || !context) return

    const palette = PALETTES[variant]
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = size * dpr
    canvas.height = size * dpr
    context.setTransform(dpr, 0, 0, dpr, 0, 0)

    const radius = size / 2 - 8
    const projection: GeoProjection = geoOrthographic()
      .translate([size / 2, size / 2])
      .scale(radius)
      .clipAngle(90)

    const path = geoPath(projection, context)
    const sphere = { type: "Sphere" } as const
    const nightDisc = geoCircle().radius(90).precision(2)
    const graticule = geoGraticule10()

    const ocean = context.createRadialGradient(
      size / 2 - radius * 0.35, size / 2 - radius * 0.4, radius * 0.05,
      size / 2, size / 2, radius,
    )
    ocean.addColorStop(0, palette.oceanEdge)
    ocean.addColorStop(0.4, palette.ocean)
    ocean.addColorStop(1, "#0b2740")

    drawRef.current = () => {
      projection.rotate(rotation.current)
      context.clearRect(0, 0, size, size)

      context.beginPath()
      path(sphere)
      context.fillStyle = ocean
      context.fill()

      context.beginPath()
      path(graticule)
      context.strokeStyle = palette.graticule
      context.lineWidth = 0.5
      context.stroke()

      if (landCache) {
        context.beginPath()
        path(landCache)
        context.fillStyle = palette.land
        context.fill()
        context.strokeStyle = palette.landEdge
        context.lineWidth = 0.5
        context.stroke()
      }

      // Night side: everything more than 90° from the sun.
      const sun = subsolarPoint(new Date())
      context.beginPath()
      path(nightDisc.center([sun.lon + 180, -sun.lat])())
      context.fillStyle = "rgba(5, 14, 32, 0.4)"
      context.fill()

      const point = projection([lon, lat])
      if (point && isVisible(lat, lon, rotation.current)) {
        const [x, y] = point
        context.beginPath()
        context.arc(x, y, 12, 0, Math.PI * 2)
        context.fillStyle = palette.pinGlow
        context.fill()
        context.beginPath()
        context.arc(x, y, 4.5, 0, Math.PI * 2)
        context.fillStyle = palette.pin
        context.fill()
        context.lineWidth = 1.5
        context.strokeStyle = "rgba(255,255,255,0.95)"
        context.stroke()
      }

      context.beginPath()
      path(sphere)
      context.strokeStyle = "rgba(255,255,255,0.3)"
      context.lineWidth = 1
      context.stroke()
    }

    drawRef.current()
    loadLand().then(() => drawRef.current?.())

    return () => {
      drawRef.current = null
      cancelAnimationFrame(frame.current)
    }
  }, [lat, lon, size, variant])

  // Swing round to the new location whenever it changes.
  useEffect(() => {
    target.current = [-lon, -lat]
    animate()
    return () => cancelAnimationFrame(frame.current)
  }, [lat, lon, animate])

  // Drag to spin.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let last: { x: number; y: number } | null = null

    const down = (event: PointerEvent) => {
      dragging.current = true
      last = { x: event.clientX, y: event.clientY }
      canvas.setPointerCapture(event.pointerId)
      animate()
    }
    const move = (event: PointerEvent) => {
      if (!dragging.current || !last) return
      const [rx, ry] = rotation.current
      rotation.current = [
        rx + (event.clientX - last.x) * 0.35,
        Math.max(-90, Math.min(90, ry - (event.clientY - last.y) * 0.35)),
      ]
      last = { x: event.clientX, y: event.clientY }
    }
    const up = (event: PointerEvent) => {
      if (!dragging.current) return
      dragging.current = false
      last = null
      // Stay where the user left it rather than snapping back.
      target.current = rotation.current
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    }

    canvas.addEventListener("pointerdown", down)
    canvas.addEventListener("pointermove", move)
    canvas.addEventListener("pointerup", up)
    canvas.addEventListener("pointercancel", up)
    return () => {
      canvas.removeEventListener("pointerdown", down)
      canvas.removeEventListener("pointermove", move)
      canvas.removeEventListener("pointerup", up)
      canvas.removeEventListener("pointercancel", up)
    }
  }, [animate])

  return (
    <figure className="m-0 flex flex-col items-center gap-3">
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size, touchAction: "pan-y" }}
        className="cursor-grab rounded-full active:cursor-grabbing"
        aria-label={label ?? "Globe"}
        role="img"
      />
      {label && (
        <figcaption className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-white/55">
          {label}
        </figcaption>
      )}
    </figure>
  )
}
