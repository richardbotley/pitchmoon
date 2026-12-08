import { readEnv } from "./env.ts"
import type { BinaryStore } from "./blobs.ts"
import type { TemplateId } from "../types.ts"

export type HeroImage = {
  kind: "gateway" | "unsplash" | "svg"
  url: string
  credit: string
  creditHref: string
}

export type ItemImage = {
  url: string
  credit: string
  creditHref: string
}

export type GiftPhotos = {
  hero: HeroImage | null
  items: ItemImage[]
}

type Photo = {
  id?: string
  urls?: { regular?: string; small?: string }
  links?: { html?: string; download_location?: string }
  user?: { name?: string; links?: { html?: string } }
  alt_description?: string | null
}

/** Demo Unsplash apps are capped at ~50 req/hour. Pause soft when we hit it. */
let unsplashPausedUntil = 0

export function unsplashIsPaused(now = Date.now()): boolean {
  return now < unsplashPausedUntil
}

export function pauseUnsplash(ms: number, now = Date.now()): void {
  unsplashPausedUntil = Math.max(unsplashPausedUntil, now + Math.max(0, ms))
}

export function resetUnsplashPause(): void {
  unsplashPausedUntil = 0
}

export async function resolveHero(
  input: { id: string; idea: string; answers: string[]; templateId: TemplateId; siteUrl: string },
  tools: { fetch: typeof fetch; assets: BinaryStore; searchCache?: Map<string, string> },
): Promise<HeroImage | null> {
  const photos = await resolveGiftPhotos(
    { ...input, highlights: [] },
    tools,
  )
  return photos.hero
}

/** Three Unsplash stills for goods/work cards. Prefer resolveGiftPhotos so hero+items share one search. */
export async function resolveItemImages(
  input: { idea: string; answers: string[]; highlights: string[] },
  tools: { fetch: typeof fetch; searchCache?: Map<string, string> },
): Promise<ItemImage[]> {
  const photos = await resolveGiftPhotos(
    { id: "", idea: input.idea, answers: input.answers, highlights: input.highlights, templateId: "shop", siteUrl: "" },
    { ...tools, assets: { async get() { return null }, async put() {} }, skipAiHero: true },
  )
  return photos.items
}

/**
 * One Unsplash search for hero + up to three item stills.
 * Soft-fails (null / []) when the key is missing, the demo rate limit trips, or the API errors.
 */
export async function resolveGiftPhotos(
  input: {
    id: string
    idea: string
    answers: string[]
    highlights: string[]
    templateId: TemplateId
    siteUrl: string
  },
  tools: {
    fetch: typeof fetch
    assets: BinaryStore
    searchCache?: Map<string, string>
    skipAiHero?: boolean
  },
): Promise<GiftPhotos> {
  let hero: HeroImage | null = null
  if (!tools.skipAiHero && readEnv("AI_IMAGES_ENABLED") === "true") {
    const generated = await generateStill(input.idea, input.answers, input.templateId)
    if (generated) {
      await tools.assets.put(`hero-${input.id}`, generated.bytes, generated.mime)
      hero = { kind: "gateway", url: `/api/gifts/${input.id}/image`, credit: "", creditHref: "" }
    }
  }

  const key = readEnv("UNSPLASH_ACCESS_KEY")
  if (!key || unsplashIsPaused()) {
    return { hero, items: [] }
  }

  const query = input.highlights.length
    ? itemPhotoQuery(input.idea, input.answers, input.highlights)
    : photoQuery(input.idea, input.answers)
  const cacheKey = `gift-photos:${query.toLowerCase()}`
  const cached = tools.searchCache?.get(cacheKey)
  if (cached) {
    try {
      const parsed = JSON.parse(cached) as { hero: HeroImage | null; items: ItemImage[] }
      return {
        hero: hero ?? parsed.hero,
        items: Array.isArray(parsed.items) ? parsed.items.slice(0, 3) : [],
      }
    } catch {
      tools.searchCache?.delete(cacheKey)
    }
  }

  const photos = await searchUnsplash(query, key, tools.fetch, 12)
  if (photos.length === 0) {
    // Cache empty briefly via pause already set on 403/429; for soft empty, still cache so we do not re-hit.
    tools.searchCache?.set(cacheKey, JSON.stringify({ hero: null, items: [] }))
    return { hero, items: [] }
  }

  const nonPortrait = photos.filter((photo) => !isPortrait(photo))
  const pool = nonPortrait.length > 0 ? nonPortrait : photos
  const used: Photo[] = []

  let unsplashHero: HeroImage | null = null
  if (!hero) {
    const pick = pool[0]
    if (pick?.urls?.regular) {
      unsplashHero = toHero(pick)
      used.push(pick)
    }
  }

  const items: ItemImage[] = []
  for (const photo of pool) {
    if (items.length >= 3) break
    if (used.includes(photo)) continue
    if (!photo.urls?.small && !photo.urls?.regular) continue
    items.push(toItem(photo))
    used.push(photo)
  }
  while (items.length < 3) {
    const next = photos.find((photo) => !used.includes(photo) && (photo.urls?.small || photo.urls?.regular))
    if (!next) break
    items.push(toItem(next))
    used.push(next)
  }

  const bundled = { hero: unsplashHero, items }
  tools.searchCache?.set(cacheKey, JSON.stringify(bundled))
  for (const photo of used) trackDownload(photo, key, tools.fetch)
  return { hero: hero ?? unsplashHero, items }
}

export function photoQuery(idea: string, answers: string[]): string {
  const words = `${idea} ${answers.join(" ")}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2)
    .slice(0, 8)
  return words.join(" ") || "still life"
}

export function itemPhotoQuery(idea: string, answers: string[], highlights: string[]): string {
  const highlightWords = highlights
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2)
    .slice(0, 6)
  const base = photoQuery(idea, answers).split(/\s+/).slice(0, 5)
  const words = [...base, ...highlightWords].filter(Boolean)
  return Array.from(new Set(words)).slice(0, 10).join(" ") || "product still life"
}

async function generateStill(idea: string, answers: string[], templateId: TemplateId): Promise<{ bytes: Uint8Array; mime: string } | null> {
  try {
    const { GoogleGenAI } = await import("@google/genai")
    const client = new GoogleGenAI({})
    const palette =
      templateId === "portfolio"
        ? "deep pine and moon gold"
        : templateId === "business"
          ? "night pine and berry"
          : templateId === "blog"
            ? "cream paper and rust"
            : "flour, crust brown, and leaf green"
    const detail = answers.filter(Boolean).slice(0, 2).join(". ")
    const response = await client.models.generateContent({
      model: "gemini-3.1-flash-lite-image",
      contents: `A still life for a gift website, ${palette}, inspired by: ${idea.slice(0, 160)}. ${detail.slice(0, 120)} Flat printed shapes. No text, no letters, no logos, no watermarks, no real people.`,
    })
    const parts = response.candidates?.[0]?.content?.parts ?? []
    for (const part of parts) {
      const data = part.inlineData?.data
      if (!data) continue
      return { bytes: Buffer.from(data, "base64"), mime: part.inlineData?.mimeType || "image/png" }
    }
    return null
  } catch (err) {
    console.error("Image generation failed.", err instanceof Error ? err.message : "error")
    return null
  }
}

async function searchUnsplash(query: string, key: string, fetchImpl: typeof fetch, perPage: number): Promise<Photo[]> {
  if (unsplashIsPaused()) return []
  try {
    const url = `https://api.unsplash.com/search/photos?per_page=${perPage}&content_filter=high&query=${encodeURIComponent(query)}`
    const response = await fetchImpl(url, { headers: { authorization: `Client-ID ${key}`, accept: "application/json" } })
    if (response.status === 403 || response.status === 429) {
      markRateLimited(response)
      return []
    }
    if (!response.ok) {
      console.error(`Photo search failed (${response.status}).`)
      return []
    }
    const body = (await response.json()) as { results?: Photo[] }
    return body.results ?? []
  } catch (err) {
    console.error("Photo search failed.", err instanceof Error ? err.message : "error")
    return []
  }
}

function markRateLimited(response: Response): void {
  const retry = Number(response.headers.get("retry-after"))
  const ms = Number.isFinite(retry) && retry > 0 ? retry * 1000 : 60 * 60 * 1000
  pauseUnsplash(ms)
  console.error(`Unsplash rate limited (${response.status}). Pausing photo search for ${Math.round(ms / 1000)}s.`)
}

function isPortrait(photo: Photo): boolean {
  return /portrait|face|person|people|man|woman/i.test(photo.alt_description || "")
}

function toHero(photo: Photo): HeroImage {
  const name = photo.user?.name?.trim() || "a photographer"
  const href = withReferral(photo.user?.links?.html || photo.links?.html || "https://unsplash.com")
  return {
    kind: "unsplash",
    url: photo.urls?.regular || "",
    credit: `Photo by ${name} on Unsplash`,
    creditHref: href,
  }
}

function toItem(photo: Photo): ItemImage {
  const name = photo.user?.name?.trim() || "a photographer"
  const href = withReferral(photo.user?.links?.html || photo.links?.html || "https://unsplash.com")
  return {
    url: photo.urls?.small || photo.urls?.regular || "",
    credit: `Photo by ${name} on Unsplash`,
    creditHref: href,
  }
}

function trackDownload(photo: Photo, key: string, fetchImpl: typeof fetch) {
  if (unsplashIsPaused()) return
  const download = photo.links?.download_location
  if (!download) return
  void fetchImpl(download, { headers: { authorization: `Client-ID ${key}` } })
    .then((response) => {
      if (response.status === 403 || response.status === 429) markRateLimited(response)
    })
    .catch(() => undefined)
}

function withReferral(href: string): string {
  try {
    const url = new URL(href)
    url.searchParams.set("utm_source", "pitchmoon")
    url.searchParams.set("utm_medium", "referral")
    return url.toString()
  } catch {
    return href
  }
}
