import type { BuildPrimitives, GiftStatus, TemplateId } from "../types.ts"

export type PersonalisationSource = "stub" | "agent" | "fallback"

export type GiftRecord = {
  id: string
  createdAt: string
  recipientName: string
  businessIdea: string
  note: string
  templateId: TemplateId
  status: GiftStatus
  source: PersonalisationSource
  businessName: string | null
  tagline: string | null
  summary: string | null
  highlights: string[]
  body1?: string
  body2?: string
  body3?: string
  ctaLabel?: string
  nameIdeas: string[]
  domainIdeas: string[]
  availableDomains?: string[]
  previewHtml: string
  claimedAt: string | null
  failureReason: string | null
  senderName?: string
  answers?: string[]
  packageChoice?: {
    paper: string
    shape: string
    ribbon: string
    balloon: string
    paperSeed: number
  }
  hero?: { kind: "gateway" | "unsplash" | "svg"; url: string; credit: string; creditHref: string } | null
  itemImages?: Array<{ url: string; credit: string; creditHref: string }>
  giftCard?: { label: string; linkCipher: string; codeCipher: string; deleted: boolean; reveals: number } | null
  buildStartedAt?: string | null
  buildFinishedAt?: string | null
  buildDurationMs?: number | null
  buildPrimitives?: BuildPrimitives | null
  /** When true, buildGift uses stub personaliser and skips Runner/Gateway. */
  forceStub?: boolean
}

export interface GiftStore {
  get(id: string): Promise<GiftRecord | null>
  put(gift: GiftRecord): Promise<void>
}

export function memoryStore(): GiftStore {
  const gifts = new Map<string, GiftRecord>()
  return {
    async get(id) {
      return gifts.get(id) ?? null
    },
    async put(gift) {
      gifts.set(gift.id, structuredClone(gift))
    },
  }
}

export function giftsStoreName(context = readContext()): string {
  const safe = context.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").slice(0, 32)
  if (safe === "production") return "gifts"
  const name = `gifts-${safe || "dev"}`
  return name.slice(0, 64)
}

function readContext(): string {
  return process.env.CONTEXT?.trim() || "dev"
}

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isGiftId(value: string | undefined): value is string {
  return typeof value === "string" && ID_PATTERN.test(value)
}

export function isGiftRecord(value: unknown): value is GiftRecord {
  if (!value || typeof value !== "object") return false
  const gift = value as Partial<GiftRecord>
  return (
    typeof gift.id === "string" &&
    typeof gift.previewHtml === "string" &&
    (gift.status === "building" || gift.status === "ready" || gift.status === "fallback") &&
    typeof gift.recipientName === "string" &&
    typeof gift.templateId === "string"
  )
}
