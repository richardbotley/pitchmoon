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
            <stop offset="0%" stopColor="#fff8ee" stopOpacity="1" />
            <stop offset="55%" stopColor="#f6f1e7" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#c6a15b" stopOpacity="0" />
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
          <linearGradient id={`${uid}-lake`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9eb8a8" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#2a4a3a" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#0f221b" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id={`${uid}-lake-shine`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f6f1e7" stopOpacity="0" />
            <stop offset="45%" stopColor="#f6f1e7" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#f6f1e7" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width="960" height="640" fill={`url(#${uid}-sky)`} />
        <g className="landing-stars" opacity="0.7">
          {STARS.map((star, index) => (
            <circle key={index} cx={star.cx} cy={star.cy} r={star.r} fill="#f6f1e7" />
          ))}
        </g>

        <g className="landing-moon" style={{ transformOrigin: `${moonCx}px 150px` }}>
          <circle cx={moonCx} cy="150" r="230" fill={`url(#${uid}-moon-glow)`} />
          <circle cx={moonCx} cy="150" r="128" fill="#fff8ee" />
          <circle cx={moonCx} cy="150" r="128" fill="none" stroke="#f6f1e7" strokeWidth="6" opacity="0.55" />
          <circle cx={moonCx + 36} cy="118" r="30" fill="#e8dcc8" opacity="0.4" />
          <circle cx={moonCx - 44} cy="172" r="18" fill="#e8dcc8" opacity="0.28" />
          <circle cx={moonCx - 14} cy="196" r="11" fill="#e8dcc8" opacity="0.22" />
        </g>

        <g className="landing-mountains">
          <path
            className="mountain mountain-far"
            d="M0 250 L80 120 L140 200 L220 70 L300 180 L380 90 L460 160 L540 50 L620 150 L700 40 L780 140 L860 80 L960 130 L960 640 L0 640 Z"
            fill="#0c1c16"
            opacity="0.9"
          />
          <path
            className="mountain mountain-mid"
            d="M0 320 L100 200 L180 280 L280 150 L380 260 L480 170 L580 250 L700 140 L820 240 L960 180 L960 640 L0 640 Z"
            fill="#132820"
          />
          <path
            className="mountain mountain-near"
            d="M0 430 C120 360 220 420 340 380 C460 340 560 420 700 370 C820 330 900 390 960 360 L960 640 L0 640 Z"
            fill={`url(#${uid}-ridge)`}
          />
        </g>

        <g className="landing-trees" opacity="0.92">
          <Tree x={70} y={410} h={58} />
          <Tree x={130} y={422} h={42} />
          <Tree x={210} y={405} h={64} />
          <Tree x={300} y={418} h={48} />
          <Tree x={390} y={400} h={70} />
          <Tree x={470} y={420} h={44} />
          <Tree x={560} y={408} h={62} />
          <Tree x={650} y={424} h={40} />
          <Tree x={740} y={402} h={68} />
          <Tree x={820} y={416} h={50} />
          <Tree x={900} y={410} h={56} />
          <Tree x={180} y={430} h={34} pale />
          <Tree x={520} y={432} h={30} pale />
          <Tree x={780} y={428} h={36} pale />
        </g>

        <ellipse className="landing-lake" cx="480" cy="478" rx="210" ry="22" fill={`url(#${uid}-lake)`} />
        <ellipse cx="480" cy="474" rx="150" ry="8" fill={`url(#${uid}-lake-shine)`} />
        <path
          d="M280 478 C360 470 420 486 480 476 C540 466 600 484 680 476"
          fill="none"
          stroke="#f6f1e7"
          strokeOpacity="0.16"
          strokeWidth="2"
          strokeLinecap="round"
        />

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
            return (
              <g key={index} className={`spirit-spot ${collected ? "is-joined" : "is-waiting"}`}>
                <circle cx={spot.cx} cy={spot.cy} r={collected ? 10 : 14} fill={`url(#${uid}-spirit)`} opacity={collected ? 0.35 : 0.95} />
                <circle cx={spot.cx} cy={spot.cy} r={collected ? 3 : 5} fill="#fff8ee" opacity={collected ? 0.45 : 1} />
              </g>
            )
          })}
        </g>
        {showParcel && pack && flight !== "idle" ? (
          <g className={`landing-flight ${flightClass}`}>
            <g style={{ transform: `translate(${drift}px, ${climbing ? -boost : 0}px)` }}>
              <GiftArtInline choice={pack} tag={tag} x={300} y={250} />
              {joined.map((index) => (
                <g key={index} className="spirit-rider">
                  <circle cx={348 + index * 18} cy={292} r="12" fill={`url(#${uid}-spirit)`} opacity="0.9" />
                  <circle cx={348 + index * 18} cy={292} r="4.5" fill="#fff8ee" />
                </g>
              ))}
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
  // Large upright fox in the foreground, body standing, not a low blob.
  return (
    <g
      className={`landing-fox ${released ? "is-released" : ""}`}
      transform={mirror ? "translate(820 360) scale(-1.55 1.55)" : "translate(140 360) scale(1.55)"}
    >
      {/* hind legs */}
      <ellipse cx="38" cy="118" rx="10" ry="16" fill="#e8dcc8" />
      <ellipse cx="62" cy="118" rx="10" ry="16" fill="#e8dcc8" />
      {/* body upright */}
      <ellipse cx="52" cy="78" rx="34" ry="42" fill="#f3eee4" />
      <ellipse cx="48" cy="70" rx="18" ry="28" fill="#c6a15b" opacity="0.28" />
      {/* chest white */}
      <ellipse cx="42" cy="82" rx="12" ry="20" fill="#fff8ee" opacity="0.75" />
      {/* front legs */}
      <ellipse cx="28" cy="112" rx="8" ry="18" fill="#e8dcc8" />
      <ellipse cx="48" cy="114" rx="8" ry="16" fill="#e8dcc8" />
      {/* head */}
      <ellipse cx="48" cy="28" rx="26" ry="24" fill="#f3eee4" />
      <path d="M28 18 L18 -8 L40 14 Z" fill="#f3eee4" />
      <path d="M58 16 L72 -10 L66 18 Z" fill="#f3eee4" />
      <path d="M28 18 L24 0 L36 14" fill="#c6a15b" opacity="0.5" />
      <path d="M58 16 L68 -2 L64 16" fill="#c6a15b" opacity="0.5" />
      {/* muzzle */}
      <ellipse cx="36" cy="36" rx="12" ry="9" fill="#fff8ee" />
      <ellipse cx="32" cy="30" rx="3" ry="3.4" fill="#10241c" />
      <path d="M22 38 C16 40 16 46 24 44" fill="none" stroke="#8d3a45" strokeWidth="2" strokeLinecap="round" />
      {/* scarf / held ribbon remnant */}
      {!released ? (
        <path d="M70 48 C100 28 130 18 160 8" fill="none" stroke="#f3eee4" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
      ) : null}
      {/* tiny gift held when idle */}
      <g transform="translate(72 40)">
        <rect x="0" y="8" width="12" height="16" rx="2" fill="#c6a15b" stroke="#1c241f" strokeWidth="1.2" />
        <path d="M-2 8 H14 L10 0 H2 Z" fill="#8d3a45" stroke="#1c241f" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="6" cy="15" r="2.2" fill="#f6f1e7" opacity="0.7" />
      </g>
      {/* tail */}
      <path
        className="fox-tail"
        d="M78 90 C118 70 138 108 102 118 C90 122 82 108 78 90 Z"
        fill="#f3eee4"
      />
      <path d="M88 88 C112 78 124 102 98 108" fill="#c6a15b" opacity="0.4" />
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
