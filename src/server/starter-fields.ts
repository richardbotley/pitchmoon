import type { SiteFields, TemplateId } from "../types.ts"
import { artDataUri, directionFor, hashText, starterArt, type ArtDirection } from "./art.ts"
import { sectionDefaults } from "./copy.ts"

export function starterChrome(fields: SiteFields, templateId: TemplateId, seedText: string, sender = ""): Record<string, string> {
  const direction = directionFor(templateId, seedText)
  const seed = hashText(seedText || fields.businessName)
  const name = fields.businessName || "This place"
  const sections = sectionDefaults(templateId, name, fields.summary || fields.tagline || name)
  return {
    body1: fields.body1?.trim() || cardSentence(fields.highlight1, name, templateId),
    body2: fields.body2?.trim() || cardSentence(fields.highlight2, name, templateId),
    body3: fields.body3?.trim() || cardSentence(fields.highlight3, name, templateId),
    ctaLabel: fields.ctaLabel?.trim() || defaultCta(templateId),
    footerNote: fields.footerNote?.trim() || sections.footerNote,
    contactHeading: fields.contactHeading?.trim() || sections.contactHeading,
    contactBody: fields.contactBody?.trim() || sections.contactBody,
    contactCta: fields.contactCta?.trim() || sections.contactCta,
    navHome: fields.navHome?.trim() || "Home",
    navMid: fields.navMid?.trim() || sections.navMid,
    navContact: fields.navContact?.trim() || "Contact",
    authorName: fields.authorName?.trim() || sections.authorName,
    authorBio: fields.authorBio?.trim() || sections.authorBio,
    ribbon: ribbonLine(fields.recipientName, sender),
    artSrc: artDataUri(starterArt(direction, seed)),
    hours: "",
  }
}

function defaultCta(templateId: TemplateId): string {
  if (templateId === "shop") return "Browse the goods"
  if (templateId === "portfolio") return "See the work"
  if (templateId === "business") return "Get in touch"
  return "Read more"
}

export function directionName(templateId: TemplateId, idea: string): ArtDirection {
  return directionFor(templateId, idea)
}

export function cardSentence(title: string, name: string, templateId: TemplateId): string {
  const text = title.replace(/\s+/g, " ").trim()
  if (!text) return ""
  if (/[.!?]$/.test(text) && text.length > 48) return text
  if (templateId === "shop") return `${text}. You can ask for this at ${name}.`
  if (templateId === "portfolio") return `${text}. A piece from the work of ${name}.`
  if (templateId === "business") return `${text}. Ask ${name} how to begin.`
  return `${text}. A shorter piece beside the main essay.`
}

export function ribbonLine(recipient: string, sender: string): string {
  const who = recipient.trim() || "you"
  if (sender.trim()) return `A gift for ${who}, from ${sender.trim()}, made as a gift on Pitch Moon.`
  return `A gift for ${who}, made as a gift on Pitch Moon.`
}
