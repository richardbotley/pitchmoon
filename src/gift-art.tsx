import { useId } from "react"
import type { PackageChoice } from "./server/package.ts"

const INK = "#1c241f"
const IVORY = "#f4e8d0"
const FOREST = "#1b3a2f"
const BERRY = "#8d3a45"
const GOLD = "#c6a15b"

const PAPER: Record<string, string> = {
  pattern: IVORY,
  printed: IVORY,
  cream: IVORY,
  forest: FOREST,
  berry: BERRY,
  gold: "#e4c36a",
}

const TONE: Record<string, string> = {
  berry: BERRY,
  gold: GOLD,
  cream: "#f3eee4",
  forest: FOREST,
  copper: "#a3482d",
  ink: INK,
}

type ArtProps = {
  choice: PackageChoice
  tag?: string
}

export function GiftThumb({ choice }: ArtProps) {
  const id = useId().replace(/:/g, "")
  return (
    <svg className="gift-thumb" viewBox="0 0 120 156" aria-hidden="true">
      <ArtDefs id={id} />
      <ArtShapes id={id} choice={choice} tag="" />
    </svg>
  )
}

export function GiftArt({ choice, tag = "" }: ArtProps) {
  const id = useId().replace(/:/g, "")
  return (
    <svg className="gift-art" viewBox="0 0 120 156" role="img" aria-label="Wrapped parcel">
      <ArtDefs id={id} />
      <ArtShapes id={id} choice={choice} tag={tag} />
    </svg>
  )
}

/** Nested into the landing scene SVG so the flight animation can move it. */
export function GiftArtInline({ choice, tag = "", x, y }: ArtProps & { x: number; y: number }) {
  const id = useId().replace(/:/g, "")
  return (
    <svg x={x} y={y} width="188" height="244" viewBox="0 0 120 156" overflow="visible">
      <ArtDefs id={id} />
      <ArtShapes id={id} choice={choice} tag={tag} />
    </svg>
  )
}

function ArtDefs({ id }: { id: string }) {
  return (
    <defs>
      <filter id={`${id}-shade`} x="-30%" y="-30%" width="160%" height="170%">
        <feDropShadow dx="0" dy="2" stdDeviation="1.5" floodColor="#10241c" floodOpacity="0.22" />
      </filter>
      <pattern id={`${id}-dots`} width="10" height="10" patternUnits="userSpaceOnUse">
        <rect width="10" height="10" fill={IVORY} />
        <circle cx="3" cy="3" r="1.15" fill="#6b3a1f" />
      </pattern>
      <pattern id={`${id}-forest`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
        <rect width="8" height="8" fill={FOREST} />
        <path d="M0 4 H8" stroke={GOLD} strokeWidth="0.7" opacity="0.55" />
      </pattern>
      <pattern id={`${id}-berry`} width="9" height="9" patternUnits="userSpaceOnUse">
        <rect width="9" height="9" fill={BERRY} />
        <circle cx="2" cy="2" r="0.9" fill={IVORY} opacity="0.7" />
      </pattern>
    </defs>
  )
}

function ArtShapes({ id, choice, tag }: { id: string; choice: PackageChoice; tag: string }) {
  const paper = PAPER[choice.paper] ?? IVORY
  const ribbon = TONE[choice.ribbon] ?? BERRY
  const balloon = TONE[choice.balloon] ?? GOLD
  const wrap =
    choice.paper === "forest" ? `url(#${id}-forest)` : choice.paper === "berry" ? `url(#${id}-berry)` : `url(#${id}-dots)`
  const label = tag.trim().slice(0, 10)
  return (
    <g className="gift-parts">
      <g filter={`url(#${id}-shade)`}>
        <ellipse cx="58" cy="36" rx="24" ry="30" fill={balloon} stroke={INK} strokeWidth="1.5" />
        <path d="M46 30 C50 18 66 16 72 30" fill="none" stroke={IVORY} strokeWidth="2" strokeLinecap="round" opacity="0.9" />
        <path d="M50 64 L58 72 L66 64 Z" fill={balloon} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      </g>
      <path d="M58 72 C64 96 46 108 52 124" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
      <g filter={`url(#${id}-shade)`}>
        <rect x="22" y="108" width="76" height="40" rx="3" fill={paper} stroke={INK} strokeWidth="1.5" />
        <rect x="22" y="108" width="76" height="40" rx="3" fill={wrap} />
        <rect x="22" y="108" width="76" height="40" rx="3" fill="none" stroke={INK} strokeWidth="1.5" />
        <rect x="54" y="108" width="12" height="40" fill={ribbon} />
        <rect x="22" y="124" width="76" height="10" fill={ribbon} />
        <ellipse cx="46" cy="106" rx="12" ry="7" fill={ribbon} stroke={INK} strokeWidth="1.5" />
        <ellipse cx="70" cy="106" rx="12" ry="7" fill={ribbon} stroke={INK} strokeWidth="1.5" />
        <circle cx="58" cy="108" r="4" fill={ribbon} stroke={INK} strokeWidth="1.5" />
        <g transform="translate(86 118) rotate(8)">
          <rect x="0" y="0" width="28" height="34" rx="2" fill={IVORY} stroke={INK} strokeWidth="1.5" />
          <circle cx="14" cy="6" r="2" fill="none" stroke={INK} strokeWidth="1.2" />
          {label ? (
            <text x="14" y="22" textAnchor="middle" fill={INK} fontSize="6.5" fontFamily="Georgia, serif">
              {label}
            </text>
          ) : (
            <path d="M6 18 H22 M6 23 H18" stroke={INK} strokeWidth="1" strokeLinecap="round" />
          )}
        </g>
      </g>
    </g>
  )
}
