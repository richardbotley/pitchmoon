import type { BuildPrimitives, DomainCheck, GiftResponse, SiteCopy, SiteFields, TemplateId } from "../types.ts"
import { directionFor, hashText, starterArt } from "./art.ts"
import { fieldsFromCopy, solidTitle } from "./copy.ts"
import { starterChrome } from "./starter-fields.ts"
import { deployUrlFor } from "./deploy.ts"
import { domainCandidates } from "./domains.ts"
import { loadExampleCopy, type ExampleCopy } from "./example-copy.ts"
import { checkGiftLink, decryptSecret, encryptSecret, giftCardKey } from "./gift-card.ts"
import { renderTemplate } from "./html.ts"
import type { HeroImage, ItemImage } from "./images.ts"
import { localNames } from "./names.ts"
import { parsePackage, type PackageChoice } from "./package.ts"
import { readEnv } from "./env.ts"
import type { Personaliser } from "./personalise.ts"
import { cleanText, isBlocked, looksLikeInjection, stripLinks } from "./sanitize.ts"
import { createStubPersonaliser } from "./stub.ts"
import { isGiftId, type GiftRecord, type GiftStore } from "./store.ts"
import { chooseTemplate, isTemplateId, templateDefaults, templateHtml } from "./templates.ts"

const REJECT_WORDS = "That one will not fit on a festive gift. Try different words."

export type CreateInput = {
  recipientName: unknown
  businessIdea: unknown
  note: unknown
  template: unknown
  senderName?: unknown
  answers?: unknown
  packageChoice?: unknown
  giftCard?: unknown
}

export type GiftOptions = {
  siteUrl: string
  deployRepositoryUrl?: string | null
  now?: () => string
  createId?: () => string
  checkDomains?: (hosts: string[]) => Promise<DomainCheck[]>
  loadHero?: (input: { id: string; idea: string; answers: string[]; templateId: TemplateId; siteUrl: string }) => Promise<HeroImage | null>
  loadItemImages?: (input: {
    idea: string
    answers: string[]
    highlights: string[]
  }) => Promise<ItemImage[]>
  /** Prefer one Unsplash search for hero + item stills. Soft-fails when rate-limited. */
  loadPhotos?: (input: {
    id: string
    idea: string
    answers: string[]
    highlights: string[]
    templateId: TemplateId
    siteUrl: string
  }) => Promise<{ hero: HeroImage | null; items: ItemImage[] }>
  buildDeadlineMs?: number
}

export type CreateResult = { ok: true; body: GiftResponse } | { ok: false; status: number; error: string }

const LIMITS = {
  name: 80,
  idea: 600,
  note: 400,
}

export const BUILD_DEADLINE_MS = 5 * 60 * 1000

export async function createGift(store: GiftStore, input: CreateInput, options: GiftOptions): Promise<CreateResult> {
  const parsed = parseInput(input)
  if (!parsed.ok) return parsed

  const now = options.now ?? (() => new Date().toISOString())
  const id = options.createId?.() ?? crypto.randomUUID()
  const card = sealGiftCard(parsed.giftCard)
  if (!card.ok) return card

  const createdAt = now()
  const defaults = templateDefaults(parsed.templateId)
  const record: GiftRecord = {
    id,
    createdAt,
    recipientName: parsed.recipientName,
    businessIdea: parsed.businessIdea,
    note: parsed.note,
    templateId: parsed.templateId,
    senderName: parsed.senderName,
    answers: parsed.answers,
    packageChoice: parsed.packageChoice,
    hero: null,
    giftCard: card.card,
    status: "building",
    source: "stub",
    businessName: null,
    tagline: null,
    summary: null,
    highlights: [],
    nameIdeas: [],
    domainIdeas: domainCandidates(parsed.businessIdea, null),
    availableDomains: [],
    previewHtml: renderGiftPreview(
      parsed.templateId,
      { ...defaults, recipientName: parsed.recipientName, note: parsed.note },
      parsed.businessIdea,
      parsed.senderName,
      null,
    ),
    claimedAt: null,
    failureReason: null,
    buildStartedAt: createdAt,
    buildFinishedAt: null,
    buildDurationMs: null,
    buildPrimitives: null,
    forceStub: parsed.forceStub || undefined,
  }

  await store.put(record)
  return { ok: true, body: await toResponse(record, options) }
}

export async function buildGift(
  store: GiftStore,
  personaliser: Personaliser,
  id: string,
  options: GiftOptions,
): Promise<GiftRecord | null> {
  if (!isGiftId(id)) return null
  const existing = await store.get(id)
  if (!existing || existing.status !== "building") return existing

  const now = options.now ?? (() => new Date().toISOString())
  const startedAt = existing.buildStartedAt || existing.createdAt || now()
  const deadlineMs = options.buildDeadlineMs ?? BUILD_DEADLINE_MS
  const parsed: ParsedGift = {
    recipientName: existing.recipientName,
    businessIdea: existing.businessIdea,
    note: existing.note,
    templateId: existing.templateId,
    senderName: existing.senderName ?? "",
    answers: existing.answers ?? [],
    packageChoice: parsePackage(existing.packageChoice, hashText(existing.id)),
    giftCard: { label: "", link: "", code: "" },
    forceStub: Boolean(existing.forceStub),
  }

  const primitives: BuildPrimitives = {
    agentRunner: false,
    exampleCopy: false,
    hero: false,
    domains: false,
  }

  try {
    const result = await raceDeadline(
      personaliseAndEnrich(existing, parsed, personaliser, options, primitives),
      deadlineMs,
    )
    if (!result.ok) {
      console.error(`personalisation fallback: ${result.message}`)
      const record = await finalizeFallback(existing, parsed, result.message, options, startedAt, now, primitives)
      return putIfBuilding(store, id, record)
    }
    return putIfBuilding(store, id, result.record)
  } catch (err) {
    const message = err instanceof Error ? err.message : "Personalisation failed."
    console.error(`personalisation fallback: ${message}`)
    const record = await finalizeFallback(existing, parsed, message, options, startedAt, now, primitives)
    return putIfBuilding(store, id, record)
  }
}

async function putIfBuilding(store: GiftStore, id: string, record: GiftRecord): Promise<GiftRecord | null> {
  const latest = await store.get(id)
  if (!latest || latest.status !== "building") return latest
  await store.put(record)
  return record
}

async function personaliseAndEnrich(
  existing: GiftRecord,
  parsed: ParsedGift,
  personaliser: Personaliser,
  options: GiftOptions,
  primitives: BuildPrimitives,
): Promise<{ ok: true; record: GiftRecord } | { ok: false; message: string }> {
  const now = options.now ?? (() => new Date().toISOString())
  const startedAt = existing.buildStartedAt || existing.createdAt || now()
  const base = {
    recipientName: parsed.recipientName,
    businessIdea: parsed.businessIdea,
    note: parsed.note,
    templateId: parsed.templateId,
    answers: parsed.answers,
  }

  const forceStub = Boolean(existing.forceStub)
  if (!forceStub && readEnv("AGENT_RUNNERS_ENABLED") === "true") primitives.agentRunner = true
  const runner = forceStub ? createStubPersonaliser({ mode: "ok" }) : personaliser

  const [result, examples] = await Promise.all([
    runner.personalise(base),
    forceStub
      ? Promise.resolve(null)
      : loadExampleCopy({
          businessIdea: parsed.businessIdea,
          templateId: parsed.templateId,
          answers: parsed.answers,
        }).then((value) => {
          if (value) primitives.exampleCopy = true
          return value
        }),
  ])

  if (!result.ok) {
    return { ok: false, message: result.message }
  }
  if (!forceStub && result.source === "agent") primitives.agentRunner = true

  const copy = withExamples(result.copy, examples)
  const highlights = [copy.highlight1, copy.highlight2, copy.highlight3]
  const photoInput = {
    id: existing.id,
    idea: parsed.businessIdea,
    answers: parsed.answers,
    highlights,
    templateId: parsed.templateId,
    siteUrl: options.siteUrl,
  }
  const [photos, availableDomains] = await Promise.all([
    options.loadPhotos
      ? options.loadPhotos(photoInput)
      : Promise.all([
          options.loadHero?.({
            id: photoInput.id,
            idea: photoInput.idea,
            answers: photoInput.answers,
            templateId: photoInput.templateId,
            siteUrl: photoInput.siteUrl,
          }) ?? Promise.resolve(null),
          options.loadItemImages?.({
            idea: photoInput.idea,
            answers: photoInput.answers,
            highlights,
          }) ?? Promise.resolve([]),
        ]).then(([hero, items]) => ({ hero, items })),
    lookupDomains(
      { businessIdea: parsed.businessIdea, answers: parsed.answers, businessName: copy.businessName },
      options,
    ),
  ])
  const hero = photos.hero
  const itemImages = photos.items
  if (hero) primitives.hero = true
  if (availableDomains.length > 0 || options.checkDomains) primitives.domains = true

  const finishedAt = now()
  const record: GiftRecord = {
    ...existing,
    status: "ready",
    source: result.source,
    businessName: copy.businessName,
    tagline: copy.tagline,
    summary: copy.summary,
    highlights,
    body1: copy.body1,
    body2: copy.body2,
    body3: copy.body3,
    ctaLabel: copy.ctaLabel,
    nameIdeas: copy.nameIdeas,
    domainIdeas: copy.domainIdeas,
    availableDomains,
    hero,
    itemImages,
    previewHtml: renderGiftPreview(
      parsed.templateId,
      fieldsFromCopy(copy),
      parsed.businessIdea,
      parsed.senderName,
      hero,
      itemImages,
    ),
    failureReason: null,
    buildStartedAt: startedAt,
    buildFinishedAt: finishedAt,
    buildDurationMs: Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt)),
    buildPrimitives: { ...primitives },
  }
  return { ok: true, record }
}

async function finalizeFallback(
  existing: GiftRecord,
  parsed: ParsedGift,
  message: string,
  options: GiftOptions,
  startedAt: string,
  now: () => string,
  primitives: BuildPrimitives,
): Promise<GiftRecord> {
  const record = fallbackRecord(existing.id, existing.createdAt, parsed, message, existing.giftCard)
  record.packageChoice = existing.packageChoice
  record.answers = existing.answers
  record.senderName = existing.senderName
  record.availableDomains = await lookupDomains(record, options)
  if (record.availableDomains.length > 0 || options.checkDomains) primitives.domains = true
  const finishedAt = now()
  record.buildStartedAt = startedAt
  record.buildFinishedAt = finishedAt
  record.buildDurationMs = Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt))
  record.buildPrimitives = { ...primitives }
  return record
}

function raceDeadline<T>(promise: Promise<T>, deadlineMs: number): Promise<T | { ok: false; message: string }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      resolve({ ok: false, message: `Personalisation timed out after ${Math.round(deadlineMs / 1000)} seconds.` })
    }, deadlineMs)
    promise
      .then((value) => {
        clearTimeout(timer)
        resolve(value)
      })
      .catch((err) => {
        clearTimeout(timer)
        reject(err)
      })
  })
}

export async function getGift(store: GiftStore, id: string, options: GiftOptions): Promise<GiftResponse | null> {
  if (!isGiftId(id)) return null
  const record = await store.get(id)
  if (!record) return null
  return await toResponse(record, options)
}

export async function claimGift(store: GiftStore, id: string, options: GiftOptions): Promise<GiftResponse | null> {
  if (!isGiftId(id)) return null
  const record = await store.get(id)
  if (!record) return null
  if (!record.claimedAt) {
    record.claimedAt = (options.now ?? (() => new Date().toISOString()))()
    await store.put(record)
  }
  return await toResponse(record, options)
}

const CONTACT_COPY_KEYS = ["contactHeading", "contactBody", "contactCta", "authorName", "authorBio"] as const

/** Footer and contact lines are not stored on the gift. Rebuild them from the gift's own name. */
function giftContactOverrides(templateId: TemplateId, businessName: string): Record<string, string> {
  const defaults = templateDefaults(templateId)
  const name = businessName.trim()
  const sampleName = defaults.businessName.trim()
  const overrides: Record<string, string> = {
    footerNote: name ? `${name} is open for the right kind of work. Say hello.` : "",
  }
  if (!sampleName) return overrides
  for (const key of CONTACT_COPY_KEYS) {
    const sample = (defaults[key] ?? "").trim()
    if (!sample.includes(sampleName)) continue
    overrides[key] = name ? sample.replaceAll(sampleName, name) : ""
  }
  return overrides
}

export async function previewHtml(store: GiftStore, id: string): Promise<string | null> {
  if (!isGiftId(id)) return null
  const record = await store.get(id)
  if (!record) return null
  // Always render from the current template so ribbon script and chrome fixes apply to older gifts.
  const defaults = templateDefaults(record.templateId)
  const giftName = (record.businessName ?? "").trim()
  const contact = giftContactOverrides(record.templateId, giftName)
  const fields = {
    ...defaults,
    recipientName: record.recipientName,
    note: record.note,
    businessName: giftName || defaults.businessName,
    tagline: record.tagline || defaults.tagline,
    summary: record.summary || defaults.summary,
    highlight1: record.highlights[0] || defaults.highlight1,
    highlight2: record.highlights[1] || defaults.highlight2,
    highlight3: record.highlights[2] || defaults.highlight3,
    body1: record.body1 || defaults.body1,
    body2: record.body2 || defaults.body2,
    body3: record.body3 || defaults.body3,
    ctaLabel: record.ctaLabel || defaults.ctaLabel,
    ...contact,
  }
  return renderGiftPreview(
    record.templateId,
    fields,
    record.businessIdea,
    record.senderName || "",
    record.hero ?? null,
    record.itemImages ?? [],
    contact,
  )
}

function renderGiftPreview(
  templateId: TemplateId,
  fields: SiteFields,
  seedText: string,
  sender = "",
  hero: HeroImage | null = null,
  itemImages: ItemImage[] = [],
  overrides: Record<string, string> = {},
): string {
  const defaults = templateDefaults(templateId)
  const chrome = starterChrome(fields, templateId, seedText, sender)
  return renderTemplate(templateHtml(templateId), {
    ...defaults,
    ...fields,
    ...chrome,
    artSrc: hero?.url || chrome.artSrc,
    imageCredit: hero?.credit ?? "",
    creditHref: (hero?.creditHref ?? "").trim(),
    itemImage1: itemImages[0]?.url ?? "",
    itemImage2: itemImages[1]?.url ?? "",
    itemImage3: itemImages[2]?.url ?? "",
    ...overrides,
  })
}

function fallbackRecord(
  id: string,
  createdAt: string,
  parsed: ParsedGift,
  message: string,
  giftCard: GiftRecord["giftCard"] = null,
): GiftRecord {
  const names = localNames(parsed.businessIdea)
  const defaults = templateDefaults(parsed.templateId)
  return {
    id,
    createdAt,
    recipientName: parsed.recipientName,
    businessIdea: parsed.businessIdea,
    note: parsed.note,
    templateId: parsed.templateId,
    senderName: parsed.senderName,
    answers: parsed.answers,
    packageChoice: parsed.packageChoice,
    hero: null,
    giftCard,
    status: "fallback",
    source: "fallback",
    businessName: null,
    tagline: null,
    summary: null,
    highlights: [],
    nameIdeas: names,
    domainIdeas: domainCandidates(parsed.businessIdea, null),
    previewHtml: renderGiftPreview(parsed.templateId, { ...defaults, recipientName: parsed.recipientName, note: parsed.note }, parsed.businessIdea),
    claimedAt: null,
    failureReason: message,
  }
}

function withExamples(copy: SiteCopy, examples: ExampleCopy | null): SiteCopy {
  if (!examples) return copy
  return {
    ...copy,
    tagline: examples.tagline || copy.tagline,
    summary: examples.summary || copy.summary,
    ctaLabel: examples.ctaLabel,
    footerNote: examples.footerNote || copy.footerNote,
    contactHeading: examples.contactHeading || copy.contactHeading,
    contactBody: examples.contactBody || copy.contactBody,
    contactCta: examples.contactCta || copy.contactCta,
    authorName: examples.authorName || copy.authorName,
    authorBio: examples.authorBio || copy.authorBio,
    highlight1: solidTitle(examples.pieces[0].title, copy.highlight1),
    highlight2: solidTitle(examples.pieces[1].title, copy.highlight2),
    highlight3: solidTitle(examples.pieces[2].title, copy.highlight3),
    body1: examples.pieces[0].body,
    body2: examples.pieces[1].body,
    body3: examples.pieces[2].body,
  }
}

async function lookupDomains(
  record: { businessIdea: string; answers?: string[]; businessName: string | null },
  options: GiftOptions,
): Promise<string[]> {
  if (!options.checkDomains) return []
  const hosts = domainCandidates([record.businessIdea, ...(record.answers ?? [])].filter(Boolean).join(" "), record.businessName)
  try {
    const checked = await options.checkDomains(hosts)
    return checked.filter((domain) => domain.status === "available").slice(0, 4).map((domain) => domain.host)
  } catch {
    return []
  }
}

async function toResponse(record: GiftRecord, options: GiftOptions): Promise<GiftResponse> {
  const siteUrl = options.siteUrl.replace(/\/+$/, "")
  const hosts = domainCandidates([record.businessIdea, ...(record.answers ?? [])].filter(Boolean).join(" "), record.businessName)
  const domains = (record.availableDomains ?? []).slice(0, 4).map((host) => ({ host, status: "available" as const, searchUrl: "" }))
  return {
    url: `${siteUrl}/g/${record.id}`,
    gift: {
      id: record.id,
      recipientName: record.recipientName,
      note: record.note,
      templateId: record.templateId,
      status: record.status,
      businessName: record.businessName,
      tagline: record.tagline,
      nameIdeas: record.nameIdeas,
      domainIdeas: hosts,
      domains,
      artSvg: starterArt(directionFor(record.templateId, record.businessIdea), hashText(record.businessIdea)),
      claimedAt: record.claimedAt,
      deployUrl: deployUrlFor(record, options.deployRepositoryUrl ?? undefined, siteUrl),
      senderName: record.senderName ?? "",
      hasGiftCard: Boolean(record.giftCard && !record.giftCard.deleted && (record.giftCard.codeCipher || record.giftCard.linkCipher)),
      giftCardLabel: record.giftCard?.deleted ? "" : record.giftCard?.label ?? "",
      packageChoice: publicPackage(record),
      hero: record.hero?.kind === "svg" ? null : record.hero ?? null,
      buildStartedAt: record.buildStartedAt ?? null,
      buildFinishedAt: record.buildFinishedAt ?? null,
      buildDurationMs: record.buildDurationMs ?? null,
      buildPrimitives: record.buildPrimitives ?? null,
    },
  }
}

type ParsedGift = {
  recipientName: string
  businessIdea: string
  note: string
  templateId: TemplateId
  senderName: string
  answers: string[]
  packageChoice: PackageChoice
  giftCard: { label: string; link: string; code: string }
  forceStub: boolean
}

function parseInput(input: CreateInput): { ok: true } & ParsedGift | { ok: false; status: number; error: string } {
  const recipientName = stripLinks(cleanLine(input.recipientName))
  const businessIdea = stripLinks(cleanLine(input.businessIdea))
  const note = stripLinks(cleanNote(input.note))
  const senderName = stripLinks(cleanLine(input.senderName))
  if (!recipientName) return { ok: false, status: 400, error: "Enter their name." }
  if ([...recipientName].length > LIMITS.name || [...senderName].length > LIMITS.name) {
    return { ok: false, status: 400, error: "That name is too long." }
  }
  if ([...businessIdea].length < 20) {
    return { ok: false, status: 400, error: "Describe the idea in at least a short sentence." }
  }
  if ([...businessIdea].length > LIMITS.idea) return { ok: false, status: 400, error: "That idea is too long." }
  if (!note) return { ok: false, status: 400, error: "Add a short note." }
  if ([...note].length > LIMITS.note) return { ok: false, status: 400, error: "That note is too long." }

  const template = input.template
  let templateId: TemplateId
  if (template === undefined || template === null || template === "" || template === "auto") {
    templateId = chooseTemplate(businessIdea)
  } else if (typeof template === "string" && isTemplateId(template)) {
    templateId = template
  } else {
    return { ok: false, status: 400, error: "Pick a starter." }
  }

  const answers = parseAnswers(input.answers)
  if (!answers.ok) return answers
  const giftCard = parseGiftCard(input.giftCard)
  if (!giftCard.ok) return giftCard

  const screened = [recipientName, senderName, businessIdea, note, ...answers.answers]
  if (screened.some((part) => isBlocked(part))) {
    return { ok: false, status: 400, error: REJECT_WORDS }
  }
  const forceStub = screened.some((part) => looksLikeInjection(part))

  return {
    ok: true,
    recipientName,
    businessIdea,
    note,
    templateId,
    senderName,
    answers: answers.answers,
    packageChoice: parsePackage(input.packageChoice, hashText(`${recipientName} ${businessIdea}`)),
    giftCard: giftCard.card,
    forceStub,
  }
}

function parseAnswers(value: unknown): { ok: true; answers: string[] } | { ok: false; status: number; error: string } {
  if (value === undefined || value === null) return { ok: true, answers: [] }
  if (!Array.isArray(value)) return { ok: false, status: 400, error: "Answers should be a short list." }
  if (value.length > 5) return { ok: false, status: 400, error: "That is too many answers." }
  const answers = value.map((item) => stripLinks(cleanLine(item))).filter(Boolean)
  if (answers.some((answer) => [...answer].length > 240)) return { ok: false, status: 400, error: "One of those answers is too long." }
  return { ok: true, answers }
}

function parseGiftCard(value: unknown): { ok: true; card: ParsedGift["giftCard"] } | { ok: false; status: number; error: string } {
  const empty = { label: "", link: "", code: "" }
  if (value === undefined || value === null) return { ok: true, card: empty }
  if (typeof value !== "object") return { ok: false, status: 400, error: "The gift card could not be read." }
  const record = value as Record<string, unknown>
  const label = cleanText(record.label, { maxChars: 80 })
  if (label && isBlocked(label)) return { ok: false, status: 400, error: REJECT_WORDS }
  const link = cleanLine(record.link)
  const code = cleanLine(record.code)
  if ([...link].length > 400 || [...code].length > 200) return { ok: false, status: 400, error: "That gift card is too long." }
  if (link) {
    const checked = checkGiftLink(link)
    if (!checked.ok) return { ok: false, status: 400, error: checked.error }
  }
  return { ok: true, card: { label, link, code } }
}

function sealGiftCard(card: ParsedGift["giftCard"]): { ok: true; card: GiftRecord["giftCard"] } | { ok: false; status: number; error: string } {
  if (!card.link && !card.code) return { ok: true, card: null }
  const key = giftCardKey()
  if (!key) return { ok: false, status: 400, error: "Gift cards are turned off on this site." }
  return {
    ok: true,
    card: {
      label: card.label,
      linkCipher: card.link ? encryptSecret(card.link, key) : "",
      codeCipher: card.code ? encryptSecret(card.code, key) : "",
      deleted: false,
      reveals: 0,
    },
  }
}

export async function revealGiftCard(store: GiftStore, id: string): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  if (!isGiftId(id)) return { ok: false, status: 404, error: "This gift link does not match a saved gift." }
  const record = await store.get(id)
  if (!record?.giftCard || record.giftCard.deleted) return { ok: false, status: 404, error: "There is no gift card on this gift." }
  if (record.giftCard.reveals >= 12) return { ok: false, status: 429, error: "This gift card has been opened too many times." }
  const key = giftCardKey()
  if (!key) return { ok: false, status: 400, error: "Gift cards are turned off on this site." }
  const link = record.giftCard.linkCipher ? decryptSecret(record.giftCard.linkCipher, key) : ""
  const code = record.giftCard.codeCipher ? decryptSecret(record.giftCard.codeCipher, key) : ""
  if (record.giftCard.linkCipher && link === null) return { ok: false, status: 400, error: "The gift card could not be opened." }
  if (record.giftCard.codeCipher && code === null) return { ok: false, status: 400, error: "The gift card could not be opened." }
  record.giftCard.reveals += 1
  await store.put(record)
  console.error(`gift card revealed ${record.id}`)
  const checked = link ? checkGiftLink(link) : null
  return {
    ok: true,
    body: {
      label: record.giftCard.label,
      link: link || "",
      linkHost: checked && checked.ok ? checked.host : "",
      linkTrusted: checked && checked.ok ? checked.trusted : false,
      code: code || "",
      warning: "Pitch Moon did not buy this card or check the balance. Check the sender and the site before you redeem. Treat the gift link like cash.",
    },
  }
}

export async function deleteGiftCard(store: GiftStore, id: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!isGiftId(id)) return { ok: false, status: 404, error: "This gift link does not match a saved gift." }
  const record = await store.get(id)
  if (!record?.giftCard) return { ok: false, status: 404, error: "There is no gift card on this gift." }
  record.giftCard = { label: "", linkCipher: "", codeCipher: "", deleted: true, reveals: record.giftCard.reveals }
  await store.put(record)
  console.error(`gift card deleted ${record.id}`)
  return { ok: true }
}

function publicPackage(record: GiftRecord): PackageChoice {
  return parsePackage(record.packageChoice, hashText(record.id || record.businessIdea))
}

function cleanLine(value: unknown): string {
  return cleanText(value, { maxChars: 600 })
}

function cleanNote(value: unknown): string {
  return cleanText(value, { maxChars: 400, multiline: true })
}
