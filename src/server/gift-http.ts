import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { netlifyGiftStore, netlifyTextCache } from "./blobs.ts"
import { readEnv, resolveSiteUrl } from "./env.ts"
import { claimGift, createGift, getGift, previewHtml, type CreateInput } from "./gifts.ts"
import { error, json } from "./http.ts"
import { createPersonaliser } from "./personalise.ts"
import { checkDomains } from "./rdap.ts"

export type GiftHttpContext = {
  deployContext?: string | null
  siteUrl?: string | null
  origin: string
}

const PREVIEW_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'",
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

    const store = netlifyGiftStore(httpContext.deployContext)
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
      const result = await createGift(store, createPersonaliser(), body, options)
      if (!result.ok) return error(result.status, result.error)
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
