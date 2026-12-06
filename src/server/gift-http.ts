import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { netlifyAssetStore, netlifyGiftStore, netlifyTextCache } from "./blobs.ts"
import { readEnv, resolveSiteUrl } from "./env.ts"
import { giftCardsEnabled } from "./gift-card.ts"
import { buildGift, claimGift, createGift, deleteGiftCard, getGift, previewHtml, revealGiftCard, type CreateInput } from "./gifts.ts"
import { error, json } from "./http.ts"
import { resolveHero } from "./images.ts"
import { createPersonaliser } from "./personalise.ts"
import { questionsFor } from "./questions.ts"
import { checkDomains } from "./rdap.ts"
import { chooseTemplate, isTemplateId } from "./templates.ts"
import type { TemplateId } from "../types.ts"

export type GiftHttpContext = {
  deployContext?: string | null
  siteUrl?: string | null
  origin: string
  waitUntil?: (promise: Promise<unknown>) => void
}

const photoSearchCache = new Map<string, string>()

const PREVIEW_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'",
}

export async function handleGiftRequest(req: Request, httpContext: GiftHttpContext): Promise<Response | null> {
  const url = new URL(req.url)
  const path = url.pathname.replace(/\/+$/, "") || "/"
  const siteUrl = resolveSiteUrl(httpContext.origin, httpContext.siteUrl)
  const options = {
    siteUrl,
    deployRepositoryUrl: readEnv("DEPLOY_REPOSITORY_URL") ?? null,
    checkDomains: (hosts: string[]) =>
      checkDomains(hosts, {
        fetch,
        cache: netlifyTextCache("rdap", httpContext.deployContext),
        budgetMs: 8000,
      }),
    loadHero: (input: { id: string; idea: string; answers: string[]; templateId: TemplateId; siteUrl: string }) =>
      resolveHero(input, {
        fetch,
        assets: netlifyAssetStore(httpContext.deployContext),
        searchCache: photoSearchCache,
      }),
  }

  try {
    if (req.method === "GET" && path.startsWith("/g/")) {
      return unwrapPage()
    }
    if (req.method === "GET" && path.startsWith("/preview/")) {
      const id = path.slice("/preview/".length)
      const html = await previewHtml(netlifyGiftStore(httpContext.deployContext), id)
      if (!html) {
        return new Response("This gift link does not match a saved gift.", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
        })
      }
      return new Response(html, { status: 200, headers: PREVIEW_HEADERS })
    }

    if (path === "/api/spirits" && (req.method === "GET" || req.method === "POST")) {
      const cache = netlifyTextCache("spirits", httpContext.deployContext)
      const day = new Date().toISOString().slice(0, 10)
      const raw = await cache.get("night")
      let count = 0
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as { day?: string; count?: number }
          if (parsed.day === day && typeof parsed.count === "number") count = parsed.count
        } catch {
          count = 0
        }
      }
      if (req.method === "POST") {
        let add = 1
        try {
          const body = JSON.parse(await req.text()) as { n?: unknown }
          if (typeof body.n === "number" && body.n > 0) add = Math.min(4, Math.floor(body.n))
        } catch {
          add = 1
        }
        count += add
        await cache.set("night", JSON.stringify({ day, count }), 48 * 60 * 60 * 1000)
      }
      return json({ count })
    }

    const store = netlifyGiftStore(httpContext.deployContext)
    if (req.method === "GET" && path === "/api/gifts/options") {
      return json({
        giftCards: giftCardsEnabled(),
        agentRunners: readEnv("AGENT_RUNNERS_ENABLED") === "true",
      })
    }
    if (req.method === "POST" && path === "/api/gifts/questions") {
      const text = await req.text()
      if (text.length > 8_000) return error(400, "That request is too large.")
      let body: { businessIdea?: unknown; template?: unknown }
      try {
        body = JSON.parse(text) as { businessIdea?: unknown; template?: unknown }
      } catch {
        return error(400, "Send the idea as JSON.")
      }
      const idea = typeof body.businessIdea === "string" ? body.businessIdea.replace(/\s+/g, " ").trim() : ""
      if (idea.length < 8) return error(400, "Describe the idea in a few words.")
      const templateId: TemplateId = typeof body.template === "string" && isTemplateId(body.template) ? body.template : chooseTemplate(idea)
      const questions = await questionsFor(templateId, idea)
      return json({ questions })
    }
    const image = path.match(/^\/api\/gifts\/([^/]+)\/image$/)
    if (req.method === "GET" && image) {
      const asset = await netlifyAssetStore(httpContext.deployContext).get(`hero-${image[1] ?? ""}`)
      if (!asset) return error(404, "This picture is not here.")
      return new Response(new Blob([Buffer.from(asset.bytes)]), {
        status: 200,
        headers: { "content-type": asset.mime, "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" },
      })
    }
    const card = path.match(/^\/api\/gifts\/([^/]+)\/card$/)
    if (req.method === "POST" && card) {
      const text = await req.text()
      let action = ""
      try {
        action = String((JSON.parse(text) as { action?: unknown }).action ?? "")
      } catch {
        return error(400, "Send the request as JSON.")
      }
      if (action === "delete") {
        const result = await deleteGiftCard(store, card[1] ?? "")
        if (!result.ok) return error(result.status, result.error)
        return json({ ok: true })
      }
      const result = await revealGiftCard(store, card[1] ?? "")
      if (!result.ok) return error(result.status, result.error)
      return json(result.body)
    }
    if (req.method === "POST" && path === "/api/gifts") {
      const text = await req.text()
      if (text.length > 20_000) return error(400, "That request is too large.")
      let body: CreateInput
      try {
        body = JSON.parse(text) as CreateInput
      } catch {
        return error(400, "Send the gift as JSON.")
      }
      if (!body || typeof body !== "object") return error(400, "Send the gift as JSON.")
      const result = await createGift(store, body, options)
      if (!result.ok) return error(result.status, result.error)
      const giftId = result.body.gift.id
      const personaliser = createPersonaliser()
      const build = buildGift(store, personaliser, giftId, options).catch((err) => {
        console.error(err)
      })
      if (httpContext.waitUntil) httpContext.waitUntil(build)
      else void build
      return json(result.body, 201)
    }

    const claim = path.match(/^\/api\/gifts\/([^/]+)\/claim$/)
    if (req.method === "POST" && claim) {
      const gift = await claimGift(store, claim[1] ?? "", options)
      if (!gift) return error(404, "This gift link does not match a saved gift.")
      return json(gift)
    }

    const read = path.match(/^\/api\/gifts\/([^/]+)$/)
    if (req.method === "GET" && read) {
      const gift = await getGift(store, read[1] ?? "", options)
      if (!gift) return error(404, "This gift link does not match a saved gift.")
      return json(gift)
    }

    return null
  } catch (err) {
    console.error(err)
    return error(500, "The gift could not be saved.")
  }
}

async function unwrapPage(): Promise<Response> {
  const origins = [readEnv("PITCHMOON_VITE_ORIGIN"), "http://localhost:5173"].filter(
    (origin): origin is string => Boolean(origin),
  )
  for (const origin of origins) {
    try {
      const response = await fetch(`${origin}/unwrap.html`)
      if (response.ok) {
        return new Response(await response.text(), {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
        })
      }
    } catch {
      // Try the next origin, then the built page.
    }
  }
  const html = readUnwrapHtml()
  if (!html) return new Response("The gift page is not built yet.", { status: 500 })
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8" },
  })
}

function readUnwrapHtml(): string | null {
  const here = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    join(here, "unwrap.html"),
    join(here, "../../dist/unwrap.html"),
    join(process.cwd(), "dist/unwrap.html"),
  ]
  for (const path of candidates) {
    try {
      return readFileSync(path, "utf8")
    } catch {
      // Try the next location.
    }
  }
  return null
}
