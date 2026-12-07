import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { GiftArtInline } from "./gift-art.tsx"
import type { PackageChoice } from "./server/package.ts"

export type ParallaxMode = "scroll+pointer" | "pointer" | "off"
export type SceneFlight = "idle" | "rising" | "descending" | "settled" | "landed"

type LandingSceneProps = {
  variant?: "send" | "receive"
  parallax?: ParallaxMode
  className?: string
  flight?: SceneFlight
  pack?: PackageChoice | null
  showParcel?: boolean
  tag?: string
  from?: string
  soundOn?: boolean
  volume?: number
}

const SPEEDS = [0, 0.05, 0.15, 0.3, 0.5, 0.8, 1.1] as const
const MOUSE_MAX = 28
const SCROLL_FACTOR = 0.22

/* Open-sky placements: high enough to clear mountain fills; clear of both moon glow disks
   (send moon ~760,112; receive moon ~200,112; glow radius ~210). */
const STARS: Array<{ cx: number; cy: number; r: number; delay: number }> = [
  { cx: 36, cy: 42, r: 2.4, delay: 0 },
  { cx: 92, cy: 78, r: 1.8, delay: 0.6 },
  { cx: 148, cy: 28, r: 3.0, delay: 1.2 },
  { cx: 210, cy: 64, r: 1.7, delay: 0.3 },
  { cx: 268, cy: 38, r: 2.6, delay: 1.8 },
  { cx: 330, cy: 88, r: 1.9, delay: 0.9 },
  { cx: 390, cy: 24, r: 3.2, delay: 0.4 },
  { cx: 448, cy: 70, r: 2.0, delay: 2.2 },
  { cx: 510, cy: 36, r: 2.8, delay: 1.5 },
  { cx: 560, cy: 96, r: 1.6, delay: 0.7 },
  { cx: 620, cy: 22, r: 2.2, delay: 2.6 },
  { cx: 690, cy: 58, r: 1.8, delay: 1.1 },
  { cx: 820, cy: 30, r: 2.5, delay: 0.5 },
  { cx: 880, cy: 72, r: 1.9, delay: 1.9 },
  { cx: 930, cy: 40, r: 2.8, delay: 1.4 },
  { cx: 70, cy: 118, r: 1.6, delay: 2.0 },
  { cx: 480, cy: 118, r: 1.7, delay: 0.8 },
  { cx: 900, cy: 110, r: 1.6, delay: 2.4 },
]

export function LandingArt(props: LandingSceneProps = {}) {
  return <LandingScene {...props} />
}

export function LandingScene({
  variant = "send",
  parallax = "pointer",
  className = "",
  flight = "idle",
  pack = null,
  showParcel = false,
  tag = "",
  from = "",
  soundOn = true,
  volume = 0.7,
}: LandingSceneProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const layerRefs = useRef<Array<HTMLDivElement | null>>([])
  const mouse = useRef({ x: 0, y: 0 })
  const scroll = useRef(0)
  const raf = useRef(0)
  const releaseSound = useRef<HTMLAudioElement | null>(null)
  const released = useRef(false)
  const steerKeys = useRef({ left: false, right: false })
  const pointerSteer = useRef(0)
  const pointerOrigin = useRef<number | null>(null)
  const [drift, setDrift] = useState(0)
  const [reduceMotion, setReduceMotion] = useState(false)
  const [phone, setPhone] = useState(false)
  const uid = variant === "receive" ? "recv" : "send"
  const moonCx = variant === "receive" ? 200 : 760
  const mirror = variant === "receive"
  // Shared by the river mask and the near-hill fill so the hard cut stays locked.
  const nearHillPath =
    "M520 460 C585 400 650 348 730 340 C800 345 850 372 900 400 C945 422 985 432 1040 438 L1040 520 L500 520 C510 490 520 470 520 460 Z"
  const riverPath =
    "M-55 378 C45 362 110 402 195 384 C270 368 315 410 400 390 C475 372 530 400 575 385 C620 378 680 376 740 375 C790 374 840 373 890 372"
  const riverSheen =
    "M-40 375 C55 360 125 395 200 382 C275 368 325 402 405 388 C470 374 525 396 570 386 C615 379 675 377 735 376 C780 375 835 374 885 373"
  const climbing = flight === "rising"
  const flightClass =
    flight === "rising"
      ? "is-rising"
      : flight === "descending"
        ? "is-descending"
        : flight === "settled"
          ? "is-settled"
          : flight === "landed"
            ? "is-landed"
            : "is-held"
  // Portrait crop: lock to the moon side while the balloon climbs or rests there.
  const chaseCrop = phone && !mirror && (climbing || flight === "settled")
  const slice = chaseCrop ? "xMaxYMid slice" : "xMidYMid slice"

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    const sync = () => setReduceMotion(media.matches)
    sync()
    media.addEventListener("change", sync)
    return () => media.removeEventListener("change", sync)
  }, [])

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)")
    const sync = () => setPhone(media.matches)
    sync()
    media.addEventListener("change", sync)
    return () => media.removeEventListener("change", sync)
  }, [])

  useEffect(() => {
    const root = rootRef.current
    if (!root || parallax === "off") return

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const coarse = window.matchMedia("(pointer: coarse)").matches
    if (reduce) return

    const useScroll = parallax === "scroll+pointer"
    const usePointer = !coarse && (parallax === "pointer" || parallax === "scroll+pointer")
    let visible = true
    let scrollQueued = false

    const applyTransforms = () => {
      if (!visible) return
      const sx = mouse.current.x * MOUSE_MAX
      const sy = mouse.current.y * MOUSE_MAX * 0.65
      const sc = useScroll ? scroll.current * SCROLL_FACTOR : 0
      for (let i = 0; i < SPEEDS.length; i += 1) {
        const el = layerRefs.current[i]
        if (!el) continue
        const speed = SPEEDS[i] ?? 0
        const tx = usePointer ? sx * speed : 0
        const ty = (usePointer ? sy * speed : 0) + sc * speed
        el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`
      }
    }

    const onMove = (event: MouseEvent) => {
      const rect = root.getBoundingClientRect()
      mouse.current.x = ((event.clientX - rect.left) / rect.width - 0.5) * 2
      mouse.current.y = ((event.clientY - rect.top) / rect.height - 0.5) * 2
    }

    const onScroll = () => {
      const rect = root.getBoundingClientRect()
      scroll.current = Math.max(0, -rect.top)
      if (!usePointer) {
        if (scrollQueued) return
        scrollQueued = true
        raf.current = window.requestAnimationFrame(() => {
          scrollQueued = false
          applyTransforms()
        })
      }
    }

    const tick = () => {
      applyTransforms()
      raf.current = window.requestAnimationFrame(tick)
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? true
        if (!visible && !usePointer) {
          window.cancelAnimationFrame(raf.current)
          scrollQueued = false
        }
      },
      { threshold: 0.02 },
    )
    observer.observe(root)

    if (usePointer) window.addEventListener("mousemove", onMove, { passive: true })
    if (useScroll) {
      onScroll()
      window.addEventListener("scroll", onScroll, { passive: true })
    }

    // Continuous rAF only when pointer parallax is live; scroll-only updates on scroll.
    if (usePointer) raf.current = window.requestAnimationFrame(tick)
    else applyTransforms()

    return () => {
      window.cancelAnimationFrame(raf.current)
      window.removeEventListener("mousemove", onMove)
      window.removeEventListener("scroll", onScroll)
      observer.disconnect()
    }
  }, [parallax])

  useEffect(() => {
    if (releaseSound.current) releaseSound.current.volume = volume
  }, [volume])

  useEffect(() => {
    if (flight === "rising" && !released.current) {
      released.current = true
      const audio = releaseSound.current
      if (soundOn && audio && volume > 0) {
        audio.currentTime = 0
        void audio.play().catch(() => undefined)
      }
    }
    if (flight === "idle") {
      released.current = false
      setDrift(0)
      steerKeys.current = { left: false, right: false }
      pointerSteer.current = 0
      pointerOrigin.current = null
    }
  }, [flight, soundOn, volume])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    // Fixed length so steering never restarts the one-shot climb.
    root.style.setProperty("--gift-climb-duration", "90s")
  }, [climbing])

  useEffect(() => {
    if (!climbing || reduceMotion) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
        steerKeys.current.left = true
        event.preventDefault()
      }
      if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
        steerKeys.current.right = true
        event.preventDefault()
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") steerKeys.current.left = false
      if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") steerKeys.current.right = false
    }

    let frame = 0
    const tick = () => {
      const keyPush = (steerKeys.current.right ? 1 : 0) - (steerKeys.current.left ? 1 : 0)
      const push = keyPush !== 0 ? keyPush * 2.4 : pointerSteer.current
      const active = Math.abs(push) > 0.05
      setDrift((value) => {
        if (active) return Math.max(-85, Math.min(85, value + push))
        if (Math.abs(value) < 0.4) return 0
        return value * 0.92
      })
      frame = window.requestAnimationFrame(tick)
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    frame = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
    }
  }, [climbing, reduceMotion])

  function setLayer(index: number) {
    return (node: HTMLDivElement | null) => {
      layerRefs.current[index] = node
    }
  }

  function steerFromPointer(event: ReactPointerEvent<HTMLButtonElement>) {
    const coarse = window.matchMedia("(pointer: coarse)").matches
    if (coarse) {
      const rect = event.currentTarget.getBoundingClientRect()
      if (rect.width <= 0) {
        pointerSteer.current = 0
        return
      }
      const x = (event.clientX - rect.left) / rect.width
      // Map finger X across the hit box: left = -2.8, center = 0, right = 2.8.
      pointerSteer.current = Math.max(-2.8, Math.min(2.8, (x - 0.5) * 5.6))
      return
    }
    if (pointerOrigin.current == null) return
    const delta = event.clientX - pointerOrigin.current
    pointerSteer.current = Math.max(-2.8, Math.min(2.8, delta / 48))
  }

  function onSteerPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!climbing || reduceMotion) return
    pointerOrigin.current = event.clientX
    steerFromPointer(event)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onSteerPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (pointerOrigin.current == null) return
    steerFromPointer(event)
  }

  function onSteerPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    pointerOrigin.current = null
    pointerSteer.current = 0
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div
      ref={rootRef}
      className={`parallax-hero landing-scene ${mirror ? "is-receive" : ""} ${climbing ? "is-rising" : ""} ${flight === "settled" ? "is-settled" : ""} ${className}`.trim()}
    >
      <audio ref={releaseSound} src="/sounds/release.mp3" preload="none" />
      <div className="scene-chase">
      <Layer index={0} setLayer={setLayer} z={1}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#090d16" />
              <stop offset="55%" stopColor="#121c33" />
              <stop offset="100%" stopColor="#1b2845" />
            </linearGradient>
          </defs>
          <rect width="960" height="640" fill={`url(#${uid}-sky)`} />
          {STARS.map((star, index) => (
            <circle
              key={index}
              className="parallax-star"
              cx={star.cx}
              cy={star.cy}
              r={star.r}
              fill="#e8f0ff"
              style={{ animationDelay: `${star.delay}s` }}
            />
          ))}
        </svg>
      </Layer>

      <Layer index={1} setLayer={setLayer} z={2}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-moon-glow`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e8f0ff" stopOpacity="0.55" />
              <stop offset="45%" stopColor="#b8c8e8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#1b2845" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${uid}-moon-face`} cx="38%" cy="36%" r="62%">
              <stop offset="0%" stopColor="#f5f8ff" />
              <stop offset="55%" stopColor="#d5dff2" />
              <stop offset="100%" stopColor="#aebcd8" />
            </radialGradient>
          </defs>
          <circle cx={moonCx} cy="112" r="210" fill={`url(#${uid}-moon-glow)`} />
          <circle cx={moonCx} cy="112" r="118" fill={`url(#${uid}-moon-face)`} />
          <circle cx={moonCx + 32} cy="88" r="26" fill="#c4d0e8" opacity="0.35" />
          <circle cx={moonCx - 40} cy="130" r="16" fill="#c4d0e8" opacity="0.22" />
          <circle cx={moonCx - 10} cy="152" r="10" fill="#c4d0e8" opacity="0.18" />
        </svg>
      </Layer>

      <Layer index={2} setLayer={setLayer} z={3} className="is-blur">
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-far`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2c3f5c" />
              <stop offset="35%" stopColor="#314862" />
              <stop offset="100%" stopColor="#1b2845" />
            </linearGradient>
          </defs>
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            {/* Solid far peaks: sky-washed fill; extend past 0/960 for mirrored receive. */}
            <path
              d="M-80 250 L80 120 L150 200 L230 90 L310 180 L390 110 L470 200 L550 150 L640 245 L720 255 L820 250 L900 235 L960 240 L1040 245 L1040 640 L-80 640 Z"
              fill={`url(#${uid}-far)`}
            />
            {/* Snow caps seated on real crest highs: ~230/90, ~390/110, ~80/120 */}
            <path
              d="M200 108 L230 90 L262 112"
              fill="none"
              stroke="#c9d6ef"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.32"
            />
            <path
              d="M360 128 L390 110 L418 130"
              fill="none"
              stroke="#c9d6ef"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.26"
            />
            <path
              d="M58 136 L80 120 L104 138"
              fill="none"
              stroke="#c9d6ef"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.22"
            />
          </g>
        </svg>
      </Layer>

      <Layer index={3} setLayer={setLayer} z={4} className="is-blur">
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-mid`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#243552" />
              <stop offset="45%" stopColor="#1f2f4a" />
              <stop offset="100%" stopColor="#121c33" />
            </linearGradient>
          </defs>
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            {/* Mid ridge: a bit lower and less bulbous. */}
            <path
              d="M-80 325 L70 210 L150 248 L210 178 L300 238 L360 205 L440 248 L520 228 L590 262 L660 248 L740 288 L820 270 L900 300 L960 308 L1040 312 L1040 640 L-80 640 Z"
              fill={`url(#${uid}-mid)`}
            />
            {/* Caps on mid crests: ~210/178, ~360/205, ~660/248 */}
            <path
              d="M180 194 L210 178 L242 198"
              fill="none"
              stroke="#e8f0ff"
              strokeWidth="3.5"
              strokeLinecap="round"
              opacity="0.4"
            />
            <path
              d="M334 220 L360 205 L388 224"
              fill="none"
              stroke="#e8f0ff"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.32"
            />
            <path
              d="M632 262 L660 248 L688 266"
              fill="none"
              stroke="#e8f0ff"
              strokeWidth="3.2"
              strokeLinecap="round"
              opacity="0.28"
            />
          </g>
        </svg>
      </Layer>

      <Layer index={4} setLayer={setLayer} z={5}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-valley`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#324560" />
              <stop offset="100%" stopColor="#7a91b0" />
            </linearGradient>
          </defs>
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            {/* Mask lives in the same mirrored space as the hill so the cut stays aligned. */}
            <defs>
              <mask
                id={`${uid}-river-cut`}
                maskUnits="userSpaceOnUse"
                x="-80"
                y="0"
                width="1120"
                height="640"
              >
                <rect x="-80" y="0" width="1120" height="640" fill="#fff" />
                <path d={nearHillPath} fill="#000" />
              </mask>
            </defs>
            <path
              d="M-80 420 C90 370 170 400 250 385 C340 368 410 410 490 390 C560 372 610 355 670 345 C730 335 790 350 860 380 C910 400 940 420 1040 435 L1040 640 L-80 640 Z"
              fill={`url(#${uid}-valley)`}
            />
            {/* Far bank pines (bases north of the river / toward the mountains). */}
            <Pine x={30} y={332} h={20} pale shape="bushy" />
            <Pine x={70} y={340} h={28} pale shape="tall" />
            <Pine x={115} y={328} h={24} pale />
            <Pine x={160} y={345} h={32} pale shape="bushy" />
            <Pine x={210} y={335} h={22} pale shape="tall" />
            <Pine x={255} y={348} h={30} pale />
            <Pine x={305} y={338} h={26} pale shape="bushy" />
            <Pine x={355} y={350} h={20} pale />
            <Pine x={410} y={342} h={28} pale shape="tall" />
            <Pine x={460} y={330} h={22} pale />
            <Pine x={515} y={318} h={26} pale shape="bushy" />
            <Pine x={565} y={308} h={18} pale shape="tall" />
            <Pine x={615} y={298} h={22} pale />
            <Pine x={660} y={288} h={16} pale shape="bushy" />
            <Pine x={880} y={355} h={24} pale />
            <Pine x={920} y={365} h={30} pale shape="tall" />
            {/* Opaque valley-floor meander; masked so the near hill hard-cuts the tip. */}
            <g mask={`url(#${uid}-river-cut)`}>
              <path
                className="parallax-river"
                d={riverPath}
                fill="none"
                stroke="#9eb4d0"
                strokeWidth="20"
                strokeLinecap="round"
              />
              <path
                d={riverPath}
                fill="none"
                stroke="#c5d4e8"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d={riverSheen}
                fill="none"
                stroke="#e8f0fc"
                strokeWidth="3"
                strokeLinecap="round"
                opacity="0.85"
              />
              <path
                d="M200 382 C275 368 325 402 405 388 C470 374 525 396 570 386 C615 379 670 377 720 376"
                fill="none"
                stroke="#d7e2f2"
                strokeWidth="1.8"
                strokeLinecap="round"
                opacity="0.55"
              />
            </g>
            {/* Mid apron over the buried river tip so the ridge hides it into the mountains. */}
            <path
              d="M560 335 L620 295 L700 305 L780 298 L850 325 L880 350 L820 358 L720 355 L640 360 L580 350 Z"
              fill="#1f2f4a"
              opacity="0.95"
            />
            {/* Near hill: paints over the masked river cut. */}
            <path d={nearHillPath} fill="#2f425a" />
            {/* Cooler mid-tone snow on the near hill (a step back from foreground white). */}
            <path
              d="M620 400 C670 365 720 348 780 345 C820 348 860 362 895 385"
              fill="none"
              stroke="#d5e2f4"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d="M700 352 C745 346 790 350 835 365"
              fill="none"
              stroke="#d5e2f4"
              strokeWidth="2.6"
              strokeLinecap="round"
              opacity="0.42"
            />
            <path
              d="M760 368 C790 360 820 365 848 378"
              fill="none"
              stroke="#c8d7ec"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.35"
            />
            {/* Near-bank / mid pines (bases south of the river; clear of the water). */}
            <Pine x={25} y={400} h={34} shape="tall" />
            <Pine x={55} y={418} h={26} shape="bushy" />
            <Pine x={95} y={405} h={42} />
            <Pine x={140} y={422} h={28} shape="tall" />
            <Pine x={180} y={408} h={48} shape="bushy" />
            <Pine x={225} y={425} h={22} />
            <Pine x={265} y={412} h={38} shape="tall" />
            <Pine x={310} y={428} h={30} shape="bushy" />
            <Pine x={350} y={405} h={44} />
            <Pine x={395} y={420} h={26} shape="tall" />
            <Pine x={440} y={410} h={36} shape="bushy" />
            <Pine x={485} y={425} h={24} />
            <Pine x={525} y={408} h={32} shape="tall" />
            <Pine x={565} y={402} h={28} />
            <Pine x={605} y={398} h={22} shape="bushy" />
            <Pine x={645} y={392} h={26} shape="tall" />
            <Pine x={680} y={388} h={18} />
            <Pine x={720} y={385} h={20} shape="bushy" />
            <Pine x={760} y={390} h={24} />
            <Pine x={845} y={415} h={40} shape="tall" />
            <Pine x={885} y={428} h={32} shape="bushy" />
            <Pine x={925} y={412} h={46} />
            <Pine x={80} y={435} h={16} shape="bushy" />
            <Pine x={250} y={438} h={18} />
            <Pine x={420} y={432} h={15} shape="tall" />
            <Pine x={560} y={418} h={16} shape="bushy" />
          </g>
        </svg>
      </Layer>

      <Layer index={5} setLayer={setLayer} z={6}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-ridge`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#d8e4f4" />
              <stop offset="55%" stopColor="#b8c8e0" />
              <stop offset="100%" stopColor="#8fa0bc" />
            </linearGradient>
            <linearGradient id={`${uid}-rock`} x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stopColor="#6a7d96" />
              <stop offset="55%" stopColor="#3e4f68" />
              <stop offset="100%" stopColor="#243348" />
            </linearGradient>
          </defs>
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            <path
              d="M-80 520 C80 470 160 500 260 485 C360 470 420 510 520 500 C600 492 660 520 740 535 C820 550 900 530 1040 545 L1040 640 L-80 640 Z"
              fill={`url(#${uid}-ridge)`}
            />
            <path
              d="M40 505 C140 480 240 500 340 488"
              fill="none"
              stroke="#f7fbff"
              strokeWidth="5"
              strokeLinecap="round"
              opacity="0.55"
            />
            {/* Bottom-left cliff outcrop / viewing ledge. */}
            <path
              d="M-30 640 L-20 520 C20 500 55 515 90 498 C130 480 155 505 175 520 C195 540 170 575 150 600 C130 625 80 640 40 640 Z"
              fill={`url(#${uid}-rock)`}
            />
            <path
              d="M-10 530 C30 512 70 522 105 508 C135 496 155 518 168 532"
              fill="none"
              stroke="#e8f0ff"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.4"
            />
            <path
              d="M20 560 C55 548 85 565 110 555"
              fill="none"
              stroke="#9eb0c8"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.35"
            />
            <path
              d="M5 600 C40 585 75 605 105 590"
              fill="none"
              stroke="#2a3a52"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.45"
            />
            <Rock x={48} y={575} w={36} h={22} />
            <Rock x={95} y={555} w={28} h={16} />
            <Rock x={18} y={610} w={42} h={18} />
            {/* Clear pale bank behind the fox so the silhouette reads */}
            <ellipse cx="230" cy="508" rx={88} ry={26} fill="#eef4fc" opacity="0.85" />
            {/* Ridge pines - bases on snow only, clear of the river corridor. */}
            <Pine x={310} y={528} h={78} shape="tall" />
            <Pine x={355} y={542} h={62} shape="bushy" />
            <Pine x={400} y={520} h={90} />
            <Pine x={455} y={538} h={58} shape="tall" />
            <Pine x={520} y={548} h={72} shape="bushy" />
            <Pine x={575} y={532} h={66} />
            <Pine x={780} y={555} h={84} shape="tall" />
            <Pine x={830} y={540} h={96} />
            <Pine x={885} y={550} h={74} shape="bushy" />
            <Pine x={340} y={555} h={44} pale shape="bushy" />
            <Pine x={500} y={560} h={40} pale shape="tall" />
            <Pine x={860} y={565} h={52} pale />
            {/* Camera-near pines rooted on the outcrop. */}
            <Pine x={42} y={595} h={155} shape="tall" />
            <Pine x={108} y={575} h={128} shape="bushy" />
            <FoxSilhouette />
          </g>
        </svg>
      </Layer>

      <Layer index={6} setLayer={setLayer} z={7} className="is-framing">
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice} aria-hidden="true">
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            {/* Clear near pine: trunk + stacked branch tiers (repoussoir), shifted in-frame. */}
            <g transform="translate(58 0)">
              <rect x="8" y="40" width="28" height="620" fill="#0a101c" />
              <rect x="14" y="80" width="14" height="560" fill="#121c30" />
              <path d="M22 20 L78 95 L55 95 L95 155 L60 155 L110 220 L58 220 L100 290 L52 290 L22 200 Z" fill="#0c1422" />
              <path d="M22 160 L70 230 L50 230 L88 295 L48 295 L22 250 Z" fill="#101828" />
              <path d="M22 250 L85 330 L58 330 L105 400 L55 400 L22 345 Z" fill="#0c1422" />
              <path d="M22 340 L75 415 L52 415 L92 475 L48 475 L22 420 Z" fill="#101828" />
              <path d="M22 450 L68 515 L50 515 L82 565 L46 565 L22 520 Z" fill="#0c1422" />
              {/* Extra outer tiers so more branch mass reads inside the frame. */}
              <path d="M58 220 L125 275 L95 275 L140 335 L90 335 L58 290 Z" fill="#0c1422" />
              <path d="M55 400 L130 455 L98 455 L148 515 L92 515 L55 470 Z" fill="#101828" />
              {/* Needle ticks on outer branch tips */}
              <path
                d="M95 155 L112 148 M95 155 L110 162 M110 220 L128 212 M110 220 L126 228 M125 275 L142 268 M125 275 L140 282 M105 400 L122 392 M105 400 L120 408 M140 335 L158 328 M140 335 L156 342 M148 515 L166 508 M148 515 L164 522"
                fill="none"
                stroke="#1a2740"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path d="M18 55 L42 78 L30 78 Z" fill="#151f32" />
              <path d="M16 120 L48 148 L28 148 Z" fill="#151f32" />
            </g>
          </g>
        </svg>
      </Layer>

      {showParcel && pack ? (
        <div className="landing-flight-layer" aria-hidden={flight === "idle"}>
          <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice}>
            {flight === "idle" ? (
              <g className="landing-flight is-held">
                <GiftArtInline choice={pack} tag={tag} from={from} x={250} y={280} />
              </g>
            ) : (
              <g className={`landing-flight ${flightClass}`}>
                <g style={{ transform: `translate(${drift}px, 0)` }}>
                  <GiftArtInline choice={pack} tag={tag} from={from} x={300} y={250} />
                </g>
              </g>
            )}
          </svg>
          {climbing && !reduceMotion ? (
            <button
              className="sky-hit"
              type="button"
              aria-label="Steer the balloon left or right"
              onPointerDown={onSteerPointerDown}
              onPointerMove={onSteerPointerMove}
              onPointerUp={onSteerPointerUp}
              onPointerCancel={onSteerPointerUp}
            />
          ) : null}
        </div>
      ) : null}
      </div>
    </div>
  )
}

function Layer({
  index,
  setLayer,
  z,
  className = "",
  children,
}: {
  index: number
  setLayer: (index: number) => (node: HTMLDivElement | null) => void
  z: number
  className?: string
  children: ReactNode
}) {
  return (
    <div
      ref={setLayer(index)}
      className={`parallax-layer${className ? ` ${className}` : ""}`}
      style={{ zIndex: z }}
    >
      {children}
    </div>
  )
}

type PineShape = "mid" | "bushy" | "tall"

function Pine({
  x,
  y,
  h,
  pale = false,
  shape = "mid",
}: {
  x: number
  y: number
  h: number
  pale?: boolean
  shape?: PineShape
}) {
  const widthScale = shape === "bushy" ? 0.78 : shape === "tall" ? 0.38 : 0.55
  const w = h * widthScale
  const trunk = Math.max(2, h * (shape === "tall" ? 0.045 : 0.06))
  const trunkFill = pale ? "#3a4d66" : "#121c30"
  const bodyFill = pale ? "#4a6080" : "#1c2a42"
  const tipFill = pale ? "#5a7090" : "#24344f"

  if (shape === "bushy") {
    return (
      <g>
        <rect x={x - trunk / 2} y={y - h * 0.1} width={trunk} height={h * 0.12} fill={trunkFill} />
        <path
          d={`M${x} ${y - h * 0.92} L${x + w * 0.42} ${y - h * 0.55} L${x + w * 0.18} ${y - h * 0.55} L${x + w * 0.55} ${y - h * 0.22} L${x + w * 0.22} ${y - h * 0.22} L${x + w * 0.58} ${y - h * 0.02} L${x - w * 0.58} ${y - h * 0.02} L${x - w * 0.22} ${y - h * 0.22} L${x - w * 0.55} ${y - h * 0.22} L${x - w * 0.18} ${y - h * 0.55} L${x - w * 0.42} ${y - h * 0.55} Z`}
          fill={bodyFill}
        />
        <path
          d={`M${x} ${y - h} L${x + w * 0.28} ${y - h * 0.62} L${x - w * 0.28} ${y - h * 0.62} Z`}
          fill={tipFill}
        />
      </g>
    )
  }

  if (shape === "tall") {
    return (
      <g>
        <rect x={x - trunk / 2} y={y - h * 0.14} width={trunk} height={h * 0.16} fill={trunkFill} />
        <path
          d={`M${x} ${y - h} L${x + w * 0.55} ${y - h * 0.55} L${x + w * 0.22} ${y - h * 0.55} L${x + w * 0.48} ${y - h * 0.28} L${x + w * 0.18} ${y - h * 0.28} L${x + w * 0.42} ${y - h * 0.04} L${x - w * 0.42} ${y - h * 0.04} L${x - w * 0.18} ${y - h * 0.28} L${x - w * 0.48} ${y - h * 0.28} L${x - w * 0.22} ${y - h * 0.55} L${x - w * 0.55} ${y - h * 0.55} Z`}
          fill={bodyFill}
        />
        <path
          d={`M${x} ${y - h * 0.78} L${x + w * 0.32} ${y - h * 0.52} L${x - w * 0.32} ${y - h * 0.52} Z`}
          fill={tipFill}
        />
      </g>
    )
  }

  return (
    <g>
      <rect x={x - trunk / 2} y={y - h * 0.12} width={trunk} height={h * 0.14} fill={trunkFill} />
      <path
        d={`M${x} ${y - h} L${x + w / 2} ${y - h * 0.38} L${x + w * 0.2} ${y - h * 0.38} L${x + w * 0.48} ${y - h * 0.08} L${x - w * 0.48} ${y - h * 0.08} L${x - w * 0.2} ${y - h * 0.38} L${x - w / 2} ${y - h * 0.38} Z`}
        fill={bodyFill}
      />
      <path
        d={`M${x} ${y - h * 0.72} L${x + w * 0.38} ${y - h * 0.42} L${x - w * 0.38} ${y - h * 0.42} Z`}
        fill={tipFill}
      />
    </g>
  )
}

function Rock({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y} rx={w / 2} ry={h / 2} fill="#3a4d66" />
      <path
        d={`M${x - w * 0.35} ${y - h * 0.15} C${x - w * 0.1} ${y - h * 0.45} ${x + w * 0.2} ${y - h * 0.35} ${x + w * 0.4} ${y - h * 0.05}`}
        fill="none"
        stroke="#d8e4f4"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.35"
      />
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
  crystal: boolean
}

function buildFlakes(count: number): Flake[] {
  return Array.from({ length: count }, (_, index) => {
    const seed = (index * 47) % 97
    const depth: Flake["depth"] = index % 3 === 0 ? "near" : index % 2 === 0 ? "mid" : "far"
    const size = depth === "near" ? 10 + (seed % 10) : depth === "mid" ? 4.5 + (seed % 5) : 1.4 + (seed % 4) * 0.4
    // ~1/3 of near flakes get a simple 6-arm asterisk; rest stay soft circles.
    const crystal = depth === "near" && index % 9 === 0
    return {
      left: (index * 4.7) % 100,
      delay: (seed % 40) * 0.3,
      size,
      duration: depth === "near" ? 7 + (seed % 5) : depth === "mid" ? 12 + (seed % 7) : 18 + (seed % 10),
      depth,
      sway: depth === "near" ? 1 : depth === "mid" ? 0.6 : 0.2,
      crystal,
    }
  })
}

const FLAKES_DESKTOP = buildFlakes(150)
const FLAKES_MOBILE = buildFlakes(18)

export function Snow() {
  const snowRef = useRef<HTMLDivElement>(null)
  const [flakes, setFlakes] = useState(FLAKES_DESKTOP)
  const [reduceMotion, setReduceMotion] = useState(false)
  const [lightSnow, setLightSnow] = useState(false)

  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)")
    const narrow = window.matchMedia("(max-width: 640px)")
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    const sync = () => {
      const light = coarse.matches || narrow.matches
      setReduceMotion(reduce.matches)
      setLightSnow(light)
      setFlakes(light ? FLAKES_MOBILE : FLAKES_DESKTOP)
    }
    sync()
    coarse.addEventListener("change", sync)
    narrow.addEventListener("change", sync)
    reduce.addEventListener("change", sync)
    return () => {
      coarse.removeEventListener("change", sync)
      narrow.removeEventListener("change", sync)
      reduce.removeEventListener("change", sync)
    }
  }, [])

  useEffect(() => {
    // Skip the perpetual wind loop on phones; CSS snow still drifts with a fixed --wind.
    if (reduceMotion || lightSnow) {
      document.documentElement.style.setProperty("--wind", "0.35")
      return () => document.documentElement.style.removeProperty("--wind")
    }
    const root = document.documentElement
    const target = snowRef.current
    let cancelled = false
    let sign = 1
    let gust = 0
    let frame = 0
    let visible = true

    const tick = () => {
      if (cancelled) return
      if (visible) {
        gust = Math.max(0, gust - 0.04)
        if (Math.random() < 0.012) gust = 0.55 + Math.random() * 0.45
        const swing = Math.sin(Date.now() / 4200) * 0.85
        const wind = (swing + sign * gust) * (Math.abs(swing) > 0.92 && Math.random() < 0.08 ? -1 : 1)
        if (Math.abs(swing) > 0.98) sign = swing >= 0 ? 1 : -1
        root.style.setProperty("--wind", wind.toFixed(3))
      }
      frame = window.requestAnimationFrame(tick)
    }

    const observer =
      target &&
      new IntersectionObserver(
        ([entry]) => {
          visible = entry?.isIntersecting ?? true
        },
        { threshold: 0.02 },
      )
    if (target && observer) observer.observe(target)

    frame = window.requestAnimationFrame(tick)
    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
      observer?.disconnect()
      root.style.removeProperty("--wind")
    }
  }, [reduceMotion, lightSnow])

  return (
    <div ref={snowRef} className="snow" aria-hidden="true">
      {flakes.map((flake, index) =>
        flake.crystal ? (
          <span
            key={index}
            className={`flake is-${flake.depth} is-crystal`}
            style={{
              left: `${flake.left}%`,
              animationDelay: `${flake.delay}s`,
              animationDuration: `${flake.duration}s`,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              ["--sway" as string]: String(flake.sway),
            }}
          >
            <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
              <g stroke="rgba(246,241,231,0.95)" strokeWidth="1.6" strokeLinecap="round" fill="none">
                <path d="M12 2v20M2 12h20M5.5 5.5l13 13M18.5 5.5l-13 13" />
              </g>
            </svg>
          </span>
        ) : (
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
        ),
      )}
    </div>
  )
}

function FoxSilhouette() {
  // Straighter sitting fox, alert, facing slightly right (toward river / moon on send).
  return (
    <g className="parallax-fox" transform="translate(198 418)">
      <ellipse cx="36" cy="92" rx="26" ry="9" fill="#dfe8f6" opacity="0.5" />
      {/* Body upright on haunches */}
      <path
        d="M22 88 C18 70 20 52 28 40 C34 32 44 30 52 36 C60 42 64 56 60 72 C56 84 46 92 34 94 C28 94 24 92 22 88 Z"
        fill="#1a2438"
      />
      {/* Head higher on the shoulders */}
      <path
        d="M30 42 C28 30 32 20 42 16 C50 14 58 18 60 28 C62 36 56 44 48 46 C40 48 32 46 30 42 Z"
        fill="#1a2438"
      />
      <path d="M34 22 L28 4 L42 18 Z" fill="#1a2438" />
      <path d="M52 18 L62 2 L48 20 Z" fill="#1a2438" />
      <path d="M30 8 L34 18" fill="none" stroke="#e8f0ff" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
      <path d="M58 6 L52 18" fill="none" stroke="#e8f0ff" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
      <ellipse cx="40" cy="28" rx="2.6" ry="2" fill="#c9d6ef" opacity="0.4" />
      <path
        d="M48 30 C54 26 62 30 64 38"
        fill="none"
        stroke="#e8f0ff"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.45"
      />
      {/* Tail sweeping back, not curled into a sleep pile */}
      <path
        d="M24 78 C8 82 -8 72 -12 54 C-14 44 -4 42 4 50 C12 58 18 68 26 76 Z"
        fill="#1a2438"
      />
      <path
        d="M-10 58 C-16 50 -4 42 4 48"
        fill="none"
        stroke="#e8f0ff"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.4"
      />
      {/* Vertical legs under the body */}
      <path d="M30 78 L28 96 L34 96 L36 80 Z" fill="#1a2438" />
      <path d="M42 76 L44 96 L50 96 L48 78 Z" fill="#1a2438" />
    </g>
  )
}
