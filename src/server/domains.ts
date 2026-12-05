import { contentWords, slug } from "./names.ts"

export const DOMAIN_TLDS = ["com", "co", "io", "app", "shop", "studio"] as const

export type DomainStatus = "available" | "taken" | "unknown"

export type DomainCheck = {
  host: string
  status: DomainStatus
  searchUrl: string
}

export function domainCandidates(idea: string, businessName?: string | null): string[] {
  const words = contentWords(idea)
    .map((word) => word.toLowerCase())
    .filter((word) => /^[a-z0-9]+$/.test(word))
    .slice(0, 4)
  const primary = words[0] || "venture"
  const second = words[1] || "house"
  const third = words[2] || second
  const compact = slug(businessName || primary).replace(/-/g, "") || primary
  const pair = slug(`${primary}-${second}`)
  const proposed = [
    `${pair}.com`,
    `${primary}.shop`,
    `${primary}${second}.co`,
    `get${primary}.io`,
    `${compact}.app`,
    `${third}.studio`,
  ]
  const hosts: string[] = []
  const seen = new Set<string>()
  for (const host of proposed) {
    const clean = host.toLowerCase()
    if (!/^[a-z0-9](?:[a-z0-9-]{0,40}[a-z0-9])?\.[a-z]{2,12}$/.test(clean)) continue
    if (seen.has(clean)) continue
    seen.add(clean)
    hosts.push(clean)
  }
  return hosts
}

export function registrarSearchUrl(host: string): string {
  return `https://www.namecheap.com/domains/registration/results/?domain=${encodeURIComponent(host)}`
}

export function uncheckedDomain(host: string): DomainCheck {
  return { host, status: "unknown", searchUrl: registrarSearchUrl(host) }
}
