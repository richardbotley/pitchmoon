import type { CSSProperties } from "react"
import { resolveBalloonColour, type PackageChoice } from "./server/package.ts"

const PAPERS: Record<string, string> = {
  cream: "#f4e8d0",
  forest: "#1b3a2f",
  berry: "#8d3a45",
  gold: "#e4c36a",
}

export function ParcelScene({ choice, mode }: { choice: PackageChoice; mode: "still" | "float" }) {
  const seeded = choice.paper === "pattern" || choice.paper === "printed"
  const style: CSSProperties | undefined = seeded
    ? { backgroundColor: "#f4e8d0", backgroundImage: patternUri(choice.paperSeed, choice.paper === "printed") }
    : { backgroundColor: PAPERS[choice.paper] ?? "#f4e8d0" }
  return (
    <div className={mode === "float" ? "stage is-sending" : "stage"}>
      <div className="moon" aria-hidden="true" />
      <div className={`parcel shape-${choice.shape}`} style={style}>
        <span className={`ribbon-v tone-${choice.ribbon}`} />
        <span className={`ribbon-h tone-${choice.ribbon}`} />
        <span className={`bow tone-${choice.ribbon}`}>
          <i />
          <i />
        </span>
      </div>
      <div className={`float-balloon tone-${resolveBalloonColour(choice.balloon)}`} aria-hidden="true" />
    </div>
  )
}

function patternUri(seed: number, stripes: boolean): string {
  const size = 18 + (seed % 16)
  const mark = 4 + ((seed >>> 5) % 8)
  const motif = stripes
    ? `<path d='M0 ${mark} H${size}' stroke='%238d3a45' stroke-width='2'/>`
    : `<circle cx='${mark}' cy='${mark}' r='1.6' fill='%236b3a1f'/>`
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'><rect width='${size}' height='${size}' fill='%23f4e8d0'/>${motif}</svg>`
  return `url("data:image/svg+xml,${svg}")`
}
