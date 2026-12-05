import type { DomainCheck, DomainStatus } from "./domains.ts"
import { registrarSearchUrl } from "./domains.ts"

const BOOTSTRAP_URL = "https://data.iana.org/rdap/dns.json"
const LOOKUP_MS = 4000

type Bootstrap = {
  services?: Array<[string[], string[]]>
}

export type TextCache = {
  get(key: string): Promise<string | null>
  set(key: string, value: string, ttlMs: number): Promise<void>
}

export function rdapBaseForTld(bootstrap: Bootstrap, tld: string): string | null {
  const name = tld.toLowerCase()
  for (const service of bootstrap.services ?? []) {
    const [tlds, urls] = service
    if (!tlds?.some((item) => item.toLowerCase() === name)) continue
    const base = urls?.find((url) => url.startsWith("https://"))
    if (!base) return null
    return base.endsWith("/") ? base : `${base}/`
  }
  return null
}

export function classifyRdapResponse(status: number, contentType: string, body: string): DomainStatus {
  if (status === 404) {
    const type = contentType.toLowerCase()
    if (type.includes("json") || type.includes("rdap") || body.includes('"errorCode"')) return "available"
    if (!body.trim()) return "available"
    return "unknown"
  }
  if (status !== 200) return "unknown"
  try {
    const parsed = JSON.parse(body) as { objectClassName?: string; ldhName?: string }
    if (parsed.objectClassName === "domain" || typeof parsed.ldhName === "string") return "taken"
  } catch {
    return "unknown"
  }
  return "unknown"
}

export async function checkDomains(
  hosts: string[],
  options: { fetch: typeof fetch; cache: TextCache; now?: () => number },
): Promise<DomainCheck[]> {
  const bases = await loadBases(options)
  return Promise.all(hosts.map((host) => checkOne(host, bases, options)))
}

async function checkOne(
  host: string,
  bases: Map<string, string | null>,
  options: { fetch: typeof fetch; cache: TextCache },
): Promise<DomainCheck> {
  const searchUrl = registrarSearchUrl(host)
  const cached = await options.cache.get(`domain:${host}`).catch(() => null)
  if (cached === "available" || cached === "taken" || cached === "unknown") {
    return { host, status: cached, searchUrl }
  }
  const tld = host.split(".").pop() ?? ""
  const base = bases.get(tld)
  if (!base) {
    await remember(options.cache, host, "unknown", 10 * 60 * 1000)
    return { host, status: "unknown", searchUrl }
  }
  const status = await queryRdap(options.fetch, `${base}domain/${host}`)
  const ttl = status === "taken" ? 24 * 60 * 60 * 1000 : status === "available" ? 6 * 60 * 60 * 1000 : 10 * 60 * 1000
  await remember(options.cache, host, status, ttl)
  return { host, status, searchUrl }
}

async function loadBases(options: { fetch: typeof fetch; cache: TextCache }): Promise<Map<string, string | null>> {
  const map = new Map<string, string | null>()
  let raw = await options.cache.get("bootstrap").catch(() => null)
  if (!raw) {
    try {
      const response = await options.fetch(BOOTSTRAP_URL, { headers: { accept: "application/json" } })
      if (!response.ok) return map
      raw = await response.text()
      await options.cache.set("bootstrap", raw, 24 * 60 * 60 * 1000).catch(() => undefined)
    } catch {
      return map
    }
  }
  let bootstrap: Bootstrap
  try {
    bootstrap = JSON.parse(raw) as Bootstrap
  } catch {
    return map
  }
  for (const tld of ["com", "co", "io", "app", "shop", "studio"]) {
    map.set(tld, rdapBaseForTld(bootstrap, tld))
  }
  return map
}

async function queryRdap(fetchImpl: typeof fetch, url: string): Promise<DomainStatus> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LOOKUP_MS)
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: { accept: "application/rdap+json, application/json" },
    })
    const body = await response.text()
    return classifyRdapResponse(response.status, response.headers.get("content-type") ?? "", body)
  } catch {
    return "unknown"
  } finally {
    clearTimeout(timer)
  }
}

async function remember(cache: TextCache, host: string, status: DomainStatus, ttlMs: number): Promise<void> {
  await cache.set(`domain:${host}`, status, ttlMs).catch(() => undefined)
}

export function memoryCache(): TextCache {
  const values = new Map<string, { value: string; expiresAt: number }>()
  return {
    async get(key) {
      const entry = values.get(key)
      if (!entry || entry.expiresAt <= Date.now()) return null
      return entry.value
    },
    async set(key, value, ttlMs) {
      values.set(key, { value, expiresAt: Date.now() + ttlMs })
    },
  }
}
