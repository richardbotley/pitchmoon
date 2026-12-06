import { useEffect, useRef, useState, type CSSProperties } from "react"
import { GiftArtInline } from "./gift-art.tsx"
import type { PackageChoice } from "./server/package.ts"

export type SceneFlight = "idle" | "rising" | "descending" | "settled"

type LandingSceneProps = {
  variant?: "send" | "receive"
  flight?: SceneFlight
  pack?: PackageChoice | null
  showParcel?: boolean
  soundOn?: boolean
  tag?: string
}

export function LandingArt(props: LandingSceneProps = {}) {
  return <LandingScene {...props} />
}

export function LandingScene({
  variant = "send",
  flight = "idle",
  pack = null,
  showParcel = false,
  soundOn = true,
  tag = "",
}: LandingSceneProps) {
  const [boost, setBoost] = useState(0)
  const liftSound = useRef<HTMLAudioElement | null>(null)
  const releaseSound = useRef<HTMLAudioElement | null>(null)
  const released = useRef(false)
  const uid = variant === "receive" ? "recv" : "send"
  const flightClass =
    flight === "rising" ? "is-rising" : flight === "descending" ? "is-descending" : flight === "settled" ? "is-settled" : "is-idle"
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
      setBoost((value) => Math.max(0, value - 8))
    }, 120)
    return () => window.clearInterval(timer)
  }, [climbing, boost])

  function play(audio: HTMLAudioElement | null) {
    if (!soundOn || !audio) return
    audio.currentTime = 0
    void audio.play().catch(() => undefined)
  }

  function liftBalloon() {
    if (!climbing) return
    setBoost((value) => Math.min(120, value + 36))
    play(liftSound.current)
  }

  return (
    <div className={`landing-scene ${variant === "receive" ? "is-receive" : ""}`}>
      <audio ref={liftSound} src="/sounds/rise.ogg" preload="none" />
      <audio ref={releaseSound} src="/sounds/unwrap.ogg" preload="none" />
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
          <radialGradient id={`${uid}-sky`} cx="78%" cy="22%" r="70%">
            <stop offset="0%" stopColor="#2a4a3a" />
            <stop offset="45%" stopColor="#132820" />
            <stop offset="100%" stopColor="#07120e" />
          </radialGradient>
          <radialGradient id={`${uid}-moon-glow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f6f1e7" stopOpacity="0.55" />
            <stop offset="40%" stopColor="#c6a15b" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#10241c" stopOpacity="0" />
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
        </defs>

        <rect width="960" height="640" fill={`url(#${uid}-sky)`} />
        <g className="landing-stars" opacity="0.7">
          <circle cx="70" cy="80" r="1.4" fill="#f6f1e7" />
          <circle cx="140" cy="140" r="1" fill="#f6f1e7" />
          <circle cx="220" cy="60" r="1.2" fill="#f6f1e7" />
          <circle cx="300" cy="120" r="0.9" fill="#f6f1e7" />
          <circle cx="380" cy="40" r="1.3" fill="#f6f1e7" />
          <circle cx="460" cy="100" r="0.8" fill="#f6f1e7" />
          <circle cx="520" cy="70" r="1.1" fill="#f6f1e7" />
          <circle cx="90" cy="200" r="0.9" fill="#f6f1e7" />
          <circle cx="250" cy="180" r="1" fill="#f6f1e7" />
          <circle cx="880" cy="280" r="1.1" fill="#f6f1e7" />
          <circle cx="820" cy="320" r="0.8" fill="#f6f1e7" />
        </g>

        <g className="landing-moon">
          <circle cx="760" cy="150" r="190" fill={`url(#${uid}-moon-glow)`} />
          <circle cx="760" cy="150" r="108" fill="#f6f1e7" />
          <circle cx="792" cy="120" r="28" fill="#e8dcc8" opacity="0.35" />
          <circle cx="720" cy="170" r="16" fill="#e8dcc8" opacity="0.22" />
          <circle cx="748" cy="190" r="10" fill="#e8dcc8" opacity="0.18" />
        </g>

        <g className="landing-mountains">
          <path
            className="mountain mountain-far"
            d="M0 390 L120 280 L210 340 L320 240 L430 320 L540 250 L650 310 L760 230 L860 300 L960 250 L960 640 L0 640 Z"
            fill="#0f221b"
            opacity="0.85"
          />
          <path
            className="mountain mountain-mid"
            d="M0 430 L90 340 L180 400 L290 310 L400 390 L520 320 L620 380 L740 300 L860 370 L960 330 L960 640 L0 640 Z"
            fill="#163028"
          />
          <path
            className="mountain mountain-near"
            d="M0 500 C160 440 280 520 420 470 C560 420 700 510 960 450 L960 640 L0 640 Z"
            fill={`url(#${uid}-ridge)`}
          />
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

        {showParcel && pack && flight !== "idle" ? (
          <g className={`landing-flight ${flightClass}`}>
            <g style={{ transform: climbing ? `translate(0px, ${-boost}px)` : undefined } as CSSProperties}>
              <GiftArtInline choice={pack} tag={tag} x={300} y={250} />
            </g>
          </g>
        ) : null}
      </svg>
      <button
        className="sky-hit"
        type="button"
        aria-label={climbing ? "Lift the balloon" : "Winter sky"}
        onClick={liftBalloon}
        disabled={!climbing}
      />
    </div>
  )
}

function Fox({ variant, released }: { variant: "send" | "receive"; released: boolean }) {
  const mirror = variant === "receive"
  return (
    <g
      className={`landing-fox ${released ? "is-released" : ""}`}
      transform={mirror ? "translate(700 430) scale(-1 1)" : "translate(220 430)"}
    >
      <ellipse cx="70" cy="72" rx="62" ry="28" fill="#f3eee4" />
      <ellipse cx="28" cy="48" rx="30" ry="24" fill="#f3eee4" />
      <path d="M8 36 L2 8 L22 30 Z" fill="#f3eee4" />
      <path d="M34 34 L44 6 L52 34 Z" fill="#f3eee4" />
      <path d="M8 36 L8 20 L18 32" fill="#c6a15b" opacity="0.45" />
      <path d="M34 34 L42 16 L48 32" fill="#c6a15b" opacity="0.45" />
      <ellipse cx="18" cy="46" rx="3.2" ry="3.6" fill="#10241c" />
      <path d="M4 52 C-4 54 -4 60 4 58" fill="none" stroke="#8d3a45" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="48" cy="90" rx="12" ry="8" fill="#e8dcc8" />
      <ellipse cx="88" cy="90" rx="12" ry="8" fill="#e8dcc8" />
      <path
        className="fox-tail"
        d="M120 70 C150 40 168 70 138 88 C128 94 122 86 120 70 Z"
        fill="#f3eee4"
      />
      <path d="M128 62 C146 48 156 68 136 78" fill="#c6a15b" opacity="0.4" />
      {!released ? (
        <path d="M100 40 C130 20 160 10 190 0" fill="none" stroke="#f3eee4" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
      ) : null}
      <g transform="translate(96 18)">
        <rect x="0" y="8" width="10" height="14" rx="2" fill="#c6a15b" stroke="#1c241f" strokeWidth="1.2" />
        <path d="M-2 8 H12 L8 0 H2 Z" fill="#8d3a45" stroke="#1c241f" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="5" cy="14" r="2" fill="#f6f1e7" opacity="0.7" />
      </g>
    </g>
  )
}

type Flake = {
  left: number
  delay: number
  size: number
  duration: number
  drift: number
  soft: boolean
}

const FLAKES: Flake[] = Array.from({ length: 64 }, (_, index) => {
  const seed = (index * 47) % 97
  return {
    left: (index * 7.3) % 100,
    delay: (seed % 30) * 0.35,
    size: index % 9 === 0 ? 3.2 + (seed % 5) * 0.4 : 1.1 + (seed % 7) * 0.15,
    duration: 14 + (seed % 18),
    drift: -40 + (seed % 80),
    soft: index % 5 === 0,
  }
})

export function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className={`flake ${flake.soft ? "is-soft" : ""}`}
          style={{
            left: `${flake.left}%`,
            animationDelay: `${flake.delay}s`,
            animationDuration: `${flake.duration}s`,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            ["--drift" as string]: `${flake.drift}px`,
          }}
        />
      ))}
    </div>
  )
}
