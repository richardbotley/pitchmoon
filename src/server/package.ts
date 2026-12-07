export const PAPERS = ["pattern", "printed", "cream", "forest", "berry", "gold"] as const
export const SHAPES = ["small", "tall", "round", "long"] as const
/** Current balloon ids are berry, gold, retro. ivory/ink/plum/slate/cream remain aliases for older gifts. */
export const COLOURS = ["berry", "gold", "cream", "forest", "copper", "ivory", "retro", "ink", "plum", "slate"] as const
export const BALLOON_COLOURS = ["berry", "gold", "retro"] as const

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
  return { paper: "pattern", shape: "small", ribbon: "gold", balloon: "berry", paperSeed: seed >>> 0 }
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

/** Map legacy balloon ids to the current palette for rendering. */
export function resolveBalloonColour(id: string): "berry" | "gold" | "retro" {
  if (id === "gold" || id === "plum") return "gold"
  if (id === "retro" || id === "ivory" || id === "slate" || id === "cream") return "retro"
  return "berry"
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

function numberSeed(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.abs(Math.trunc(parsed)) >>> 0
}
