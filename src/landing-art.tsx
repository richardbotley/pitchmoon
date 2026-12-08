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
  const moonSound = useRef<HTMLAudioElement | null>(null)
  const easeSound = useRef<HTMLAudioElement | null>(null)
  const foxSound = useRef<HTMLAudioElement | null>(null)
  const released = useRef(false)
  const steerKeys = useRef({ left: false, right: false })
  const pointerSteer = useRef(0)
  const pointerOrigin = useRef<number | null>(null)
  const steerPointerStart = useRef<{ x: number; y: number } | null>(null)
  const [drift, setDrift] = useState(0)
  const [reduceMotion, setReduceMotion] = useState(false)
  const [phone, setPhone] = useState(false)
  const [foxWagToken, setFoxWagToken] = useState(0)
  const uid = variant === "receive" ? "recv" : "send"
  const moonCx = variant === "receive" ? 200 : 760
  const mirror = variant === "receive"
  // Shared by the river mask and the near-hill fill so the hard cut stays locked.
  const nearHillPath =
    "M520 460 C585 400 650 348 730 340 C800 345 850 372 900 400 C945 422 985 432 1040 438 L1040 520 L500 520 C510 490 520 470 520 460 Z"
  // Frozen ribbon ends under the near-hill body (not past the right flank).
  const riverRibbon =
    "M-55 368 C45 352 110 392 195 374 C270 358 315 400 400 380 C475 362 530 390 575 378 C610 382 640 388 680 392 L700 396 L700 412 C660 408 620 402 575 398 C530 412 475 384 400 402 C315 422 270 380 195 396 C110 414 45 374 -55 388 Z"
  const riverCenter =
    "M-50 378 C50 362 115 400 198 384 C272 370 318 408 402 392 C476 376 532 398 575 388 C612 390 645 394 685 400"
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
  // Receive is mirrored, so the moon still lands on the right after transform.
  // Crop during settled/descending so mobile unwrap shows it.
  const chaseCrop =
    phone &&
    ((!mirror && (climbing || flight === "settled")) ||
      (mirror && (flight === "settled" || flight === "descending")))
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
    if (moonSound.current) moonSound.current.volume = volume
    if (easeSound.current) easeSound.current.volume = volume
    if (foxSound.current) foxSound.current.volume = volume
  }, [volume])

  function playCue(audio: HTMLAudioElement | null) {
    if (!soundOn || volume <= 0 || !audio) return
    audio.currentTime = 0
    void audio.play().catch(() => undefined)
  }

  function cueMoon() {
    playCue(moonSound.current)
  }

  function cueFox() {
    playCue(foxSound.current)
    setFoxWagToken((token) => token + 1)
  }

  useEffect(() => {
    if (flight === "rising" && !released.current) {
      released.current = true
      playCue(releaseSound.current)
    }
    if (flight === "idle") {
      released.current = false
      setDrift(0)
      steerKeys.current = { left: false, right: false }
      pointerSteer.current = 0
      pointerOrigin.current = null
      steerPointerStart.current = null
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
    steerPointerStart.current = { x: event.clientX, y: event.clientY }
    steerFromPointer(event)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onSteerPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (pointerOrigin.current == null) return
    steerFromPointer(event)
  }

  function onSteerPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const start = steerPointerStart.current
    if (start) {
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      // Short tap (not a steer drag) plays the balloon ease cue.
      if (dx * dx + dy * dy < 100) playCue(easeSound.current)
    }
    pointerOrigin.current = null
    pointerSteer.current = 0
    steerPointerStart.current = null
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
      <audio ref={moonSound} src="/sounds/moon.mp3" preload="none" />
      <audio ref={easeSound} src="/sounds/ease.mp3" preload="none" />
      <audio ref={foxSound} src="/sounds/young-magical-fox.mp3" preload="none" />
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
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice}>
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
          <circle cx={moonCx} cy="112" r="210" fill={`url(#${uid}-moon-glow)`} aria-hidden="true" />
          <g
            className="landing-moon"
            role="button"
            tabIndex={0}
            aria-label="Moon. Click to hear a soft chime."
            onClick={cueMoon}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault()
                cueMoon()
              }
            }}
          >
            <circle cx={moonCx} cy="112" r="118" fill={`url(#${uid}-moon-face)`} />
            <circle cx={moonCx + 32} cy="88" r="26" fill="#c4d0e8" opacity="0.35" />
            <circle cx={moonCx - 40} cy="130" r="16" fill="#c4d0e8" opacity="0.22" />
            <circle cx={moonCx - 10} cy="152" r="10" fill="#c4d0e8" opacity="0.18" />
          </g>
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
            {/* Snow wedges: tip + base on ridge edges. Peaks ~80/120, 230/90, 390/110, 550/150 (moon-side). */}
            <path d="M46 148 L80 120 L105 148 Z" fill="#e4ecf6" opacity="0.55" />
            <path d="M205 124 L230 90 L260 124 Z" fill="#eef3fb" opacity="0.7" />
            <path d="M217 108 L230 90 L246 108 Z" fill="#f7fbff" opacity="0.5" />
            <path d="M351 144 L390 110 L420 144 Z" fill="#e8f0f8" opacity="0.62" />
            <path d="M505 178 L550 150 L577 178 Z" fill="#e8f0f8" opacity="0.58" />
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
            {/* Filled snow wedges on mid crests: ~210/178, ~360/205, ~660/248 */}
            <path d="M186 206 L210 178 L252 206 Z" fill="#e8f0ff" opacity="0.48" />
            <path d="M316 229 L360 205 L405 229 Z" fill="#dfe8f6" opacity="0.4" />
            <path d="M640 252 L660 248 L678 257 Z" fill="#dfe8f6" opacity="0.36" />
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
            {/* Far bank pines (bases north of the river / toward the mountains). ~45% smaller for depth. */}
            <Pine x={30} y={332} h={11} pale shape="bushy" />
            <Pine x={70} y={340} h={15} pale shape="tall" />
            <Pine x={115} y={328} h={13} pale />
            <Pine x={160} y={345} h={18} pale shape="bushy" />
            <Pine x={210} y={335} h={12} pale shape="tall" />
            <Pine x={255} y={348} h={16} pale />
            <Pine x={305} y={338} h={14} pale shape="bushy" />
            <Pine x={355} y={350} h={11} pale />
            <Pine x={410} y={342} h={15} pale shape="tall" />
            <Pine x={460} y={330} h={12} pale />
            <Pine x={515} y={318} h={14} pale shape="bushy" />
            <Pine x={565} y={308} h={10} pale shape="tall" />
            <Pine x={615} y={298} h={12} pale />
            <Pine x={660} y={288} h={9} pale shape="bushy" />
            <Pine x={880} y={355} h={13} pale />
            <Pine x={920} y={365} h={16} pale shape="tall" />
            {/* Frozen ice ribbon; masked so the near hill hard-cuts the tip under the hill body. */}
            <g mask={`url(#${uid}-river-cut)`} className="parallax-river">
              <path d={riverRibbon} fill="#7a94b4" />
              <path
                d="M-50 372 C48 356 112 396 196 378 C272 362 316 402 401 384 C476 366 532 394 575 382 C612 386 645 392 685 398 L695 400 L695 408 C655 404 618 398 575 394 C530 408 475 378 400 396 C315 416 270 374 195 390 C110 408 45 368 -50 384 Z"
                fill="#a8bdd8"
              />
              <path
                d="M-45 376 C52 360 116 398 198 382 C274 368 320 406 402 390 C478 374 534 396 575 386 C610 388 642 392 678 398 L688 400 L688 404 C650 400 615 396 575 392 C530 404 476 380 400 394 C316 412 272 372 196 388 C112 404 48 364 -45 380 Z"
                fill="#c5d4e8"
              />
              <path
                d={riverCenter}
                fill="none"
                stroke="#e8f0fc"
                strokeWidth="2.4"
                strokeLinecap="round"
                opacity="0.7"
              />
              {/* Thin ice cracks in the channel */}
              <path
                d="M120 386 L145 378 M280 392 L305 384 M430 388 L455 380 M560 386 L580 392"
                fill="none"
                stroke="#6f86a8"
                strokeWidth="1.2"
                strokeLinecap="round"
                opacity="0.35"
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
            {/* Near-bank pines clear of water. */}
            <Pine x={25} y={400} h={34} shape="tall" />
            <Pine x={55} y={418} h={26} shape="bushy" />
            <Pine x={95} y={405} h={42} />
            <Pine x={140} y={422} h={28} shape="tall" />
            <Pine x={180} y={408} h={48} shape="bushy" />
            <Pine x={225} y={425} h={22} />
            <Pine x={265} y={412} h={38} shape="tall" />
            <Pine x={310} y={428} h={30} shape="bushy" />
            {/* Two trees right of the fox balloon; base was on the ice at y=405. */}
            <Pine x={350} y={442} h={44} />
            <Pine x={395} y={420} h={26} shape="tall" />
            <Pine x={440} y={410} h={36} shape="bushy" />
            <Pine x={485} y={425} h={24} />
            <Pine x={525} y={408} h={32} shape="tall" />
            <Pine x={555} y={418} h={22} shape="bushy" />
            <Pine x={80} y={435} h={16} shape="bushy" />
            <Pine x={250} y={438} h={18} />
            <Pine x={420} y={432} h={15} shape="tall" />
            {/* Near-hill flanks only: low on left approach and right base; open middle clear. */}
            {/* Base was on the ice at y=400; sit it south of the ribbon so the trunk clears the river. */}
            <Pine x={575} y={438} h={28} shape="tall" />
            <Pine x={600} y={412} h={22} shape="bushy" />
            <Pine x={625} y={405} h={30} />
            <Pine x={645} y={418} h={18} shape="bushy" />
            <Pine x={830} y={420} h={26} shape="tall" />
            <Pine x={855} y={428} h={32} shape="bushy" />
            <Pine x={880} y={435} h={24} />
            <Pine x={905} y={430} h={34} shape="tall" />
            <Pine x={925} y={440} h={22} shape="bushy" />
            <Pine x={945} y={445} h={28} />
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
            {!mirror ? <FoxSilhouette onClick={() => playCue(foxSound.current)} wagToken={foxWagToken} /> : null}
          </g>
        </svg>
      </Layer>

      <Layer index={6} setLayer={setLayer} z={7} className="is-framing">
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice} aria-hidden="true">
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            {/* Clear near pine: trunk + stacked branch tiers (repoussoir), shifted in-frame. */}
            <g transform="translate(48 0)">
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

      {climbing ? (
        <div className="landing-cues" aria-hidden="false">
          <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio={slice}>
            <g
              className="landing-cue landing-cue-moon"
              role="button"
              tabIndex={0}
              aria-label="Moon. Click to hear a soft chime."
              onClick={cueMoon}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault()
                  cueMoon()
                }
              }}
            >
              <circle cx={moonCx} cy="112" r="118" fill="transparent" />
            </g>
            {!mirror ? (
              <g
                className="landing-cue landing-cue-fox"
                transform="translate(188 432)"
                role="button"
                tabIndex={0}
                aria-label="Fox. Click to wag its tail."
                onClick={cueFox}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault()
                    cueFox()
                  }
                }}
              >
                <ellipse cx="42" cy="40" rx="56" ry="70" fill="transparent" />
              </g>
            ) : null}
          </svg>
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
    // Independent mixes so left / delay / duration / drift are not index-locked together.
    const mixA = (index * 67 + 13) % 97
    const mixB = (index * 41 + 29) % 89
    const mixC = (index * 53 + 7) % 83
    const depth: Flake["depth"] = index % 3 === 0 ? "near" : index % 2 === 0 ? "mid" : "far"
    const size =
      depth === "near" ? 10 + (mixA % 10) : depth === "mid" ? 4.5 + (mixB % 5) : 1.4 + (mixC % 4) * 0.4
    // Sparse crystals; offset off the circle lanes so they do not march beside a disc.
    const crystal = depth === "near" && index % 11 === 0
    const left =
      crystal
        ? (mixB * 1.13 + mixC * 0.71 + 19) % 100
        : (mixA * 1.03 + index * 2.3 + mixC * 0.17) % 100
    const delay = crystal ? (mixC % 53) * 0.41 + 1.2 : (mixA % 47) * 0.33 + (mixB % 9) * 0.07
    const duration =
      depth === "near"
        ? crystal
          ? 8.4 + (mixB % 9) * 0.55
          : 6.5 + (mixA % 8) * 0.45 + (mixC % 5) * 0.12
        : depth === "mid"
          ? 11 + (mixB % 9) * 0.55
          : 16 + (mixC % 12) * 0.5
    // Horizontal path scale; crystals get a different sway so they do not twin with discs.
    const sway = crystal ? 0.55 + (mixC % 10) * 0.12 : depth === "near" ? 0.75 + (mixB % 8) * 0.08 : depth === "mid" ? 0.45 + (mixA % 6) * 0.05 : 0.15 + (mixC % 4) * 0.04
    return {
      left,
      delay,
      size,
      duration,
      depth,
      sway,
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
              ["--drift" as string]: `${((index * 37) % 61) - 30}`,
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
              ["--drift" as string]: `${((index * 53) % 71) - 35}`,
            }}
          />
        ),
      )}
    </div>
  )
}

function FoxSilhouette({ onClick, wagToken = 0 }: { onClick?: () => void; wagToken?: number }) {
  // Upright alert fox facing away / slightly right (toward river / moon on send),
  // holding a berry balloon on a short gold string. Click to wag the tail.
  const [wagging, setWagging] = useState(false)
  const seenToken = useRef(0)

  const wag = () => {
    onClick?.()
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    setWagging(false)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setWagging(true))
    })
  }

  useEffect(() => {
    if (wagToken <= 0 || wagToken === seenToken.current) return
    seenToken.current = wagToken
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    setWagging(false)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setWagging(true))
    })
  }, [wagToken])

  return (
    <g
      className={`landing-fox${wagging ? " is-wagging" : ""}`}
      transform="translate(188 432)"
      role="button"
      tabIndex={0}
      aria-label="Fox. Click to wag its tail."
      onClick={wag}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          wag()
        }
      }}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget && (event.target as Element).classList.contains("fox-tail")) {
          setWagging(false)
        }
      }}
    >
      <ellipse cx="42" cy="78" rx="28" ry="10" fill="#dfe8f6" opacity="0.5" />
      {/* Berry balloon above/ahead of the fox (toward river / moon); ~3.5x prior size. */}
      <circle cx="68" cy="-24" r="38" fill="#8d3a45" />
      <circle cx="54" cy="-36" r="11" fill="#f6f1e7" opacity="0.38" />
      <path
        d="M68 14 C66 26 60 40 54 52"
        fill="none"
        stroke="#c6a15b"
        strokeWidth="0.8"
        strokeLinecap="round"
        opacity="0.3"
      />
      <path
        d="M28 72 C18 58 16 40 24 28 C28 22 34 20 40 24 C46 18 54 18 58 26 C66 30 70 42 66 56 C62 68 52 76 40 78 C34 78 30 76 28 72 Z"
        fill="#1a2438"
      />
      {/* Ears: tip + bases; pale rims sit on the medial (inner) edge of each triangle. */}
      <path d="M24 28 L18 12 L32 24 Z" fill="#1a2438" />
      <path d="M54 26 L62 10 L48 24 Z" fill="#1a2438" />
      <path
        d="M20.1 13.8 L28.5 21"
        fill="none"
        stroke="#e8f0ff"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M59.9 12.1 L51.5 20.5"
        fill="none"
        stroke="#e8f0ff"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.55"
      />
      <g className="fox-tail">
        <path
          d="M26 70 C8 78 -6 70 -10 52 C-12 42 -2 40 6 48 C14 56 20 64 28 70 Z"
          fill="#1a2438"
        />
        <path
          d="M-8 54 C-14 48 -4 40 2 46"
          fill="none"
          stroke="#e8f0ff"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.4"
        />
      </g>
      <path d="M48 56 L58 72 L52 74 L44 62 Z" fill="#1a2438" />
      <path d="M34 58 L30 76 L36 76 L40 60 Z" fill="#1a2438" />
    </g>
  )
}
