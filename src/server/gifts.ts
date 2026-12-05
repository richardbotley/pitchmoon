import type { DomainCheck, GiftResponse, SiteFields, TemplateId } from "../types.ts"
import { directionFor, hashText, starterArt } from "./art.ts"
import { fieldsFromCopy } from "./copy.ts"
import { starterChrome } from "./starter-fields.ts"
import { deployUrlFor } from "./deploy.ts"
import { domainCandidates, uncheckedDomain } from "./domains.ts"
import { renderTemplate } from "./html.ts"
import { localNames } from "./names.ts"
import type { Personaliser } from "./personalise.ts"
import { isGiftId, type GiftRecord, type GiftStore } from "./store.ts"
import { chooseTemplate, isTemplateId, templateDefaults, templateHtml } from "./templates.ts"

export type CreateInput = {
  recipientName: unknown
  businessIdea: unknown
  note: unknown
  template: unknown
}

export type GiftOptions = {
  siteUrl: string
  deployRepositoryUrl?: string | null
  now?: () => string
  createId?: () => string
  checkDomains?: (hosts: string[]) => Promise<DomainCheck[]>
}

export type CreateResult = { ok: true; body: GiftResponse } | { ok: false; status: number; error: string }

const LIMITS = {
  name: 80,
  idea: 600,
  note: 400,
}

export async function createGift(
  store: GiftStore,
  personaliser: Personaliser,
  input: CreateInput,
  options: GiftOptions,
): Promise<CreateResult> {
  const parsed = parseInput(input)
  if (!parsed.ok) return parsed

  const templateId = parsed.templateId
  const now = options.now ?? (() => new Date().toISOString())
  const id = options.createId?.() ?? crypto.randomUUID()
  const base = {
    recipientName: parsed.recipientName,
    businessIdea: parsed.businessIdea,
    note: parsed.note,
    templateId,
  }

  let record: GiftRecord
  try {
    const result = await personaliser.personalise(base)
    if (result.ok) {
      record = {
        id,
        createdAt: now(),
        recipientName: parsed.recipientName,
        businessIdea: parsed.businessIdea,
        note: parsed.note,
        templateId,
        status: "ready",
        source: result.source,
        businessName: result.copy.businessName,
        tagline: result.copy.tagline,
        summary: result.copy.summary,
        highlights: [result.copy.highlight1, result.copy.highlight2, result.copy.highlight3],
        nameIdeas: result.copy.nameIdeas,
        domainIdeas: result.copy.domainIdeas,
        previewHtml: renderGiftPreview(templateId, fieldsFromCopy(result.copy), parsed.businessIdea),
        claimedAt: null,
        failureReason: null,
      }
    } else {
      console.error(`personalisation fallback: ${result.message}`)
      record = fallbackRecord(id, now(), parsed, result.message)
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Personalisation failed."
    console.error(`personalisation fallback: ${message}`)
    record = fallbackRecord(id, now(), parsed, message)
  }

  await store.put(record)
  return { ok: true, body: await toResponse(record, options) }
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

export async function previewHtml(store: GiftStore, id: string): Promise<string | null> {
  if (!isGiftId(id)) return null
  const record = await store.get(id)
  if (!record) return null
  return record.previewHtml
}

function renderGiftPreview(templateId: TemplateId, fields: SiteFields, seedText: string): string {
  const defaults = templateDefaults(templateId)
  return renderTemplate(templateHtml(templateId), {
    ...defaults,
    ...fields,
    ...starterChrome(fields, templateId, seedText),
  })
}

function fallbackRecord(
  id: string,
  createdAt: string,
  parsed: { recipientName: string; businessIdea: string; note: string; templateId: TemplateId },
  message: string,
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

async function toResponse(record: GiftRecord, options: GiftOptions): Promise<GiftResponse> {
  const siteUrl = options.siteUrl.replace(/\/+$/, "")
  const hosts = domainCandidates(record.businessIdea, record.businessName)
  const domains = options.checkDomains ? await options.checkDomains(hosts) : hosts.map(uncheckedDomain)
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
      deployUrl: deployUrlFor(record, options.deployRepositoryUrl ?? undefined),
    },
  }
}

function parseInput(input: CreateInput):
  | { ok: true; recipientName: string; businessIdea: string; note: string; templateId: TemplateId }
  | { ok: false; status: number; error: string } {
  const recipientName = cleanLine(input.recipientName)
  const businessIdea = cleanLine(input.businessIdea)
  const note = cleanNote(input.note)
  if (!recipientName) return { ok: false, status: 400, error: "Enter their name." }
  if (recipientName.length > LIMITS.name) return { ok: false, status: 400, error: "That name is too long." }
  if (businessIdea.length < 8) return { ok: false, status: 400, error: "Describe the idea in a few words." }
  if (businessIdea.length > LIMITS.idea) return { ok: false, status: 400, error: "That idea is too long." }
  if (!note) return { ok: false, status: 400, error: "Add a short note." }
  if (note.length > LIMITS.note) return { ok: false, status: 400, error: "That note is too long." }

  const template = input.template
  let templateId: TemplateId
  if (template === undefined || template === null || template === "" || template === "auto") {
    templateId = chooseTemplate(businessIdea)
  } else if (typeof template === "string" && isTemplateId(template)) {
    templateId = template
  } else {
    return { ok: false, status: 400, error: "Pick a starter." }
  }

  return { ok: true, recipientName, businessIdea, note, templateId }
}

function cleanLine(value: unknown): string {
  if (typeof value !== "string") return ""
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim()
}

function cleanNote(value: unknown): string {
  if (typeof value !== "string") return ""
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\r\n/g, "\n").trim()
}
