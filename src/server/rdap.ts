import type { DomainCheck, DomainStatus } from "./domains.ts"

const BOOTSTRAP_URL = "https://data.iana.org/rdap/dns.json"
const DNS_URL = "https://cloudflare-dns.com/dns-query"
const IO_RDAP = "https://rdap.identitydigital.services/"
const LOOKUP_MS = 4000
const BUDGET_MS = 12_000
const TARGET_FREE = 4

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
  options: { fetch: typeof fetch; cache: TextCache; now?: () => number; budgetMs?: number },
): Promise<DomainCheck[]> {
  const bases = await loadBases(options)
  const budget = options.budgetMs ?? BUDGET_MS
  const started = options.now?.() ?? Date.now()
  const found: DomainCheck[] = []
  const byTld = new Map<string, string[]>()
  for (const host of hosts) {
    const tld = host.split(".").pop() ?? ""
    const list = byTld.get(tld) ?? []
    list.push(host)
    byTld.set(tld, list)
  }
  const order = ["com", "io", "app", "studio", "shop"]
  for (const tld of order) {
    for (const host of byTld.get(tld) ?? []) {
      if (found.filter((item) => item.status === "available").length >= TARGET_FREE) return found
      if ((options.now?.() ?? Date.now()) - started > budget) return found
      found.push(await checkOne(host, bases, options))
      await sleep(250)
    }
  }
  return found
}

async function checkOne(
  host: string,
  bases: Map<string, string | null>,
  options: { fetch: typeof fetch; cache: TextCache },
): Promise<DomainCheck> {
  const cached = await options.cache.get(`domain:${host}`).catch(() => null)
  if (cached === "available" || cached === "taken" || cached === "unknown") {
    return { host, status: cached, searchUrl: "" }
  }
  const dns = await queryDns(options.fetch, host)
  if (dns === "taken") {
    await remember(options.cache, host, "taken", 24 * 60 * 60 * 1000)
    return { host, status: "taken", searchUrl: "" }
  }
  const tld = host.split(".").pop() ?? ""
  const base = bases.get(tld)
  const rdap = base ? await queryRdap(options.fetch, `${base}domain/${host}`) : "unknown"
  const status = combine(dns, rdap, tld)
  const ttl = status === "taken" ? 24 * 60 * 60 * 1000 : status === "available" ? 60 * 60 * 1000 : 60 * 1000
  await remember(options.cache, host, status, ttl)
  return { host, status, searchUrl: "" }
}

function combine(dns: DomainStatus, rdap: DomainStatus, tld: string): DomainStatus {
  if (dns === "taken" || rdap === "taken") return "taken"
  if (tld === "io") return rdap === "available" ? "available" : "unknown"
  if (rdap === "available") return "available"
  if (dns === "available" && rdap === "unknown") return "available"
  return "unknown"
}

async function loadBases(options: { fetch: typeof fetch; cache: TextCache }): Promise<Map<string, string | null>> {
  const map = new Map<string, string | null>([["io", IO_RDAP]])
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
  for (const tld of ["com", "io", "app", "shop", "studio"]) {
    map.set(tld, tld === "io" ? IO_RDAP : rdapBaseForTld(bootstrap, tld))
  }
  return map
}

async function queryDns(fetchImpl: typeof fetch, host: string): Promise<DomainStatus> {
  const url = `${DNS_URL}?name=${encodeURIComponent(host)}&type=NS`
  const outcome = await withRetry(async () => {
    const response = await fetchImpl(url, { headers: { accept: "application/dns-json" } })
    if (response.status === 429 || response.status >= 500) return "retry" as const
    const body = await response.text()
    try {
      const parsed = JSON.parse(body) as { Status?: number; Answer?: unknown[] }
      if (typeof parsed.Status !== "number") return "unknown" as const
      if (parsed.Status === 3) return "available" as const
      if (parsed.Status === 0 && Array.isArray(parsed.Answer) && parsed.Answer.length > 0) return "taken" as const
      return "unknown" as const
    } catch {
      return "unknown" as const
    }
  })
  return outcome === "retry" || outcome === "fail" ? "unknown" : outcome
}

async function queryRdap(fetchImpl: typeof fetch, url: string): Promise<DomainStatus> {
  const outcome = await withRetry(async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), LOOKUP_MS)
    try {
      const response = await fetchImpl(url, {
        signal: controller.signal,
        headers: { accept: "application/rdap+json, application/json" },
      })
      if (response.status === 429 || response.status >= 500) return "retry" as const
      const body = await response.text()
      return classifyRdapResponse(response.status, response.headers.get("content-type") ?? "", body)
    } catch {
      return "retry" as const
    } finally {
      clearTimeout(timer)
    }
  })
  return outcome === "retry" || outcome === "fail" ? "unknown" : outcome
}

async function withRetry<T extends DomainStatus>(task: () => Promise<T | "retry">): Promise<T | "retry" | "fail"> {
  const waits = [0, 400, 1000]
  for (const wait of waits) {
    if (wait) await sleep(wait)
    const result = await task()
    if (result !== "retry") return result
  }
  return "fail"
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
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
