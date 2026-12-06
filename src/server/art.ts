export type ArtDirection = "market" | "night" | "lantern" | "journal"

export function hashText(value: string): number {
  let h = 2166136261
  for (const char of String(value || "gift")) {
    h ^= char.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mix(seed: number, salt: number): number {
  return Math.imul((seed ^ salt) >>> 0, 2246822519) >>> 0
}

export function artDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function directionFor(templateId: string, idea = ""): ArtDirection {
  const text = idea.toLowerCase()
  if (/\b(photo|photographer|design|designer|architect|architecture|studio)\b/.test(text)) return "night"
  if (/\b(service|services|consultant|coaching|agency|clinic|practice)\b/.test(text)) return "lantern"
  if (/\b(journal|essay|writing|blog|newsletter)\b/.test(text)) return "journal"
  if (/\b(bakery|cafe|florist|market|shop|loaf|bread)\b/.test(text)) return "market"
  if (templateId === "portfolio") return "night"
  if (templateId === "business") return "lantern"
  if (templateId === "blog") return "journal"
  return "market"
}

export function starterArt(direction: ArtDirection, seed: number): string {
  const n = seed >>> 0
  if (direction === "night") return night(n)
  if (direction === "lantern") return lantern(n)
  if (direction === "journal") return journal(n)
  return market(n)
}

export function ideaArt(idea: string): string {
  return starterArt("night", hashText(idea))
}

function market(seed: number): string {
  const loafX = 180 + (seed % 220)
  const loafY = 250 + (mix(seed, 3) % 40)
  const windowX = 430 + (mix(seed, 7) % 80)
  const grains = Array.from({ length: 18 }, (_, index) => {
    const x = 40 + (mix(seed, index + 1) % 720)
    const y = 30 + (mix(seed, index + 20) % 400)
    return `<circle cx="${x}" cy="${y}" r="0.8" fill="#6B3A1F" opacity="0.25"/>`
  }).join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 460" role="img" aria-hidden="true">
  <style>
    @media (prefers-reduced-motion: no-preference) {
      .steam { animation: rise 8s ease-in-out infinite alternate; }
      @keyframes rise { from { transform: translateY(6px); opacity: 0.25; } to { transform: translateY(-14px); opacity: 0.7; } }
    }
  </style>
  <rect width="800" height="460" fill="#F4E8D0"/>
  ${grains}
  <rect x="${windowX}" y="70" width="220" height="250" fill="#FBF6EC" stroke="#6B3A1F" stroke-width="8"/>
  <path d="M${windowX} 195 H${windowX + 220} M${windowX + 110} 70 V320" stroke="#6B3A1F" stroke-width="4"/>
  <ellipse cx="${loafX}" cy="${loafY}" rx="120" ry="58" fill="#6B3A1F"/>
  <path d="M${loafX - 70} ${loafY} Q${loafX} ${loafY - 70} ${loafX + 70} ${loafY}" fill="none" stroke="#E4C36A" stroke-width="6"/>
  <path d="M${loafX - 150} 360 H${loafX + 40} L${loafX + 20} 400 H${loafX - 130} Z" fill="#3F4F32"/>
  <path class="steam" d="M${loafX - 18} ${loafY - 62} q 8 -16 0 -28" fill="none" stroke="#FBF6EC" stroke-width="3" stroke-linecap="round"/>
  <path class="steam" d="M${loafX + 22} ${loafY - 58} q 9 -14 1 -26" fill="none" stroke="#FBF6EC" stroke-width="2" stroke-linecap="round"/>
</svg>`
}

function night(seed: number): string {
  const stars = Array.from({ length: 8 }, (_, index) => {
    const x = 24 + (mix(seed, index + 3) % 740)
    const y = 16 + (mix(seed, index + 11) % 140)
    const r = 1.2 + (mix(seed, index + 19) % 3) / 2
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#C6A15B"/>`
  }).join("")
  const moonX = 560 + (seed % 80)
  const balloonX = 140 + (mix(seed, 2) % 220)
  const hill = 250 + (mix(seed, 5) % 30)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 460" role="img" aria-hidden="true">
  <style>
    @media (prefers-reduced-motion: no-preference) {
      .sky { animation: drift 22s ease-in-out infinite alternate; }
      @keyframes drift { from { transform: translateY(0); } to { transform: translateY(-8px); } }
    }
  </style>
  <rect width="800" height="460" fill="#10241C"/>
  <circle cx="${moonX}" cy="90" r="48" fill="#F3EEE4"/>
  <circle cx="${moonX + 18}" cy="80" r="40" fill="#10241C"/>
  <g class="sky">${stars}</g>
  <path d="M0 ${hill} C160 ${hill - 40} 280 ${hill + 24} 420 ${hill - 8} C560 ${hill - 46} 680 ${hill + 10} 800 ${hill - 16} V460 H0 Z" fill="#1B3A2F"/>
  <path d="M${balloonX} 210 C${balloonX - 34} 210 ${balloonX - 44} 164 ${balloonX} 146 C${balloonX + 44} 164 ${balloonX + 34} 210 ${balloonX} 210 Z" fill="#8D3A45"/>
  <path d="M${balloonX - 8} 210 L${balloonX} 224 L${balloonX + 8} 210 Z" fill="#C6A15B"/>
  <path d="M${balloonX} 224 C${balloonX + 12} 260 ${balloonX - 18} 286 ${balloonX + 6} ${hill - 6}" fill="none" stroke="#F3EEE4" stroke-width="1.6"/>
</svg>`
}

function lantern(seed: number): string {
  const x = 360 + (seed % 80)
  const glow = 70 + (mix(seed, 4) % 18)
  const hill = 360 + (mix(seed, 6) % 16)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 460" role="img" aria-hidden="true">
  <style>
    @media (prefers-reduced-motion: no-preference) {
      .glow { animation: pulse 5s ease-in-out infinite alternate; }
      @keyframes pulse { from { opacity: 0.14; } to { opacity: 0.34; } }
    }
  </style>
  <rect width="800" height="460" fill="#14281F"/>
  <circle class="glow" cx="${x}" cy="210" r="${glow + 46}" fill="#C6A15B" opacity="0.22"/>
  <circle cx="${x}" cy="92" r="7" fill="none" stroke="#E4C36A" stroke-width="2"/>
  <path d="M${x} 99 V124" stroke="#E4C36A" stroke-width="2"/>
  <rect x="${x - 34}" y="124" width="68" height="14" rx="3" fill="#C6A15B"/>
  <rect x="${x - 46}" y="142" width="92" height="128" rx="12" fill="#8D3A45" stroke="#E4C36A" stroke-width="3"/>
  <rect x="${x - 28}" y="160" width="14" height="86" rx="3" fill="#F3EEE4"/>
  <rect x="${x - 6}" y="160" width="12" height="86" rx="3" fill="#E4C36A"/>
  <rect x="${x + 14}" y="160" width="14" height="86" rx="3" fill="#F3EEE4"/>
  <rect x="${x - 40}" y="268" width="80" height="12" rx="3" fill="#C6A15B"/>
  <path d="M0 ${hill} C180 ${hill - 28} 360 ${hill + 16} 520 ${hill - 8} C660 ${hill - 24} 740 ${hill + 8} 800 ${hill - 4} V460 H0 Z" fill="#10241C"/>
</svg>`
}

function journal(seed: number): string {
  const moon = 620 + (seed % 40)
  const marks = Array.from({ length: 5 }, (_, index) => {
    const x = 80 + (mix(seed, index + 2) % 280)
    const y = 80 + (mix(seed, index + 9) % 80)
    return `<circle cx="${x}" cy="${y}" r="2" fill="#A3482D" opacity="0.55"/>`
  }).join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 220" role="img" aria-hidden="true">
  <rect width="800" height="220" fill="#FFFDF8"/>
  <path d="M48 168 H752" stroke="#A3482D" stroke-width="1"/>
  ${marks}
  <circle cx="${moon}" cy="70" r="26" fill="none" stroke="#1C1915" stroke-width="2"/>
  <circle cx="${moon + 10}" cy="64" r="22" fill="#FFFDF8"/>
</svg>`
}
