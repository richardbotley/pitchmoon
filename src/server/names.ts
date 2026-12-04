const STOP = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "for",
  "with",
  "from",
  "that",
  "this",
  "these",
  "those",
  "who",
  "what",
  "when",
  "where",
  "how",
  "your",
  "their",
  "our",
  "my",
  "his",
  "her",
  "its",
  "into",
  "onto",
  "about",
  "over",
  "under",
  "than",
  "then",
  "just",
  "very",
  "really",
  "small",
  "little",
  "new",
  "idea",
  "ideas",
  "business",
  "company",
  "startup",
  "people",
  "make",
  "makes",
  "making",
  "sell",
  "sells",
  "selling",
  "build",
  "builds",
  "building",
  "help",
  "helps",
  "helping",
  "create",
  "creates",
  "creating",
  "offer",
  "offers",
  "want",
  "wants",
  "like",
  "using",
  "use",
  "used",
  "based",
  "around",
  "through",
  "local",
  "online",
  "digital",
  "modern",
  "simple",
  "best",
  "great",
  "some",
  "any",
])

export function contentWords(idea: string): string[] {
  return idea
    .replace(/['’]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word.length > 2 && !STOP.has(word.toLowerCase()))
}

export function titleWord(word: string): string {
  if (!word) return word
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

export function clip(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max + 1)
  const lastSpace = cut.lastIndexOf(" ")
  const base = (lastSpace > Math.min(40, max - 8) ? cut.slice(0, lastSpace) : clean.slice(0, max)).trim()
  return base.replace(/[.,;:]+$/, "")
}

export function slug(value: string): string {
  const normal = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/g, "")
  return normal || "new-venture"
}

export function localNames(idea: string): string[] {
  const words = contentWords(idea).slice(0, 6).map(titleWord)
  if (words.length === 0) {
    return ["New Venture", "First Draft", "Open Page", "Small Start"]
  }
  const fourth = words.length > 3 ? `${words[0]} ${words[3]}` : `${words[0]} House`
  const proposed = [
    words.slice(0, 2).join(" "),
    words.length > 2 ? words.slice(1, 3).join(" ") : `${words[0]} Co`,
    words.length > 2 ? `${words[2]} ${words[0]}` : `${words[0]} Studio`,
    fourth,
  ]
  const seen = new Set<string>()
  const names: string[] = []
  for (const name of proposed) {
    const clean = name.replace(/\s+/g, " ").trim()
    const key = clean.toLowerCase()
    if (!clean || seen.has(key)) continue
    seen.add(key)
    names.push(clean)
  }
  let extra = 2
  while (names.length < 4) {
    const filler = `${words[0]} ${extra}`
    extra += 1
    if (!seen.has(filler.toLowerCase())) {
      seen.add(filler.toLowerCase())
      names.push(filler)
    }
  }
  return names.slice(0, 4)
}

export function domainsFor(names: string[]): string[] {
  const seen = new Set<string>()
  const domains: string[] = []
  for (const name of names) {
    let host = `${slug(name)}.com`
    let n = 2
    while (seen.has(host)) {
      host = `${slug(name)}-${n}.com`
      n += 1
    }
    seen.add(host)
    domains.push(host)
  }
  return domains
}
