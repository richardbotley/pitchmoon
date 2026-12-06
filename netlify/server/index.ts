import type { Config, Context } from "@netlify/server"
import { handleGiftRequest } from "../../src/server/gift-http.ts"

export default async function handler(req: Request, context: Context): Promise<Response> {
  const url = new URL(req.url)
  const handled = await handleGiftRequest(req, {
    deployContext: context.deploy?.context,
    siteUrl: context.site?.url,
    origin: url.origin,
    waitUntil: context.waitUntil?.bind(context),
  })
  if (handled) return handled
  // Locally the server receives every path. Production only sends the paths in config.
  const proxied = await proxyDevAsset(req)
  if (proxied) return proxied
  return new Response("Not found", { status: 404 })
}

async function proxyDevAsset(req: Request): Promise<Response | null> {
  const origin = process.env.PITCHMOON_VITE_ORIGIN || (process.env.PITCHMOON_LOCAL_BLOBS === "1" ? "http://localhost:5173" : "")
  if (!origin) return null
  const url = new URL(req.url)
  try {
    const headers = new Headers()
    const accept = req.headers.get("accept")
    if (accept) headers.set("accept", accept)
    const response = await fetch(`${origin}${url.pathname}${url.search}`, { method: "GET", headers })
    return new Response(response.body, { status: response.status, headers: response.headers })
  } catch {
    return null
  }
}

export const config: Config = {
  path: ["/api/gifts", "/api/gifts/*", "/api/spirits", "/preview/*", "/g/*"],
  includedFiles: ["../../dist/unwrap.html"],
}
