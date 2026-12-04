import type { Config, Context } from "@netlify/functions"
import { netlifyGiftStore } from "../../src/server/blobs.ts"
import { readEnv, resolveSiteUrl } from "../../src/server/env.ts"
import { claimGift, createGift, getGift, type CreateInput } from "../../src/server/gifts.ts"
import { error, json } from "../../src/server/http.ts"
import { createPersonaliser } from "../../src/server/personalise.ts"

export default async function handler(req: Request, context: Context) {
  const url = new URL(req.url)
  const id = context.params?.id
  const siteUrl = resolveSiteUrl(url.origin, context.site?.url)
  const options = {
    siteUrl,
    deployRepositoryUrl: readEnv("DEPLOY_REPOSITORY_URL") ?? null,
  }
  const claim = url.pathname.endsWith("/claim")

  try {
    const store = netlifyGiftStore(context.deploy?.context)
    if (req.method === "POST" && !id) {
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

    if (req.method === "GET" && id && !claim) {
      const gift = await getGift(store, id, options)
      if (!gift) return error(404, "This gift link does not match a saved gift.")
      return json(gift)
    }

    if (req.method === "POST" && id && claim) {
      const gift = await claimGift(store, id, options)
      if (!gift) return error(404, "This gift link does not match a saved gift.")
      return json(gift)
    }

    return error(405, "That request is not supported.")
  } catch (err) {
    console.error(err)
    return error(500, "The gift could not be saved.")
  }
}

export const config: Config = {
  path: ["/api/gifts", "/api/gifts/:id", "/api/gifts/:id/claim"],
}
