import { directionFor, hashText } from "./art.ts"
import type { GiftRecord } from "./store.ts"

const DEPLOY_BASE = "https://app.netlify.com/start/deploy"
const URL_LIMIT = 1800

export function deployUrlFor(gift: GiftRecord, repositoryUrl: string | undefined): string | null {
  if (!repositoryUrl) return null
  let repository: URL
  try {
    repository = new URL(repositoryUrl)
  } catch {
    return null
  }
  if (repository.protocol !== "https:") return null

  const deploy = new URL(DEPLOY_BASE)
  deploy.searchParams.set("repository", repository.toString())
  deploy.searchParams.set("create_from_path", `templates/${gift.templateId}`)

  if (gift.status !== "ready" || !gift.businessName) {
    return deploy.toString()
  }

  const pairs: Array<[string, string]> = [
    ["ART_SEED", String(hashText(gift.businessIdea))],
    ["DIRECTION", directionFor(gift.templateId, gift.businessIdea)],
    ["BUSINESS_NAME", gift.businessName],
    ["TAGLINE", gift.tagline ?? ""],
    ["HIGHLIGHT_1", gift.highlights[0] ?? ""],
    ["HIGHLIGHT_2", gift.highlights[1] ?? ""],
    ["HIGHLIGHT_3", gift.highlights[2] ?? ""],
    ["RECIPIENT_NAME", gift.recipientName],
    ["NOTE", gift.note],
    ["SUMMARY", gift.summary ?? ""],
  ]

  const kept: Array<[string, string]> = []
  for (const [key, value] of pairs) {
    const clean = value.replace(/\s+/g, " ").trim()
    if (!clean) continue
    kept.push([key, clean])
    const candidate = `${deploy.toString()}#${hashOf(kept)}`
    if (candidate.length > URL_LIMIT) {
      kept.pop()
    }
  }

  if (kept.length === 0) return deploy.toString()
  return `${deploy.toString()}#${hashOf(kept)}`
}

function hashOf(pairs: Array<[string, string]>): string {
  return pairs.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join("&")
}
