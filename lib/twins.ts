/**
 * Tunnel twins: pairs of real towns that sit opposite each other through the
 * middle of the Earth. Precomputed by scripts/compute-twins.ts.
 */
import data from "@/data/twins.json"

export type TwinEnd = {
  name: string
  admin1: string
  country: string
  iso2: string
  lat: number
  lon: number
  population: number
}

export type Twin = {
  a: TwinEnd
  b: TwinEnd
  /** How far the antipode of `a` lands from `b`, in km. */
  offsetKm: number
}

export const twins = data.twins as Twin[]

/** How many towns were tested to find them, and how close a match had to be. */
export const twinStats = {
  townsChecked: data.townsChecked,
  matchKm: data.matchKm,
  minPopulation: data.minPopulation,
}

/** The closest matches read best, so the list leads with them. */
export const closestTwins = [...twins].sort((x, y) => x.offsetKm - y.offsetKm)
