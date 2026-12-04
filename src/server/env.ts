declare const Netlify: { env: { get(name: string): string | undefined } }

export function readEnv(name: string): string | undefined {
  try {
    const value = Netlify.env.get(name)
    if (typeof value === "string" && value.trim()) return value.trim()
  } catch {
    // Unit tests and plain Node have no Netlify global.
  }
  const fromProcess = process.env[name]
  if (typeof fromProcess === "string" && fromProcess.trim()) return fromProcess.trim()
  return undefined
}

export function readNumber(name: string, fallback: number): number {
  const raw = readEnv(name)
  if (!raw) return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) return fallback
  return value
}

export function resolveSiteUrl(fallbackOrigin: string, contextUrl?: string | null): string {
  const configured = readEnv("SITE_URL")
  if (configured) return trimOrigin(configured)
  if (contextUrl && contextUrl.trim()) return trimOrigin(contextUrl)
  return trimOrigin(fallbackOrigin)
}

function trimOrigin(value: string): string {
  return value.replace(/\/+$/, "")
}
