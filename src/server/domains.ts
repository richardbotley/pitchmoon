import { contentWords, slug } from "./names.ts"

export const DOMAIN_TLDS = ["com", "io", "app", "studio", "shop"] as const

const WEAK = new Set([
  "blue",
  "red",
  "green",
  "yellow",
  "white",
  "black",
  "pink",
  "gold",
  "brown",
  "grey",
  "gray",
  "purple",
  "orange",
  "only",
  "small",
  "local",
  "little",
  "nice",
  "good",
  "everyday",
])

export type DomainStatus = "available" | "taken" | "unknown"

export type DomainCheck = {
  host: string
  status: DomainStatus
  searchUrl: string
}

export function domainCandidates(idea: string, businessName?: string | null): string[] {
  const words = contentWords(`${businessName ?? ""} ${idea}`)
    .map((word) => word.toLowerCase())
    .filter((word) => word.length > 2 && !WEAK.has(word))
  const unique: string[] = []
  for (const word of words) {
    if (!unique.includes(word)) unique.push(word)
  }
  const named = slug(businessName || "").replace(/-/g, "")
  const primary = named.length >= 5 && named.length <= 14 ? named : unique[0] || "venture"
  const second = unique.find((word) => word !== primary && !primary.includes(word)) || ""
  const stems: string[] = []
  const addStem = (value: string) => {
    const clean = value.toLowerCase().replace(/[^a-z0-9]/g, "")
    if (clean.length < 5 || clean.length > 14) return
    if (!stems.includes(clean)) stems.push(clean)
  }
  addStem(primary)
  if (second) {
    addStem(`${primary}${second}`)
    addStem(`${second}${primary}`)
    addStem(`get${primary}`)
    addStem(`try${primary}`)
    addStem(`${primary}house`)
    addStem(`${primary}club`)
    addStem(`${primary}works`)
  }
  const hosts: string[] = []
  const seen = new Set<string>()
  for (const stem of stems) {
    for (const tld of DOMAIN_TLDS) {
      if (repeatsTld(stem, tld, unique)) continue
      const host = `${stem}.${tld}`
      if (seen.has(host)) continue
      if (!/^[a-z0-9](?:[a-z0-9-]{0,40}[a-z0-9])?\.[a-z]{2,12}$/.test(host)) continue
      seen.add(host)
      hosts.push(host)
      if (hosts.length >= 30) return hosts
    }
  }
  return hosts
}

function repeatsTld(stem: string, tld: string, words: string[]): boolean {
  if (stem === tld || stem.endsWith(tld)) return true
  return words.includes(tld) && words.includes(stem)
}

export function uncheckedDomain(host: string): DomainCheck {
  return { host, status: "unknown", searchUrl: "" }
}
