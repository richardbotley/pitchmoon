export const TEMPLATE_IDS = ["shop", "portfolio", "business", "blog"] as const

export type TemplateId = (typeof TEMPLATE_IDS)[number]

export type TemplateChoice = TemplateId | "auto"

export type GiftStatus = "building" | "ready" | "fallback"

export type BuildPrimitives = {
  agentRunner: boolean
  exampleCopy: boolean
  hero: boolean
  domains: boolean
}

export type SiteFields = {
  businessName: string
  tagline: string
  summary: string
  highlight1: string
  highlight2: string
  highlight3: string
  body1?: string
  body2?: string
  body3?: string
  ctaLabel?: string
  footerNote?: string
  contactHeading?: string
  contactBody?: string
  contactCta?: string
  navHome?: string
  navMid?: string
  navContact?: string
  authorName?: string
  authorBio?: string
  recipientName: string
  note: string
}

export type SiteCopy = SiteFields & {
  nameIdeas: string[]
  domainIdeas: string[]
}

export type DomainStatus = "available" | "taken" | "unknown"

export type DomainCheck = {
  host: string
  status: DomainStatus
  searchUrl: string
}

export type GiftPublic = {
  id: string
  recipientName: string
  note: string
  templateId: TemplateId
  status: GiftStatus
  businessName: string | null
  tagline: string | null
  nameIdeas: string[]
  domainIdeas: string[]
  domains: DomainCheck[]
  artSvg: string
  claimedAt: string | null
  deployUrl: string | null
  senderName: string
  hasGiftCard: boolean
  giftCardLabel: string
  packageChoice: {
    paper: string
    shape: string
    ribbon: string
    balloon: string
    paperSeed: number
  }
  hero: { kind: "gateway" | "unsplash" | "svg"; url: string; credit: string; creditHref: string } | null
  buildStartedAt: string | null
  buildFinishedAt: string | null
  buildDurationMs: number | null
  buildPrimitives: BuildPrimitives | null
}

export type GiftResponse = {
  url: string
  gift: GiftPublic
}
