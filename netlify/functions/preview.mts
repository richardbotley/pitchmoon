import type { Config, Context } from "@netlify/functions"
import { netlifyGiftStore } from "../../src/server/blobs.ts"
import { previewHtml } from "../../src/server/gifts.ts"

export default async function handler(_req: Request, context: Context) {
  const id = context.params?.id
  if (!id) return new Response("This gift link does not match a saved gift.", { status: 404 })

  try {
    const html = await previewHtml(netlifyGiftStore(context.deploy?.context), id)
    if (!html) {
      return new Response("This gift link does not match a saved gift.", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      })
    }
    return new Response(html, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "content-security-policy":
          "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'",
      },
    })
  } catch (err) {
    console.error(err)
    return new Response("The preview could not be opened.", {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    })
  }
}

export const config: Config = {
  path: "/preview/:id",
}
