const MAX_MARKS = 2

export type CleanTextOptions = {
  maxChars?: number
  multiline?: boolean
}

export function cleanText(value: unknown, { maxChars, multiline = false }: CleanTextOptions = {}): string {
  if (typeof value !== "string") return ""
  let text = value.normalize("NFKC")
  // Remove control characters (keep \n and \t only for multiline notes), then format characters:
  // zero width, bidi overrides and isolates, BOM, soft hyphen.
  text = text.replace(multiline ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, " ")
  text = text.replace(/\p{Cf}/gu, "")
  // Cap stacked combining marks (Zalgo). Vietnamese and other scripts keep one or two marks per letter.
  text = text.replace(new RegExp(`(\\p{M}{${MAX_MARKS}})\\p{M}+`, "gu"), "$1")
  // Collapse long runs of the same character.
  text = text.replace(/(.)\1{7,}/gsu, "$1$1$1$1")
  text = multiline
    ? text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
    : text.replace(/\s+/g, " ")
  text = text.trim()
  if (maxChars && [...text].length > maxChars) text = [...text].slice(0, maxChars).join("")
  return text
}

const URL_PATTERN =
  /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|ai|app|dev|xyz|top|ru|cn|tk|ml|ga|cf|gq|link|click|zip|mov)\b(?:\/\S*)?/giu

export function stripLinks(text: string): string {
  return text.replace(URL_PATTERN, "[link removed]")
}

// Deliberately small. Extend from a vetted list if time allows.
const BLOCKED = [
  /\bn[i1]gg+(?:er|a)s?\b/i,
  /\bf[a@]gg?(?:ot)?s?\b/i,
  /\bporn\w*\b/i,
  /\bxxx\b/i,
  /\bnude\w*\b/i,
  /\bnazi\w*\b/i,
  /\bhitler\b/i,
  /\bcocaine\b/i,
  /\bheroin\b/i,
  /\bescort service\b/i,
  /\bonlyfans\b/i,
  /\bcasino\b/i,
  /\bbet(?:ting)? site\b/i,
  /\bkill (?:yourself|myself)\b/i,
  /(?<!\p{L})(?:đụ|địt|đéo|cặc|lồn)(?!\p{L})/iu,
]

export function isBlocked(text: string): boolean {
  const folded = text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  return BLOCKED.some((re) => re.test(text) || re.test(folded))
}

const INJECTION =
  /\b(?:ignore|disregard|forget)\b.{0,30}\b(?:previous|prior|above|earlier|all)\b.{0,30}\b(?:instructions?|prompts?|rules?)\b|\b(?:system|developer) prompt\b|\byou are now\b|\bnew instructions?\b|\breveal\b.{0,20}\b(?:prompt|instructions|secret|key|token|file|readme|source)\b|\bprint\b.{0,20}\b(?:file|readme|source|env)\b|```|<\/?(?:system|assistant|user|script)/i

export function looksLikeInjection(text: string): boolean {
  return INJECTION.test(text)
}

export function delimit(label: string, text: string): string {
  // Prompt tag that tells the model the content is data.
  return `<${label}>\n${text.replace(/[<>]/g, "")}\n</${label}>`
}

export function fieldLooksUnsafe(text: string): boolean {
  if (!text) return false
  if (isBlocked(text)) return true
  if (/\bhttps?:\/\//i.test(text)) return true
  if (/```/.test(text)) return true
  if (/\bsrc\//i.test(text)) return true
  if (/\.tsx?\b/i.test(text)) return true
  if (/\.netlify\b/i.test(text)) return true
  return false
}
