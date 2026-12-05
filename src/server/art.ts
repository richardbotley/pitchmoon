const INK = "#1c241f"
const PINE = "#1b3a2f"
const CREAM = "#f6f1e7"
const BERRY = "#8d3a45"
const GOLD = "#c6a15b"
const NIGHT = "#14281f"

export function ideaArt(idea: string): string {
  const seed = hash(idea || "gift")
  const stars = Array.from({ length: 7 }, (_, index) => {
    const n = mix(seed, index + 3)
    const x = 24 + (n % 560)
    const y = 18 + (mix(seed, index + 11) % 120)
    const r = 1.2 + (mix(seed, index + 19) % 3) / 2
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${GOLD}" opacity="0.85"/>`
  }).join("")
  const moonX = 470 + (seed % 70)
  const balloonX = 90 + (mix(seed, 2) % 180)
  const hill = 210 + (mix(seed, 5) % 30)
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" role="img" aria-hidden="true">
  <rect width="640" height="360" fill="${NIGHT}"/>
  <circle cx="${moonX}" cy="78" r="42" fill="${CREAM}"/>
  <circle cx="${moonX + 16}" cy="70" r="34" fill="${NIGHT}"/>
  ${stars}
  <path d="M0 ${hill} C120 ${hill - 36} 220 ${hill + 20} 340 ${hill - 10} C460 ${hill - 40} 540 ${hill + 8} 640 ${hill - 18} V360 H0 Z" fill="${PINE}"/>
  <path d="M${balloonX} 168 C${balloonX - 28} 168 ${balloonX - 36} 132 ${balloonX} 118 C${balloonX + 36} 132 ${balloonX + 28} 168 ${balloonX} 168 Z" fill="${BERRY}"/>
  <path d="M${balloonX - 8} 168 L${balloonX} 180 L${balloonX + 8} 168 Z" fill="${GOLD}"/>
  <path d="M${balloonX} 180 C${balloonX + 10} 210 ${balloonX - 16} 230 ${balloonX + 4} ${hill - 8}" fill="none" stroke="${CREAM}" stroke-width="1.5"/>
  <rect x="36" y="300" width="120" height="8" fill="${INK}" opacity="0.25"/>
</svg>`
}

function hash(value: string): number {
  let h = 2166136261
  for (const char of value) {
    h ^= char.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mix(seed: number, salt: number): number {
  return Math.imul(seed ^ salt, 2246822519) >>> 0
}
