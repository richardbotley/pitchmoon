import type { SiteCopy, SiteFields, TemplateId } from "../types.ts"
import { clip, contentWords, domainsFor, localNames, titleWord } from "./names.ts"

export type CopyInput = {
  recipientName: string
  businessIdea: string
  note: string
  templateId: TemplateId
  answers?: string[]
}

export function stubCopy(input: CopyInput): SiteCopy {
  const names = localNames(input.businessIdea)
  const businessName = clip(names[0] ?? "New Venture", 60)
  const words = contentWords(input.businessIdea).slice(0, 4).map(titleWord)
  const focus = words.join(" ") || businessName
  const idea = clip(input.businessIdea, 280)
  const sentence = /[.!?]$/.test(idea) ? idea : `${idea}.`

  return {
    businessName,
    tagline: taglineFor(input.templateId, businessName, idea),
    summary: clip(`${businessName} starts here. ${capitalise(sentence)}`, 320),
    highlight1: clip(firstAnswer(input.answers) || words.slice(0, 3).join(" ") || focus, 80),
    highlight2: secondLine(input.templateId),
    highlight3: thirdLine(input.templateId),
    recipientName: clip(input.recipientName, 80),
    note: clip(input.note.replace(/\s+/g, " ").trim(), 400),
    nameIdeas: names.map((name) => clip(name, 40)),
    domainIdeas: domainsFor(names),
  }
}

export function fieldsFromCopy(copy: SiteCopy): SiteFields {
  return {
    businessName: copy.businessName,
    tagline: copy.tagline,
    summary: copy.summary,
    highlight1: copy.highlight1,
    highlight2: copy.highlight2,
    highlight3: copy.highlight3,
    body1: copy.body1,
    body2: copy.body2,
    body3: copy.body3,
    ctaLabel: copy.ctaLabel,
    recipientName: copy.recipientName,
    note: copy.note,
  }
}

function taglineFor(templateId: TemplateId, name: string, idea: string): string {
  const short = clip(idea, 72)
  if (templateId === "shop") return clip(`${name}. ${short}`, 100)
  if (templateId === "portfolio") return clip(`Work by ${name}. ${short}`, 100)
  if (templateId === "waitlist") return clip(`${name} is on the way. ${short}`, 100)
  return clip(`Notes from ${name}. ${short}`, 100)
}

function secondLine(templateId: TemplateId): string {
  if (templateId === "shop") return "Packed by hand"
  if (templateId === "portfolio") return "Recent work"
  if (templateId === "waitlist") return "A note at launch"
  return "Shorter pieces beside it"
}

function thirdLine(templateId: TemplateId): string {
  if (templateId === "shop") return "A short list of goods"
  if (templateId === "portfolio") return "A way to get in touch"
  if (templateId === "waitlist") return "Nothing before then"
  return "One main essay"
}

function firstAnswer(answers: string[] | undefined): string {
  for (const answer of answers ?? []) {
    const clean = answer.replace(/\s+/g, " ").trim()
    if (clean) return clean
  }
  return ""
}

function capitalise(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}
