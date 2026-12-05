import { useRef, useState } from "react"
import type { PackageChoice } from "./server/package.ts"

const PAPER: Record<string, string> = {
  cream: "#f4e8d0",
  forest: "#1b3a2f",
  berry: "#8d3a45",
  gold: "#e4c36a",
  pattern: "#f4e8d0",
  printed: "#f4e8d0",
}

const TONE: Record<string, string> = {
  berry: "#8d3a45",
  gold: "#c6a15b",
  cream: "#f3eee4",
  forest: "#1b3a2f",
  copper: "#a3482d",
  ink: "#1c241f",
}

export type SceneFlight = "idle" | "rising" | "descending" | "settled"

type LandingSceneProps = {
  variant?: "send" | "receive"
  flight?: SceneFlight
  pack?: PackageChoice | null
  showParcel?: boolean
  soundOn?: boolean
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
}: LandingSceneProps) {
  const [mad, setMad] = useState(false)
  const clicks = useRef(0)
  const windowStart = useRef(0)
  const coolTimer = useRef<number | null>(null)
  const squeak = useRef<HTMLAudioElement | null>(null)
  const madSound = useRef<HTMLAudioElement | null>(null)

  const paper = PAPER[pack?.paper ?? "pattern"] ?? "#f4e8d0"
  const ribbon = TONE[pack?.ribbon ?? "berry"] ?? "#8d3a45"
  const balloon = TONE[pack?.balloon ?? "gold"] ?? "#c6a15b"
  const uid = variant === "receive" ? "recv" : "send"
  const flightClass =
    flight === "rising" ? "is-rising" : flight === "descending" ? "is-descending" : flight === "settled" ? "is-settled" : ""

  function pokeHare() {
    if (flight === "rising" || flight === "descending") return
    const now = Date.now()
    if (now - windowStart.current > 5000) {
      clicks.current = 0
      windowStart.current = now
    }
    clicks.current += 1
    if (clicks.current >= 5) {
      setMad(true)
      play(madSound.current)
      if (coolTimer.current) window.clearTimeout(coolTimer.current)
      coolTimer.current = window.setTimeout(() => {
        setMad(false)
        clicks.current = 0
        windowStart.current = Date.now()
      }, 2400)
      return
    }
    play(squeak.current)
  }

  function play(audio: HTMLAudioElement | null) {
    if (!soundOn || !audio) return
    audio.currentTime = 0
    void audio.play().catch(() => undefined)
  }

  return (
    <div className={`landing-scene ${variant === "receive" ? "is-receive" : ""}`}>
      <audio ref={squeak} src="/sounds/squeak.ogg" preload="none" />
      <audio ref={madSound} src="/sounds/squeak-mad.ogg" preload="none" />
      <svg
        className={`landing-art ${mad ? "is-mad" : ""}`}
        viewBox="0 0 960 640"
        role="img"
        aria-label={variant === "receive" ? "A rabbit waits as a gift floats down from the moon" : "A hare lets a balloon rise toward the moon"}
      >
        <defs>
          <radialGradient id={`${uid}-sky-glow`} cx="72%" cy="18%" r="48%">
            <stop offset="0%" stopColor="#f6f1e7" stopOpacity="0.35" />
            <stop offset="55%" stopColor="#1b3a2f" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#10241c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${uid}-ground`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1b3a2f" />
            <stop offset="100%" stopColor="#10241c" />
          </linearGradient>
          <pattern id={`${uid}-paper-dots`} width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill="#f4e8d0" />
            <circle cx="4" cy="4" r="1.4" fill="#6b3a1f" />
          </pattern>
        </defs>
        <rect width="960" height="640" fill="#10241c" />
        <rect width="960" height="640" fill={`url(#${uid}-sky-glow)`} />
        <circle cx="120" cy="90" r="2.2" fill="#f6f1e7" opacity="0.55" />
        <circle cx="210" cy="140" r="1.6" fill="#f6f1e7" opacity="0.4" />
        <circle cx="300" cy="70" r="1.8" fill="#f6f1e7" opacity="0.45" />
        <circle cx="420" cy="120" r="1.4" fill="#f6f1e7" opacity="0.35" />
        <circle cx="540" cy="55" r="2" fill="#f6f1e7" opacity="0.5" />
        <circle cx="650" cy="160" r="1.5" fill="#f6f1e7" opacity="0.35" />
        <circle cx="780" cy="95" r="1.7" fill="#f6f1e7" opacity="0.45" />
        <circle cx="860" cy="150" r="1.3" fill="#f6f1e7" opacity="0.3" />
        <g className="landing-moon">
          <circle cx="720" cy="140" r="54" fill="#f6f1e7" />
          <circle cx="742" cy="126" r="46" fill="#10241c" />
        </g>
        <path d="M0 470 C180 430 320 500 480 460 C640 420 780 500 960 450 L960 640 L0 640 Z" fill={`url(#${uid}-ground)`} />
        <path d="M40 500 C120 470 180 520 260 495" fill="none" stroke="#3f4f32" strokeWidth="8" strokeLinecap="round" />
        <path d="M700 510 C780 480 840 530 920 505" fill="none" stroke="#3f4f32" strokeWidth="8" strokeLinecap="round" />

        {variant === "send" || showParcel ? (
          <g className={`landing-flight ${flightClass}`}>
            {showParcel && pack ? (
              <g className="landing-parcel" transform="translate(318 392)">
                <rect
                  x="-34"
                  y="-22"
                  width="68"
                  height="48"
                  rx={pack.shape === "round" ? 18 : 4}
                  fill={pack.paper === "pattern" || pack.paper === "printed" ? `url(#${uid}-paper-dots)` : paper}
                  stroke="rgba(36,21,14,0.28)"
                />
                <rect x="-4" y="-22" width="8" height="48" fill={ribbon} />
                <rect x="-34" y="-2" width="68" height="8" fill={ribbon} />
              </g>
            ) : null}
            <g className="landing-balloon">
              <ellipse
                cx="430"
                cy="210"
                rx="34"
                ry="44"
                fill={showParcel && pack ? balloon : "#8d3a45"}
                stroke={showParcel && pack?.balloon === "ink" ? "#f6f1e7" : "none"}
                strokeWidth={showParcel && pack?.balloon === "ink" ? 2 : 0}
              />
              <path d="M416 250 L430 262 L444 250" fill="#c6a15b" />
              <path d="M430 262 C438 310 360 360 348 392" fill="none" stroke="#c6a15b" strokeWidth="2" strokeLinecap="round" />
            </g>
          </g>
        ) : null}

        {variant === "receive" ? <ReceiveHare mad={mad} /> : <SendHare mad={mad} />}
      </svg>
      <button className="hare-hit" type="button" aria-label="Hare" onClick={pokeHare} />
    </div>
  )
}

function SendHare({ mad }: { mad: boolean }) {
  return (
    <g className={`landing-hare ${mad ? "is-mad" : ""}`}>
      <ellipse cx="300" cy="470" rx="78" ry="42" fill="#f3eee4" />
      <ellipse cx="250" cy="430" rx="42" ry="36" fill="#f3eee4" />
      <path d="M228 390 C220 330 236 300 248 350" fill="#f3eee4" />
      <path d="M258 390 C268 325 290 305 278 352" fill="#f3eee4" />
      <path d="M228 390 C224 350 236 330 244 360" fill="#e4c36a" opacity="0.55" />
      <path d="M258 390 C262 345 278 325 274 360" fill="#e4c36a" opacity="0.55" />
      <ellipse className="hare-eye" cx="236" cy="426" rx="4" ry="4.5" fill={mad ? "#8d3a45" : "#10241c"} />
      <path d="M214 432 C206 434 206 440 214 438" fill="none" stroke="#8d3a45" strokeWidth="2" strokeLinecap="round" />
      <path d="M340 450 C360 430 390 410 348 392" fill="none" stroke="#f3eee4" strokeWidth="14" strokeLinecap="round" />
      <ellipse cx="348" cy="392" rx="10" ry="8" fill="#f3eee4" />
      <ellipse cx="270" cy="500" rx="16" ry="10" fill="#e8dcc8" />
      <ellipse cx="330" cy="502" rx="16" ry="10" fill="#e8dcc8" />
    </g>
  )
}

function ReceiveHare({ mad }: { mad: boolean }) {
  return (
    <g className={`landing-hare landing-hare-receive ${mad ? "is-mad" : ""}`}>
      <ellipse cx="640" cy="500" rx="70" ry="38" fill="#e8dcc8" />
      <ellipse cx="690" cy="455" rx="38" ry="34" fill="#e8dcc8" />
      <path d="M708 420 C720 365 740 350 728 400" fill="#e8dcc8" />
      <path d="M678 418 C670 360 650 348 662 398" fill="#e8dcc8" />
      <path d="M708 420 C716 380 732 365 722 400" fill="#c6a15b" opacity="0.45" />
      <path d="M678 418 C674 372 658 358 666 398" fill="#c6a15b" opacity="0.45" />
      <ellipse className="hare-eye" cx="702" cy="450" rx="4" ry="4.5" fill={mad ? "#8d3a45" : "#10241c"} />
      <path d="M720 456 C730 458 730 464 720 462" fill="none" stroke="#8d3a45" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="610" cy="520" rx="15" ry="10" fill="#f3eee4" />
      <ellipse cx="660" cy="524" rx="15" ry="10" fill="#f3eee4" />
      <path d="M560 470 C540 455 520 445 548 430" fill="none" stroke="#e8dcc8" strokeWidth="12" strokeLinecap="round" />
    </g>
  )
}

const FLAKES: Array<[number, number, number, number]> = [
  [3, 0.2, 0.9, 19],
  [7, 4.1, 1.2, 23],
  [11, 8.4, 0.7, 17],
  [15, 1.6, 1.4, 26],
  [19, 12.2, 0.85, 21],
  [23, 5.5, 1.1, 28],
  [27, 15.8, 0.75, 18],
  [31, 2.9, 1.3, 24],
  [35, 9.7, 0.95, 20],
  [39, 18.1, 1.15, 27],
  [43, 0.8, 0.8, 16],
  [47, 11.4, 1.35, 25],
  [51, 6.2, 0.7, 22],
  [55, 14.6, 1.05, 19],
  [59, 3.3, 1.25, 29],
  [63, 10.9, 0.9, 17],
  [67, 19.4, 0.75, 23],
  [71, 1.1, 1.2, 21],
  [75, 7.8, 0.85, 26],
  [79, 13.5, 1.1, 18],
  [83, 4.7, 0.95, 24],
  [87, 16.2, 1.3, 20],
  [91, 2.4, 0.7, 27],
  [95, 9.1, 1.15, 22],
  [5, 21.5, 0.8, 25],
  [13, 17.3, 1.05, 19],
  [21, 22.8, 0.9, 28],
  [29, 0.5, 1.4, 16],
  [37, 20.6, 0.75, 23],
  [45, 8.9, 1.2, 21],
  [53, 23.1, 0.85, 27],
  [61, 5.2, 1.1, 18],
  [69, 12.7, 0.95, 24],
  [77, 1.9, 1.25, 20],
  [85, 18.8, 0.7, 26],
  [93, 6.6, 1.05, 22],
  [9, 24.4, 1.15, 17],
  [25, 11.8, 0.8, 29],
  [41, 3.7, 1.3, 19],
  [57, 15.1, 0.9, 25],
  [73, 22.2, 1.2, 21],
  [89, 0.3, 0.75, 28],
]

function SnowflakeMark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round">
        <path d="M8 1.2 V14.8" />
        <path d="M1.2 8 H14.8" />
        <path d="M2.8 2.8 L13.2 13.2" />
        <path d="M13.2 2.8 L2.8 13.2" />
        <path d="M8 3.4 L6.4 2.2 M8 3.4 L9.6 2.2" />
        <path d="M8 12.6 L6.4 13.8 M8 12.6 L9.6 13.8" />
        <path d="M3.4 8 L2.2 6.4 M3.4 8 L2.2 9.6" />
        <path d="M12.6 8 L13.8 6.4 M12.6 8 L13.8 9.6" />
      </g>
    </svg>
  )
}

export function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map(([left, delay, size, duration], index) => (
        <span
          key={index}
          className="flake"
          style={{
            left: `${left}%`,
            animationDelay: `${delay}s`,
            animationDuration: `${duration}s`,
            width: `${size * 7}px`,
            height: `${size * 7}px`,
          }}
        >
          <SnowflakeMark />
        </span>
      ))}
    </div>
  )
}
