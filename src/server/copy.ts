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
  const section = sectionDefaults(input.templateId, businessName, idea)

  return {
    businessName,
    tagline: taglineFor(input.templateId, businessName, idea),
    summary: clip(`${businessName} starts here. ${capitalise(sentence)}`, 320),
    highlight1: clip(solidTitle(firstAnswer(input.answers), words.slice(0, 3).join(" ") || focus), 80),
    highlight2: secondLine(input.templateId),
    highlight3: thirdLine(input.templateId),
    footerNote: section.footerNote,
    contactHeading: section.contactHeading,
    contactBody: section.contactBody,
    contactCta: section.contactCta,
    navHome: "Home",
    navMid: section.navMid,
    navContact: "Contact",
    authorName: section.authorName,
    authorBio: section.authorBio,
    recipientName: clip(input.recipientName, 80),
    note: clip(input.note.replace(/\s+/g, " ").trim(), 400),
    nameIdeas: names.map((name) => clip(name, 40)),
    domainIdeas: domainsFor(names),
  }
}

/** Reject ultra-short titles like "tips" / "nerds" so post H1s stay real. */
export function solidTitle(value: string | undefined, fallback: string, min = 12): string {
  const clean = (value ?? "").replace(/\s+/g, " ").trim()
  if (clean.length >= min) return clean
  return fallback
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
    footerNote: copy.footerNote,
    contactHeading: copy.contactHeading,
    contactBody: copy.contactBody,
    contactCta: copy.contactCta,
    navHome: copy.navHome,
    navMid: copy.navMid,
    navContact: copy.navContact,
    authorName: copy.authorName,
    authorBio: copy.authorBio,
    recipientName: copy.recipientName,
    note: copy.note,
  }
}

export function sectionDefaults(templateId: TemplateId, businessName: string, idea: string) {
  const short = clip(idea, 120)
  if (templateId === "shop") {
    return {
      navMid: "Products",
      footerNote: clip(`${businessName} keeps a short list of goods for everyday use.`, 180),
      contactHeading: "Visit or write",
      contactBody: clip(`Ask about an order, a pickup, or a custom box. ${short}`, 220),
      contactCta: "Say hello",
      authorName: "",
      authorBio: "",
    }
  }
  if (templateId === "portfolio") {
    return {
      navMid: "Work",
      footerNote: clip(`${businessName} shares recent work and a way to get in touch.`, 180),
      contactHeading: "Start a project",
      contactBody: clip(`Tell me what you need and when you need it. ${short}`, 220),
      contactCta: "Get in touch",
      authorName: "",
      authorBio: "",
    }
  }
  if (templateId === "waitlist") {
    return {
      navMid: "Join",
      footerNote: clip(`${businessName} opens quietly. Leave a note and we will write back.`, 180),
      contactHeading: "Questions before launch",
      contactBody: clip(`Ask about timing, access, or what arrives first. ${short}`, 220),
      contactCta: "Ask a question",
      authorName: "",
      authorBio: "",
    }
  }
  return {
    navMid: "Posts",
    footerNote: clip(`${businessName} publishes short notes from the work in progress.`, 180),
    contactHeading: "Write to the editor",
    contactBody: clip(`Send a note, a tip, or a question about the next piece. ${short}`, 220),
    contactCta: "Send a note",
    authorName: clip(businessName, 60),
    authorBio: clip(`The person behind ${businessName}. ${capitalise(short)}`, 220),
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
