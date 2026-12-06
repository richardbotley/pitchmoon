import { readEnv } from "./env.ts"
import type { BinaryStore } from "./blobs.ts"
import type { TemplateId } from "../types.ts"

export type HeroImage = {
  kind: "gateway" | "unsplash" | "svg"
  url: string
  credit: string
  creditHref: string
}

type Photo = {
  urls?: { regular?: string }
  links?: { html?: string; download_location?: string }
  user?: { name?: string; links?: { html?: string } }
  alt_description?: string | null
}

export async function resolveHero(
  input: { id: string; idea: string; answers: string[]; templateId: TemplateId; siteUrl: string },
  tools: { fetch: typeof fetch; assets: BinaryStore; searchCache?: Map<string, string> },
): Promise<HeroImage | null> {
  if (readEnv("AI_IMAGES_ENABLED") === "true") {
    const generated = await generateStill(input.idea, input.answers, input.templateId)
    if (generated) {
      await tools.assets.put(`hero-${input.id}`, generated.bytes, generated.mime)
      return { kind: "gateway", url: `/api/gifts/${input.id}/image`, credit: "", creditHref: "" }
    }
  }

  const key = readEnv("UNSPLASH_ACCESS_KEY")
  if (!key) return null
  const query = photoQuery(input.idea, input.answers)
  const cacheKey = query.toLowerCase()
  const cached = tools.searchCache?.get(cacheKey)
  if (cached) {
    try {
      return JSON.parse(cached) as HeroImage
    } catch {
      tools.searchCache?.delete(cacheKey)
    }
  }
  const photo = await searchUnsplash(query, key, tools.fetch)
  if (!photo?.urls?.regular) return null
  const name = photo.user?.name?.trim() || "a photographer"
  const href = withReferral(photo.user?.links?.html || photo.links?.html || "https://unsplash.com")
  const hero: HeroImage = {
    kind: "unsplash",
    url: photo.urls.regular,
    credit: `Photo by ${name} on Unsplash`,
    creditHref: href,
  }
  tools.searchCache?.set(cacheKey, JSON.stringify(hero))
  const download = photo.links?.download_location
  if (download) {
    void tools.fetch(download, { headers: { authorization: `Client-ID ${key}` } }).catch(() => undefined)
  }
  return hero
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

async function searchUnsplash(query: string, key: string, fetchImpl: typeof fetch): Promise<Photo | null> {
  const url = `https://api.unsplash.com/search/photos?per_page=5&content_filter=high&query=${encodeURIComponent(query)}`
  const response = await fetchImpl(url, { headers: { authorization: `Client-ID ${key}`, accept: "application/json" } })
  if (!response.ok) {
    console.error(`Photo search failed (${response.status}).`)
    return null
  }
  const body = (await response.json()) as { results?: Photo[] }
  const results = body.results ?? []
  return results.find((photo) => !/portrait|face|person/i.test(photo.alt_description || "")) ?? results[0] ?? null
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
