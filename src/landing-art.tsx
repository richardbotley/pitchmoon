import { useEffect, useRef, useState } from "react"
import { GiftArtInline } from "./gift-art.tsx"
import type { PackageChoice } from "./server/package.ts"

export type SceneFlight = "idle" | "rising" | "descending" | "settled" | "landed"

type LandingSceneProps = {
  variant?: "send" | "receive"
  flight?: SceneFlight
  pack?: PackageChoice | null
  showParcel?: boolean
  soundOn?: boolean
  volume?: number
  tag?: string
  onSpiritJoin?: () => void
}

/** Moon disc in normalized scene coords (fraction of width / height). */
const MOON = {
  send: { x: 760 / 960, y: 150 / 640, r: 124 / 960 },
  receive: { x: 200 / 960, y: 150 / 640, r: 124 / 960 },
} as const

const SPIRIT_SPOTS = [
  { cx: 430, cy: 340 },
  { cx: 500, cy: 285 },
  { cx: 570, cy: 230 },
  { cx: 640, cy: 175 },
] as const

/** Drawn stars: hit radius about 2% of width. */
const STARS: Array<{ cx: number; cy: number; r: number }> = [
  { cx: 70, cy: 80, r: 1.4 },
  { cx: 140, cy: 140, r: 1 },
  { cx: 220, cy: 60, r: 1.2 },
  { cx: 300, cy: 120, r: 0.9 },
  { cx: 380, cy: 40, r: 1.3 },
  { cx: 460, cy: 100, r: 0.8 },
  { cx: 520, cy: 70, r: 1.1 },
  { cx: 90, cy: 200, r: 0.9 },
  { cx: 250, cy: 180, r: 1 },
  { cx: 880, cy: 90, r: 1.2 },
  { cx: 840, cy: 150, r: 0.9 },
  { cx: 910, cy: 200, r: 1.1 },
  { cx: 600, cy: 50, r: 0.8 },
  { cx: 680, cy: 110, r: 1 },
]

const STAR_HIT = 0.02

export function LandingArt(props: LandingSceneProps = {}) {
  return <LandingScene {...props} />
}

export function LandingScene({
  variant = "send",
  flight = "idle",
  pack = null,
  showParcel = false,
  soundOn = true,
  volume = 0.7,
  tag = "",
  onSpiritJoin,
}: LandingSceneProps) {
  const [boost, setBoost] = useState(0)
  const [drift, setDrift] = useState(0)
  const [joined, setJoined] = useState<number[]>([])
  const [windSign, setWindSign] = useState(1)
  const liftSound = useRef<HTMLAudioElement | null>(null)
  const releaseSound = useRef<HTMLAudioElement | null>(null)
  const spriteSound = useRef<HTMLAudioElement | null>(null)
  const foxSound = useRef<HTMLAudioElement | null>(null)
  const moonSound = useRef<HTMLAudioElement | null>(null)
  const starSound = useRef<HTMLAudioElement | null>(null)
  const released = useRef(false)
  const onSpiritJoinRef = useRef(onSpiritJoin)
  onSpiritJoinRef.current = onSpiritJoin
  const uid = variant === "receive" ? "recv" : "send"
  const moon = MOON[variant]
  const flightClass =
    flight === "rising"
      ? "is-rising"
      : flight === "descending"
        ? "is-descending"
        : flight === "settled"
          ? "is-settled"
          : flight === "landed"
            ? "is-landed"
            : "is-idle"
  const climbing = flight === "rising"

  useEffect(() => {
    if (flight === "rising" && !released.current) {
      released.current = true
      play(releaseSound.current)
    }
    if (flight === "idle") {
      released.current = false
      setBoost(0)
    }
  }, [flight])

  useEffect(() => {
    if (!climbing || boost <= 0) return
    const timer = window.setInterval(() => {
      setBoost((value) => Math.max(0, value - 6))
    }, 140)
    return () => window.clearInterval(timer)
  }, [climbing, boost])

  useEffect(() => {
    if (!climbing) return
    const join = window.setInterval(() => {
      setJoined((current) => {
        if (current.length >= 4) return current
        const next = current.length
        play(spriteSound.current)
        void fetch("/api/spirits", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ n: 1 }),
        }).catch(() => undefined)
        onSpiritJoinRef.current?.()
        return [...current, next]
      })
    }, 4500)
    const gust = window.setInterval(() => {
      setDrift((value) => Math.max(-70, Math.min(70, value + windSign * 28)))
    }, 9000)
    return () => {
      window.clearInterval(join)
      window.clearInterval(gust)
    }
  }, [climbing, windSign])

  useEffect(() => {
    const root = document.documentElement
    const readWind = () => {
      const raw = getComputedStyle(root).getPropertyValue("--wind").trim()
      const parsed = Number.parseFloat(raw)
      if (Number.isFinite(parsed) && parsed !== 0) {
        setWindSign(parsed < 0 ? -1 : 1)
      }
    }
    readWind()
    const timer = window.setInterval(readWind, 2000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    for (const audio of [liftSound, releaseSound, spriteSound, foxSound, moonSound, starSound]) {
      if (audio.current) audio.current.volume = volume
    }
  }, [volume])

  function play(audio: HTMLAudioElement | null) {
    if (!soundOn || !audio) return
    audio.volume = volume
    audio.currentTime = 0
    void audio.play().catch(() => undefined)
  }

  function liftBalloon() {
    if (!climbing) return
    setDrift((value) => value * 0.35)
    setBoost((value) => Math.min(48, value + 10))
    play(liftSound.current)
  }

  function hitMoon(x: number, y: number) {
    const dx = x - moon.x
    const dy = (y - moon.y) * (640 / 960)
    return dx * dx + dy * dy <= moon.r * moon.r
  }

  function hitStar(x: number, y: number) {
    const hitR2 = STAR_HIT * STAR_HIT
    for (const star of STARS) {
      const sx = star.cx / 960
      const sy = star.cy / 640
      const dx = x - sx
      const dy = (y - sy) * (640 / 960)
      if (dx * dx + dy * dy <= hitR2) return true
    }
    return false
  }

  function hitFox(x: number, y: number) {
    // Large upright fox sits in the foreground lower third.
    if (variant === "receive") {
      return x > 0.58 && x < 0.95 && y > 0.48 && y < 0.95
    }
    return x > 0.05 && x < 0.42 && y > 0.48 && y < 0.95
  }

  function onSky(event: { currentTarget: HTMLButtonElement; clientX: number; clientY: number }) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = (event.clientY - rect.top) / rect.height
    if (hitMoon(x, y)) {
      play(moonSound.current)
      return
    }
    if (hitFox(x, y)) {
      play(foxSound.current)
      return
    }
    if (hitStar(x, y)) {
      play(starSound.current)
      return
    }
    liftBalloon()
  }

  const moonCx = variant === "receive" ? 200 : 760

  return (
    <div className={`landing-scene ${variant === "receive" ? "is-receive" : ""}`}>
      <audio ref={liftSound} src="/sounds/ease.mp3" preload="none" />
      <audio ref={releaseSound} src="/sounds/release.mp3" preload="none" />
      <audio ref={spriteSound} src="/sounds/sprite.mp3" preload="none" />
      <audio ref={foxSound} src="/sounds/fox.mp3" preload="none" />
      <audio ref={moonSound} src="/sounds/moon.mp3" preload="none" />
      <audio ref={starSound} src="/sounds/star.mp3" preload="none" />
      <svg
        className="landing-art"
        viewBox="0 0 960 640"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={
          variant === "receive"
            ? "A fox waits as a gift floats down from a large moon"
            : "A fox holds a gift balloon under a large winter moon"
        }
      >
        <defs>
          <radialGradient id={`${uid}-sky`} cx={`${(moonCx / 960) * 100}%`} cy="22%" r="70%">
            <stop offset="0%" stopColor="#3a5c48" />
            <stop offset="40%" stopColor="#1a3328" />
            <stop offset="100%" stopColor="#07120e" />
          </radialGradient>
          <radialGradient id={`${uid}-moon-glow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff8ee" stopOpacity="0.85" />
            <stop offset="35%" stopColor="#f6f1e7" stopOpacity="0.45" />
            <stop offset="70%" stopColor="#c6a15b" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#10241c" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-spirit`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e8f4ff" stopOpacity="1" />
            <stop offset="45%" stopColor="#7eb6e8" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#2a5a7a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${uid}-mist`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f3eee4" stopOpacity="0" />
            <stop offset="50%" stopColor="#f3eee4" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#f3eee4" stopOpacity="0.04" />
          </linearGradient>
          <linearGradient id={`${uid}-ridge`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1b3a2f" />
            <stop offset="100%" stopColor="#0a1612" />
          </linearGradient>
          <linearGradient id={`${uid}-river`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#b7d4c8" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#3a6a58" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#10241c" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id={`${uid}-aurora-a`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#3ecf9a" stopOpacity="0" />
            <stop offset="35%" stopColor="#3ecf9a" stopOpacity="0.22" />
            <stop offset="70%" stopColor="#6ec8e8" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#6ec8e8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}-aurora-b`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#7eb6e8" stopOpacity="0" />
            <stop offset="40%" stopColor="#5ad4a2" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#5ad4a2" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width="960" height="640" fill={`url(#${uid}-sky)`} />

        <g
          className="landing-aurora"
          transform={variant === "receive" ? "translate(960 0) scale(-1 1)" : undefined}
          opacity="0.9"
        >
          <path
            d="M-40 40 C120 120 220 20 360 90 C480 150 520 40 620 100 C700 145 760 70 820 110"
            fill="none"
            stroke={`url(#${uid}-aurora-a)`}
            strokeWidth="48"
            strokeLinecap="round"
          />
          <path
            d="M20 90 C160 20 260 130 400 60 C520 10 600 120 720 55 C800 15 880 95 980 50"
            fill="none"
            stroke={`url(#${uid}-aurora-b)`}
            strokeWidth="34"
            strokeLinecap="round"
          />
          <path
            d="M60 130 C180 70 280 160 420 100 C540 50 640 150 780 90"
            fill="none"
            stroke="#7eb6e8"
            strokeOpacity="0.12"
            strokeWidth="22"
            strokeLinecap="round"
          />
        </g>

        <g className="landing-stars" opacity="0.7">
          {STARS.map((star, index) => (
            <circle key={index} cx={star.cx} cy={star.cy} r={star.r} fill="#f6f1e7" />
          ))}
        </g>

        {/* Far/mid peaks opposite the moon; valley saddle opens toward the moon. */}
        <g
          className="landing-mountains"
          transform={variant === "receive" ? "translate(960 0) scale(-1 1)" : undefined}
        >
          <path
            className="mountain mountain-far"
            d="M0 220 L70 40 L130 160 L200 20 L280 140 L350 55 L430 150 L500 90 L580 210 L640 280 L700 250 L760 300 L820 280 L900 295 L960 280 L960 640 L0 640 Z"
            fill="#0c1c16"
            opacity="0.9"
          />
          <path
            className="mountain mountain-mid"
            d="M0 300 L90 110 L160 230 L240 80 L330 210 L410 120 L500 230 L560 290 L620 250 L700 310 L760 270 L840 330 L920 310 L960 320 L960 640 L0 640 Z"
            fill="#132820"
          />
        </g>

        <g className="landing-moon" style={{ transformOrigin: `${moonCx}px 150px` }}>
          <circle cx={moonCx} cy="150" r="230" fill={`url(#${uid}-moon-glow)`} />
          <circle cx={moonCx} cy="150" r="128" fill="#fff8ee" />
          <circle cx={moonCx} cy="150" r="128" fill="none" stroke="#f6f1e7" strokeWidth="6" opacity="0.55" />
          <circle cx={moonCx + 36} cy="118" r="30" fill="#e8dcc8" opacity="0.4" />
          <circle cx={moonCx - 44} cy="172" r="18" fill="#e8dcc8" opacity="0.28" />
          <circle cx={moonCx - 14} cy="196" r="11" fill="#e8dcc8" opacity="0.22" />
        </g>

        <g transform={variant === "receive" ? "translate(960 0) scale(-1 1)" : undefined}>
          <path
            className="mountain mountain-near"
            d="M0 430 C80 380 150 410 240 395 C330 378 400 420 480 400 C560 378 620 350 680 320 C740 290 800 340 860 380 C910 410 940 430 960 440 L960 640 L0 640 Z"
            fill={`url(#${uid}-ridge)`}
          />
          {/* Mid-left offscreen → center → climb toward the moon valley. */}
          <path
            className="landing-river"
            d="M-48 348 C90 358 220 372 360 368 C470 364 540 350 600 310 C650 275 700 235 735 195"
            fill="none"
            stroke={`url(#${uid}-river)`}
            strokeWidth="18"
            strokeLinecap="round"
          />
          <path
            d="M-48 348 C90 358 220 372 360 368 C470 364 540 350 600 310 C650 275 700 235 735 195"
            fill="none"
            stroke="#e8f4ff"
            strokeOpacity="0.28"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <g className="landing-trees" opacity="0.92">
            <Tree x={40} y={360} h={48} />
            <Tree x={110} y={368} h={36} pale />
            <Tree x={190} y={355} h={58} />
            <Tree x={270} y={372} h={40} />
            <Tree x={340} y={348} h={52} />
            <Tree x={420} y={358} h={34} pale />
            <Tree x={500} y={340} h={44} />
            <Tree x={560} y={318} h={30} pale />
            <Tree x={620} y={300} h={38} />
            <Tree x={680} y={275} h={28} pale />
            <Tree x={820} y={390} h={42} />
            <Tree x={900} y={405} h={50} />
          </g>
        </g>

        <rect className="landing-mist" y="360" width="960" height="180" fill={`url(#${uid}-mist)`} />
        <path
          d="M40 505 C180 485 280 520 420 498 C560 476 700 520 920 490"
          fill="none"
          stroke="#f3eee4"
          strokeOpacity="0.18"
          strokeWidth="10"
          strokeLinecap="round"
        />

        <Fox variant={variant} released={flight !== "idle"} />

        {showParcel && pack && flight === "idle" ? (
          <g className="landing-flight is-held">
            <GiftArtInline choice={pack} tag={tag} x={250} y={280} />
          </g>
        ) : null}

        <g className="spirit-lights">
          {SPIRIT_SPOTS.map((spot, index) => {
            const collected = joined.includes(index)
            const s = collected ? 7 : 11
            return (
              <g key={index} className={`spirit-spot ${collected ? "is-joined" : "is-waiting"}`}>
                <circle cx={spot.cx} cy={spot.cy} r={collected ? 16 : 20} fill={`url(#${uid}-spirit)`} opacity={collected ? 0.3 : 0.85} />
                <path
                  d={`M${spot.cx} ${spot.cy - s} L${spot.cx + s * 0.55} ${spot.cy} L${spot.cx} ${spot.cy + s} L${spot.cx - s * 0.55} ${spot.cy} Z`}
                  fill="#e8f4ff"
                  opacity={collected ? 0.4 : 0.95}
                />
                <circle cx={spot.cx} cy={spot.cy} r={collected ? 2 : 3} fill="#f5fbff" />
              </g>
            )
          })}
        </g>
        {showParcel && pack && flight !== "idle" ? (
          <g className={`landing-flight ${flightClass}`}>
            <g style={{ transform: `translate(${drift}px, ${climbing ? -boost : 0}px)` }}>
              <GiftArtInline choice={pack} tag={tag} x={300} y={250} />
              {joined.map((index) => {
                const cx = 348 + index * 18
                const cy = 292
                return (
                  <g key={index} className="spirit-rider">
                    <circle cx={cx} cy={cy} r="14" fill={`url(#${uid}-spirit)`} opacity="0.9" />
                    <path d={`M${cx} ${cy - 7} L${cx + 4} ${cy} L${cx} ${cy + 7} L${cx - 4} ${cy} Z`} fill="#e8f4ff" />
                    <circle cx={cx} cy={cy} r="2.2" fill="#f5fbff" />
                  </g>
                )
              })}
            </g>
          </g>
        ) : null}
      </svg>
      <button
        className="sky-hit"
        type="button"
        aria-label={climbing ? "Lift the balloon" : "Winter sky"}
        onClick={onSky}
      />
    </div>
  )
}

function Tree({ x, y, h, pale = false }: { x: number; y: number; h: number; pale?: boolean }) {
  const w = h * 0.55
  const trunk = h * 0.18
  return (
    <g transform={`translate(${x} ${y})`} opacity={pale ? 0.55 : 0.85}>
      <path d={`M0 ${-h} L${w * 0.55} ${-h * 0.45} L${w * 0.22} ${-h * 0.45} L${w * 0.7} 0 L${-w * 0.7} 0 L${-w * 0.22} ${-h * 0.45} L${-w * 0.55} ${-h * 0.45} Z`} fill={pale ? "#1b3a2f" : "#10241c"} />
      <rect x={-trunk * 0.35} y={-2} width={trunk * 0.7} height={trunk} fill="#0a1612" />
    </g>
  )
}

function Fox({ variant, released }: { variant: "send" | "receive"; released: boolean }) {
  const mirror = variant === "receive"
  // Pointed path silhouette: upright fox, not stacked circles.
  return (
    <g
      className={`landing-fox ${released ? "is-released" : ""}`}
      transform={mirror ? "translate(820 355) scale(-1.6 1.6)" : "translate(130 355) scale(1.6)"}
    >
      <path
        className="fox-tail"
        d="M78 78 L118 52 L138 78 L122 98 L96 104 L82 90 Z"
        fill="#f3eee4"
      />
      <path d="M90 78 L118 60 L128 82 L108 94 Z" fill="#c6a15b" opacity="0.45" />
      <path d="M34 118 L28 96 L38 92 L44 118 Z" fill="#e8dcc8" />
      <path d="M58 120 L52 98 L64 94 L70 120 Z" fill="#e8dcc8" />
      <path d="M22 54 L48 28 L78 48 L72 96 L40 108 L24 84 Z" fill="#f3eee4" />
      <path d="M34 58 L50 40 L62 56 L56 88 L38 96 Z" fill="#c6a15b" opacity="0.3" />
      <path d="M36 62 L46 48 L52 70 L42 92 Z" fill="#fff8ee" opacity="0.8" />
      <path d="M24 104 L20 78 L30 74 L36 108 Z" fill="#e8dcc8" />
      <path d="M46 108 L42 82 L52 78 L56 110 Z" fill="#e8dcc8" />
      <path d="M48 8 L18 36 L28 48 L48 34 L68 48 L78 34 Z" fill="#f3eee4" />
      <path d="M28 12 L16 -10 L40 18 Z" fill="#f3eee4" />
      <path d="M62 10 L80 -12 L70 22 Z" fill="#f3eee4" />
      <path d="M28 12 L22 -2 L36 16" fill="#c6a15b" opacity="0.55" />
      <path d="M62 10 L74 -2 L68 18" fill="#c6a15b" opacity="0.55" />
      <path d="M18 36 L4 44 L16 52 L34 46 Z" fill="#fff8ee" />
      <circle cx="14" cy="34" r="2.6" fill="#10241c" />
      <path d="M6 46 C0 48 0 54 8 52" fill="none" stroke="#8d3a45" strokeWidth="2" strokeLinecap="round" />
      {!released ? (
        <path d="M72 42 C104 24 136 14 168 4" fill="none" stroke="#f3eee4" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
      ) : null}
      <g transform="translate(74 36)">
        <rect x="0" y="8" width="12" height="16" rx="2" fill="#c6a15b" stroke="#1c241f" strokeWidth="1.2" />
        <path d="M-2 8 H14 L10 0 H2 Z" fill="#8d3a45" stroke="#1c241f" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="6" cy="15" r="2.2" fill="#f6f1e7" opacity="0.7" />
      </g>
    </g>
  )
}

type Flake = {
  left: number
  delay: number
  size: number
  duration: number
  depth: "far" | "mid" | "near"
  sway: number
}

const FLAKES: Flake[] = Array.from({ length: 150 }, (_, index) => {
  const seed = (index * 47) % 97
  // Heavier near layer for blizzard sheets.
  const depth: Flake["depth"] = index % 3 === 0 ? "near" : index % 2 === 0 ? "mid" : "far"
  const size = depth === "near" ? 12 + (seed % 12) : depth === "mid" ? 4.5 + (seed % 5) : 1.4 + (seed % 4) * 0.4
  return {
    left: (index * 4.7) % 100,
    delay: (seed % 40) * 0.3,
    size,
    duration: depth === "near" ? 7 + (seed % 5) : depth === "mid" ? 12 + (seed % 7) : 18 + (seed % 10),
    depth,
    sway: depth === "near" ? 1 : depth === "mid" ? 0.6 : 0.2,
  }
})

export function Snow() {
  useEffect(() => {
    const root = document.documentElement
    let cancelled = false
    let sign = 1
    let gust = 0
    const tick = () => {
      if (cancelled) return
      // Slow swing with occasional gust spikes.
      gust = Math.max(0, gust - 0.04)
      if (Math.random() < 0.012) gust = 0.55 + Math.random() * 0.45
      const swing = Math.sin(Date.now() / 4200) * 0.85
      const wind = (swing + sign * gust) * (Math.abs(swing) > 0.92 && Math.random() < 0.08 ? -1 : 1)
      if (Math.abs(swing) > 0.98) sign = swing >= 0 ? 1 : -1
      root.style.setProperty("--wind", wind.toFixed(3))
      window.requestAnimationFrame(tick)
    }
    const frame = window.requestAnimationFrame(tick)
    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
      root.style.removeProperty("--wind")
    }
  }, [])

  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className={`flake is-${flake.depth}`}
          style={{
            left: `${flake.left}%`,
            animationDelay: `${flake.delay}s`,
            animationDuration: `${flake.duration}s`,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            ["--sway" as string]: String(flake.sway),
          }}
        />
      ))}
    </div>
  )
}
