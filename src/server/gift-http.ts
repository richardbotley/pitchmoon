import { createHash, timingSafeEqual } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { netlifyAssetStore, netlifyGiftStore, netlifyTextCache } from "./blobs.ts"
import { readEnv, resolveSiteUrl } from "./env.ts"
import { giftCardsEnabled } from "./gift-card.ts"
import { buildGift, claimGift, createGift, deleteGiftCard, getGift, previewHtml, revealGiftCard, type CreateInput } from "./gifts.ts"
import { error, json } from "./http.ts"
import { resolveGiftPhotos } from "./images.ts"
import { createPersonaliser } from "./personalise.ts"
import { cleanIdea, ideaRejected, questionsFor } from "./questions.ts"
import type { TextCache } from "./rdap.ts"
import { checkDomains } from "./rdap.ts"
import { createStubPersonaliser } from "./stub.ts"
import { chooseTemplate, isTemplateId } from "./templates.ts"
import type { TemplateId } from "../types.ts"

export type GiftHttpContext = {
  deployContext?: string | null
  siteUrl?: string | null
  origin: string
  waitUntil?: (promise: Promise<unknown>) => void
}

const photoSearchCache = new Map<string, string>()

const BUSY = "The moon is busy right now. Try again in a few minutes."
const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

const PREVIEW_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'",
}

export async function rateLimit(
  cache: TextCache,
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: true } | { ok: false }> {
  const raw = await cache.get(key)
  const now = Date.now()
  let count = 0
  let startedAt = now
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { count?: number; startedAt?: number }
      if (typeof parsed.count === "number" && typeof parsed.startedAt === "number" && now - parsed.startedAt < windowMs) {
        count = parsed.count
        startedAt = parsed.startedAt
      }
    } catch {
      count = 0
      startedAt = now
    }
  }
  if (count >= limit) return { ok: false }
  await cache.set(key, JSON.stringify({ count: count + 1, startedAt }), windowMs)
  return { ok: true }
}

function clientKey(req: Request): string {
  const nf = req.headers.get("x-nf-client-connection-ip")?.split(",")[0]?.trim()
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const raw = nf || fwd || "unknown"
  return createHash("sha256").update(raw).digest("hex").slice(0, 24)
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Positive integer from DAILY_CREATE_CAP. Missing or invalid values use 300. */
function dailyCreateCap(): number {
  const raw = readEnv("DAILY_CREATE_CAP")
  if (!raw || !/^\d+$/.test(raw)) return 300
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < 1) return 300
  return value
}

/** True only when JUDGE_CODE is set and the request header matches it. */
function judgeBypass(req: Request): boolean {
  const expected = readEnv("JUDGE_CODE")
  if (!expected) return false
  const supplied = req.headers.get("x-judge-code")?.trim() ?? ""
  if (!supplied) return false
  const left = Buffer.from(supplied)
  const right = Buffer.from(expected)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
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
    loadPhotos: (input: {
      id: string
      idea: string
      answers: string[]
      highlights: string[]
      templateId: TemplateId
      siteUrl: string
    }) =>
      resolveGiftPhotos(input, {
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
      const limits = netlifyTextCache("limits", httpContext.deployContext)
      const day = utcDay()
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
        const client = clientKey(req)
        const limited = await rateLimit(limits, `spirits:${client}:${day}:${Math.floor(Date.now() / HOUR_MS)}`, 20, HOUR_MS)
        if (!limited.ok) return error(429, BUSY)
        // Ignore client n; always add exactly 1.
        try {
          await req.text()
        } catch {
          // Body optional.
        }
        count += 1
        await cache.set("night", JSON.stringify({ day, count }), 48 * 60 * 60 * 1000)
      }
      return json({ count })
    }

    const store = netlifyGiftStore(httpContext.deployContext)
    if (req.method === "GET" && path === "/api/gifts/options") {
      return json({
        giftCards: giftCardsEnabled(),
        // Runner is for gift page copy only; questions use the static bank.
        agentRunners: readEnv("AGENT_RUNNERS_ENABLED") === "true",
        questionsFromRunner: false,
      })
    }
    if (req.method === "POST" && path === "/api/gifts/questions") {
      const limits = netlifyTextCache("limits", httpContext.deployContext)
      const client = clientKey(req)
      const limited = await rateLimit(limits, `questions:${client}:${utcDay()}:${Math.floor(Date.now() / HOUR_MS)}`, 30, HOUR_MS)
      if (!limited.ok) return error(429, BUSY)
      const text = await req.text()
      if (text.length > 8_000) return error(400, "That request is too large.")
      let body: { businessIdea?: unknown; template?: unknown }
      try {
        body = JSON.parse(text) as { businessIdea?: unknown; template?: unknown }
      } catch {
        return error(400, "Send the idea as JSON.")
      }
      const idea = cleanIdea(body.businessIdea)
      if ([...idea].length < 20) return error(400, "Describe the idea in at least a short sentence.")
      if (ideaRejected(idea)) return error(400, "That one will not fit on a festive gift. Try different words.")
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
      const limits = netlifyTextCache("limits", httpContext.deployContext)
      const client = clientKey(req)
      const day = utcDay()
      const judge = judgeBypass(req)
      const clientLimited = await rateLimit(
        limits,
        `gifts:${client}:${day}:${Math.floor(Date.now() / HOUR_MS)}`,
        judge ? 30 : 6,
        HOUR_MS,
      )
      if (!clientLimited.ok) return error(429, BUSY)

      const text = await req.text()
      if (text.length > 20_000) return error(400, "That request is too large.")
      let body: CreateInput
      try {
        body = JSON.parse(text) as CreateInput
      } catch {
        return error(400, "Send the gift as JSON.")
      }
      if (!body || typeof body !== "object") return error(400, "Send the gift as JSON.")

      // Soft global day counter: at DAILY_CREATE_CAP (default 300), still create but force stub (no Runner/Gateway).
      let forceGlobalStub = false
      const globalKey = `creates:${day}`
      const globalRaw = await limits.get(globalKey)
      let globalCount = 0
      if (globalRaw) {
        try {
          const parsed = JSON.parse(globalRaw) as { count?: number }
          if (typeof parsed.count === "number") globalCount = parsed.count
        } catch {
          globalCount = 0
        }
      }
      if (!judge) {
        if (globalCount >= dailyCreateCap()) forceGlobalStub = true
        else await limits.set(globalKey, JSON.stringify({ count: globalCount + 1 }), DAY_MS)
      }

      const result = await createGift(store, body, options)
      if (!result.ok) return error(result.status, result.error)
      const giftId = result.body.gift.id
      const saved = await store.get(giftId)
      if (saved && (forceGlobalStub || saved.forceStub)) {
        saved.forceStub = true
        await store.put(saved)
      }
      const useStub = Boolean(saved?.forceStub) || forceGlobalStub
      const runner = useStub ? createStubPersonaliser({ mode: "ok" }) : createPersonaliser()
      const build = buildGift(store, runner, giftId, options).catch((err) => {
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
  const origins: string[] = []
  const vite = readEnv("PITCHMOON_VITE_ORIGIN")
  if (vite) origins.push(vite)
  if (readEnv("PITCHMOON_LOCAL_BLOBS") === "1") origins.push("http://localhost:5173")
  for (const origin of origins) {
    try {
      const response = await fetch(`${origin}/unwrap.html`)
      if (response.ok) {
        return new Response(withRobotsMeta(await response.text()), {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
        })
      }
    } catch {
      // Try the next origin, then the built page.
    }
  }
  const html = readUnwrapHtml()
  if (!html) return new Response("The gift page is not built yet.", { status: 500 })
  return new Response(withRobotsMeta(html), {
    headers: { "content-type": "text/html; charset=utf-8" },
  })
}

function withRobotsMeta(html: string): string {
  if (/name=["']robots["']/i.test(html)) return html
  return html.replace(/<head([^>]*)>/i, '<head$1>\n    <meta name="robots" content="noindex" />')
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
