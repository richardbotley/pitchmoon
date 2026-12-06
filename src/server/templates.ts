import { templateSources } from "./template-sources.ts"
import type { SiteFields, TemplateId } from "../types.ts"
import { TEMPLATE_IDS } from "../types.ts"

const RULES: Array<[RegExp, TemplateId]> = [
  [/\b(shop|store|sell|bakery|ceramic|candle|pottery|jewellery|jewelry|clothes|tea|coffee|loaf|loaves)\b/i, "shop"],
  [/\b(blog|newsletter|essay|journal|writing|stories|magazine|poems|poetry)\b/i, "blog"],
  [/\b(service|services|consultant|coaching|agency|clinic|practice|trades?)\b/i, "business"],
  [/\b(portfolio|photographer|designer|studio|freelance|architect|illustration|painter)\b/i, "portfolio"],
]

export function chooseTemplate(idea: string): TemplateId {
  for (const [pattern, id] of RULES) {
    if (pattern.test(idea)) return id
  }
  return "portfolio"
}

export function isTemplateId(value: string): value is TemplateId {
  return (TEMPLATE_IDS as readonly string[]).includes(value)
}

export function templateHtml(id: TemplateId): string {
  return templateSources[id].html
}

export function templateDefaults(id: TemplateId): SiteFields & Record<string, string> {
  return templateSources[id].defaults
}
