export const PAPERS = ["pattern", "printed", "cream", "forest", "berry", "gold"] as const
export const SHAPES = ["small", "tall", "round", "long"] as const
export const COLOURS = ["berry", "gold", "cream", "forest", "copper", "ink", "plum", "slate"] as const

export type PaperId = (typeof PAPERS)[number]
export type ShapeId = (typeof SHAPES)[number]
export type ColourId = (typeof COLOURS)[number]

export type PackageChoice = {
  paper: PaperId
  shape: ShapeId
  ribbon: ColourId
  balloon: ColourId
  paperSeed: number
}

export function defaultPackage(seed = 1): PackageChoice {
  return { paper: "pattern", shape: "small", ribbon: "gold", balloon: "ink", paperSeed: seed >>> 0 }
}

export function parsePackage(value: unknown, seed: number): PackageChoice {
  const fallback = defaultPackage(seed)
  if (!value || typeof value !== "object") return fallback
  const record = value as Record<string, unknown>
  return {
    paper: oneOf(record.paper, PAPERS, fallback.paper),
    shape: oneOf(record.shape, SHAPES, fallback.shape),
    ribbon: oneOf(record.ribbon, COLOURS, fallback.ribbon),
    balloon: oneOf(record.balloon, COLOURS, fallback.balloon),
    paperSeed: numberSeed(record.paperSeed, fallback.paperSeed),
  }
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

function numberSeed(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.abs(Math.trunc(parsed)) >>> 0
}
