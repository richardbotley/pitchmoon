import { directionFor, hashText } from "./art.ts"
import type { GiftRecord } from "./store.ts"

const DEPLOY_BASE = "https://app.netlify.com/start/deploy"
const URL_LIMIT = 1800

export function deployUrlFor(gift: GiftRecord, repositoryUrl: string | undefined, siteUrl = ""): string | null {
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
    ["SENDER_NAME", gift.senderName ?? ""],
    ["NOTE", gift.note],
    ["SUMMARY", gift.summary ?? ""],
    ["IMAGE_URL", absoluteImage(gift, siteUrl)],
    ["IMAGE_CREDIT", gift.hero?.credit ?? ""],
    ["CREDIT_HREF", gift.hero?.creditHref ?? ""],
    ["ITEM_IMAGE_1", gift.itemImages?.[0]?.url ?? ""],
    ["ITEM_IMAGE_2", gift.itemImages?.[1]?.url ?? ""],
    ["ITEM_IMAGE_3", gift.itemImages?.[2]?.url ?? ""],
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

  if (!kept.some(([key]) => key === "IMAGE_URL")) {
    for (let index = kept.length - 1; index >= 0; index -= 1) {
      const key = kept[index]?.[0]
      if (key === "IMAGE_CREDIT" || key === "CREDIT_HREF") kept.splice(index, 1)
    }
  }

  if (kept.length === 0) return deploy.toString()
  return `${deploy.toString()}#${hashOf(kept)}`
}

function absoluteImage(gift: GiftRecord, siteUrl: string): string {
  const url = gift.hero?.url ?? ""
  if (!url || gift.hero?.kind === "svg") return ""
  if (/^https:\/\//.test(url)) return url
  const origin = siteUrl.replace(/\/+$/, "")
  if (!origin || !url.startsWith("/")) return ""
  return `${origin}${url}`
}

function hashOf(pairs: Array<[string, string]>): string {
  return pairs.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join("&")
}
