import { useId } from "react"
import { useT } from "./i18n.tsx"
import { resolveBalloonColour, type PackageChoice, type PaperId, type ColourId } from "./server/package.ts"

const INK = "#1c241f"
const IVORY_PAPER = "#f4e8d0"
const FOREST = "#1b3a2f"
const BERRY = "#8d3a45"
const GOLD = "#c6a15b"
const CREAM = "#f3eee4"
const COPPER = "#a3482d"
const IVORY = "#f6f1e7"
const NAVY = "#1a2744"

const PAPER: Record<string, string> = {
  pattern: IVORY_PAPER,
  printed: IVORY_PAPER,
  cream: IVORY_PAPER,
  forest: FOREST,
  berry: BERRY,
  gold: "#e4c36a",
}

const TONE: Record<string, string> = {
  berry: BERRY,
  gold: GOLD,
  cream: CREAM,
  forest: FOREST,
  copper: COPPER,
  ivory: IVORY,
  // Legacy balloon aliases → current fills / outline.
  ink: BERRY,
  plum: GOLD,
  slate: IVORY,
  retro: NAVY,
}

type ArtProps = {
  choice: PackageChoice
  tag?: string
  from?: string
}

export function PaperSwatch({ paper }: { paper: PaperId | string }) {
  const id = useId().replace(/:/g, "")
  const fill = PAPER[paper] ?? IVORY_PAPER
  const wrap =
    paper === "forest" ? `url(#${id}-forest)` : paper === "berry" ? `url(#${id}-berry)` : `url(#${id}-dots)`
  return (
    <svg className="part-swatch" viewBox="0 0 56 40" aria-hidden="true">
      <ArtDefs id={id} />
      <rect x="4" y="6" width="48" height="28" rx="3" fill={fill} stroke={INK} strokeWidth="1.5" />
      <rect x="4" y="6" width="48" height="28" rx="3" fill={wrap} />
      <rect x="4" y="6" width="48" height="28" rx="3" fill="none" stroke={INK} strokeWidth="1.5" />
    </svg>
  )
}

export function RibbonSwatch({ ribbon }: { ribbon: ColourId | string }) {
  const tone = TONE[ribbon] ?? GOLD
  return (
    <svg className="part-swatch" viewBox="0 0 56 40" aria-hidden="true">
      <rect x="6" y="16" width="44" height="10" rx="2" fill={tone} stroke={INK} strokeWidth="1.5" />
      <ellipse cx="20" cy="14" rx="8" ry="5" fill={tone} stroke={INK} strokeWidth="1.5" />
      <ellipse cx="36" cy="14" rx="8" ry="5" fill={tone} stroke={INK} strokeWidth="1.5" />
      <circle cx="28" cy="16" r="3" fill={tone} stroke={INK} strokeWidth="1.5" />
    </svg>
  )
}

export function BalloonSwatch({ balloon }: { balloon: ColourId | string }) {
  const kind = resolveBalloonColour(balloon)
  if (kind === "retro") {
    return (
      <svg className="part-swatch" viewBox="0 0 56 40" aria-hidden="true">
        <g transform="translate(28 18) scale(0.42) translate(-58 -40)">
          <RetroBalloonPaths />
        </g>
      </svg>
    )
  }
  const tone = TONE[kind] ?? BERRY
  return (
    <svg className="part-swatch" viewBox="0 0 56 40" aria-hidden="true">
      <ellipse cx="28" cy="16" rx="14" ry="16" fill={tone} stroke={INK} strokeWidth="1.5" />
      <path d="M21 12 C24 6 34 5 37 12" fill="none" stroke={IVORY} strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
      <path d="M22 30 L28 34 L34 30 Z" fill={tone} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

export function GiftArt({ choice, tag = "", from = "" }: ArtProps) {
  const id = useId().replace(/:/g, "")
  const t = useT()
  return (
    <svg className="gift-art" viewBox="0 0 120 156" role="img" aria-label={t("giftArt.parcel")}>
      <ArtDefs id={id} />
      <ArtShapes id={id} choice={choice} tag={tag} from={from} />
    </svg>
  )
}

/** Nested into the landing scene SVG so the flight animation can move it. */
export function GiftArtInline({ choice, tag = "", from = "", x, y }: ArtProps & { x: number; y: number }) {
  const id = useId().replace(/:/g, "")
  return (
    <svg x={x} y={y} width="188" height="244" viewBox="0 0 120 156" overflow="visible">
      <ArtDefs id={id} />
      <ArtShapes id={id} choice={choice} tag={tag} from={from} />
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
        <rect width="10" height="10" fill={IVORY_PAPER} />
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

/** Hand-drawn navy outline balloon (GiftArt local coords, body centered ~58,36). Soft paper fill keeps the navy stroke readable on dark create panels. */
function RetroBalloonPaths() {
  return (
    <g stroke={NAVY} strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M58 6
           C72 7 83 18 82 36
           C81 52 72 62 60 66
           C55 67 52 66 50 64
           C42 58 35 48 34 34
           C33 18 44 5 58 6 Z"
        fill={IVORY}
        strokeWidth="2.7"
      />
      <path d="M44 28 C42 34 42 42 44 50" fill="none" strokeWidth="1.7" />
      <path d="M48 24 C46 32 46 42 48 52" fill="none" strokeWidth="1.6" />
      <path d="M40 34 C39 40 39 46 41 51" fill="none" strokeWidth="1.5" />
      <path d="M52 26 C50 34 50 44 51 52" fill="none" strokeWidth="1.5" />
      <path d="M50 64 C52 68 56 72 58 72 C60 72 64 68 66 64 C62 66 54 66 50 64 Z" fill="none" strokeWidth="2.2" />
      <path d="M58 72 C50 90 44 100 50 112 C56 124 70 128 78 138" fill="none" strokeWidth="1.8" />
    </g>
  )
}

function ArtShapes({ id, choice, tag, from }: { id: string; choice: PackageChoice; tag: string; from: string }) {
  const t = useT()
  const paper = PAPER[choice.paper] ?? IVORY_PAPER
  const ribbon = TONE[choice.ribbon] ?? GOLD
  const kind = resolveBalloonColour(choice.balloon)
  const balloon = TONE[kind] ?? BERRY
  const wrap =
    choice.paper === "forest" ? `url(#${id}-forest)` : choice.paper === "berry" ? `url(#${id}-berry)` : `url(#${id}-dots)`
  const label = tag.trim().slice(0, 10)
  const sender = from.trim().slice(0, 12)
  return (
    <g className="gift-parts">
      <g className="balloon-sway" filter={`url(#${id}-shade)`}>
        {kind === "retro" ? (
          <RetroBalloonPaths />
        ) : (
          <>
            <ellipse cx="58" cy="36" rx="24" ry="30" fill={balloon} stroke={INK} strokeWidth="1.5" />
            <path d="M46 30 C50 18 66 16 72 30" fill="none" stroke={IVORY} strokeWidth="2" strokeLinecap="round" opacity="0.95" />
            <path d="M50 64 L58 72 L66 64 Z" fill={balloon} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M58 72 C64 96 46 108 52 124" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          </>
        )}
      </g>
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
            <text x="14" y={sender ? 18 : 22} textAnchor="middle" fill={INK} fontSize="6.5" fontFamily="Georgia, serif">
              {label}
            </text>
          ) : (
            <path d="M6 18 H22 M6 23 H18" stroke={INK} strokeWidth="1" strokeLinecap="round" />
          )}
          {sender ? (
            <text x="14" y="26" textAnchor="middle" fill={INK} fontSize="4.5" fontFamily="Georgia, serif" opacity="0.8">
              {t("giftArt.from", { name: sender })}
            </text>
          ) : null}
        </g>
      </g>
    </g>
  )
}
