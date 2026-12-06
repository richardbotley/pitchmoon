import { useEffect, useRef, type ReactNode } from "react"

export type ParallaxMode = "scroll+pointer" | "pointer" | "off"

type LandingSceneProps = {
  variant?: "send" | "receive"
  parallax?: ParallaxMode
  className?: string
}

const SPEEDS = [0, 0.05, 0.15, 0.3, 0.5, 0.8, 1.1] as const
const MOUSE_MAX = 28
const SCROLL_FACTOR = 0.22

const STARS: Array<{ cx: number; cy: number; r: number; delay: number }> = [
  { cx: 48, cy: 72, r: 1.2, delay: 0 },
  { cx: 110, cy: 130, r: 0.9, delay: 0.4 },
  { cx: 180, cy: 48, r: 1.1, delay: 1.1 },
  { cx: 250, cy: 110, r: 0.8, delay: 0.7 },
  { cx: 320, cy: 36, r: 1.3, delay: 1.6 },
  { cx: 390, cy: 96, r: 0.7, delay: 0.2 },
  { cx: 460, cy: 58, r: 1, delay: 2.1 },
  { cx: 70, cy: 190, r: 0.8, delay: 1.4 },
  { cx: 210, cy: 170, r: 0.9, delay: 0.9 },
  { cx: 540, cy: 42, r: 0.8, delay: 1.8 },
  { cx: 610, cy: 88, r: 1.1, delay: 0.5 },
  { cx: 680, cy: 34, r: 0.7, delay: 2.4 },
  { cx: 860, cy: 64, r: 1, delay: 1.2 },
  { cx: 900, cy: 140, r: 0.9, delay: 0.3 },
  { cx: 820, cy: 180, r: 0.8, delay: 1.9 },
]

export function LandingArt(props: LandingSceneProps = {}) {
  return <LandingScene {...props} />
}

export function LandingScene({
  variant = "send",
  parallax = "pointer",
  className = "",
}: LandingSceneProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const layerRefs = useRef<Array<HTMLDivElement | null>>([])
  const mouse = useRef({ x: 0, y: 0 })
  const scroll = useRef(0)
  const raf = useRef(0)
  const uid = variant === "receive" ? "recv" : "send"
  const moonCx = variant === "receive" ? 200 : 760
  const mirror = variant === "receive"

  useEffect(() => {
    const root = rootRef.current
    if (!root || parallax === "off") return

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const coarse = window.matchMedia("(pointer: coarse)").matches
    if (reduce) return

    const useScroll = parallax === "scroll+pointer"
    const usePointer = !coarse && (parallax === "pointer" || parallax === "scroll+pointer")

    const onMove = (event: MouseEvent) => {
      const rect = root.getBoundingClientRect()
      mouse.current.x = ((event.clientX - rect.left) / rect.width - 0.5) * 2
      mouse.current.y = ((event.clientY - rect.top) / rect.height - 0.5) * 2
    }

    const onScroll = () => {
      const rect = root.getBoundingClientRect()
      // How far the hero has scrolled up: 0 at top, positive as it leaves.
      scroll.current = Math.max(0, -rect.top)
    }

    const tick = () => {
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
      raf.current = window.requestAnimationFrame(tick)
    }

    if (usePointer) window.addEventListener("mousemove", onMove, { passive: true })
    if (useScroll) {
      onScroll()
      window.addEventListener("scroll", onScroll, { passive: true })
    }
    raf.current = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(raf.current)
      window.removeEventListener("mousemove", onMove)
      window.removeEventListener("scroll", onScroll)
    }
  }, [parallax])

  function setLayer(index: number) {
    return (node: HTMLDivElement | null) => {
      layerRefs.current[index] = node
    }
  }

  return (
    <div
      ref={rootRef}
      className={`parallax-hero landing-scene ${mirror ? "is-receive" : ""} ${className}`.trim()}
    >
      <Layer index={0} setLayer={setLayer} z={1}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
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
              fill="#dce6f8"
              style={{ animationDelay: `${star.delay}s` }}
            />
          ))}
        </svg>
      </Layer>

      <Layer index={1} setLayer={setLayer} z={2}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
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
          <circle cx={moonCx} cy="132" r="210" fill={`url(#${uid}-moon-glow)`} />
          <circle cx={moonCx} cy="132" r="118" fill={`url(#${uid}-moon-face)`} />
          <circle cx={moonCx + 32} cy="108" r="26" fill="#c4d0e8" opacity="0.35" />
          <circle cx={moonCx - 40} cy="150" r="16" fill="#c4d0e8" opacity="0.22" />
          <circle cx={moonCx - 10} cy="172" r="10" fill="#c4d0e8" opacity="0.18" />
        </svg>
      </Layer>

      <Layer index={2} setLayer={setLayer} z={3}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            <path
              d="M0 250 L80 120 L150 200 L230 90 L310 180 L390 110 L470 200 L550 150 L640 230 L720 190 L820 250 L900 210 L960 240 L960 640 L0 640 Z"
              fill="#2a3a58"
              opacity="0.55"
            />
            <path
              d="M560 210 L640 165 L700 205"
              fill="none"
              stroke="#c9d6ef"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.28"
            />
            <path
              d="M780 225 L850 195 L910 230"
              fill="none"
              stroke="#c9d6ef"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.22"
            />
          </g>
        </svg>
      </Layer>

      <Layer index={3} setLayer={setLayer} z={4}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-mid`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1a2740" />
              <stop offset="70%" stopColor="#243552" />
              <stop offset="100%" stopColor="#2f4466" />
            </linearGradient>
          </defs>
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            <path
              d="M0 310 L70 180 L140 260 L210 140 L290 250 L360 170 L430 260 L500 200 L560 280 L620 230 L680 300 L740 250 L800 310 L880 270 L960 300 L960 640 L0 640 Z"
              fill={`url(#${uid}-mid)`}
            />
            {/* Central V valley opening toward the moon */}
            <path
              d="M480 300 L560 220 L640 290 L720 240 L800 300"
              fill="none"
              stroke="#090d16"
              strokeWidth="0"
            />
            <path
              d="M620 235 L700 195 L760 245"
              fill="none"
              stroke="#e8f0ff"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.38"
            />
            <path
              d="M780 265 L850 230 L920 275"
              fill="none"
              stroke="#e8f0ff"
              strokeWidth="3.5"
              strokeLinecap="round"
              opacity="0.3"
            />
            <path
              d="M200 175 L260 145 L310 190"
              fill="none"
              stroke="#e8f0ff"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.22"
            />
          </g>
        </svg>
      </Layer>

      <Layer index={4} setLayer={setLayer} z={5}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-valley`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3d516e" />
              <stop offset="100%" stopColor="#8fa4c2" />
            </linearGradient>
            <linearGradient id={`${uid}-river`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#9eb6d8" stopOpacity="0.35" />
              <stop offset="45%" stopColor="#e8f0ff" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#b8cce8" stopOpacity="0.55" />
            </linearGradient>
          </defs>
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            <path
              d="M0 420 C90 370 170 400 250 385 C340 368 410 410 490 390 C560 372 610 340 670 310 C730 280 790 330 860 370 C910 400 940 420 960 430 L960 640 L0 640 Z"
              fill={`url(#${uid}-valley)`}
            />
            {/* River: mid-left → center → vanish into mountains under the moon (not into the disc). */}
            <path
              className="parallax-river"
              d="M-48 352 C90 362 210 378 360 370 C460 364 520 355 580 330 C630 310 670 300 705 292"
              fill="none"
              stroke={`url(#${uid}-river)`}
              strokeWidth="15"
              strokeLinecap="round"
            />
            <path
              d="M-48 352 C90 362 210 378 360 370 C460 364 520 355 580 330 C630 310 670 300 705 292"
              fill="none"
              stroke="#f4f8ff"
              strokeWidth="3.5"
              strokeLinecap="round"
              opacity="0.4"
            />
            <path
              d="M640 308 C670 300 690 296 705 292"
              fill="none"
              stroke="#f4f8ff"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.2"
            />
            {/* Far / mid pines after the river so solid fills hide the water. */}
            <Pine x={20} y={378} h={22} pale />
            <Pine x={48} y={392} h={34} />
            <Pine x={78} y={400} h={20} pale />
            <Pine x={110} y={386} h={40} />
            <Pine x={145} y={402} h={26} pale />
            <Pine x={175} y={378} h={48} />
            <Pine x={210} y={395} h={30} />
            <Pine x={240} y={408} h={18} pale />
            <Pine x={268} y={382} h={44} />
            <Pine x={300} y={398} h={28} pale />
            <Pine x={330} y={372} h={50} />
            <Pine x={358} y={390} h={24} />
            <Pine x={390} y={368} h={38} pale />
            <Pine x={420} y={385} h={32} />
            <Pine x={450} y={400} h={20} pale />
            <Pine x={475} y={360} h={42} />
            <Pine x={505} y={378} h={26} />
            <Pine x={530} y={348} h={36} pale />
            <Pine x={555} y={365} h={22} />
            <Pine x={580} y={338} h={30} />
            <Pine x={605} y={352} h={18} pale />
            <Pine x={630} y={325} h={28} />
            <Pine x={655} y={340} h={20} pale />
            <Pine x={678} y={318} h={24} />
            <Pine x={850} y={405} h={36} />
            <Pine x={880} y={418} h={28} pale />
            <Pine x={910} y={400} h={44} />
            <Pine x={935} y={415} h={30} />
            <Pine x={70} y={420} h={16} pale />
            <Pine x={190} y={418} h={14} pale />
            <Pine x={340} y={415} h={16} pale />
            <Pine x={500} y={405} h={15} pale />
          </g>
        </svg>
      </Layer>

      <Layer index={5} setLayer={setLayer} z={6}>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-ridge`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#d8e4f4" />
              <stop offset="55%" stopColor="#b8c8e0" />
              <stop offset="100%" stopColor="#8fa0bc" />
            </linearGradient>
          </defs>
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            <path
              d="M0 520 C80 470 160 500 260 485 C360 470 420 510 520 500 C600 492 660 520 740 535 C820 550 900 530 960 540 L960 640 L0 640 Z"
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
            {/* Clear pale bank behind the fox so the silhouette reads */}
            <ellipse cx="210" cy="505" rx="95" ry="28" fill="#eef4fc" opacity="0.85" />
            {/* Near pines on the ridge layer (above the river) for scale + occlusion. */}
            <Pine x={35} y={535} h={110} />
            <Pine x={85} y={545} h={78} />
            <Pine x={125} y={530} h={95} />
            <Pine x={320} y={525} h={88} />
            <Pine x={370} y={540} h={72} />
            <Pine x={415} y={518} h={102} />
            <Pine x={470} y={538} h={68} />
            <Pine x={545} y={548} h={82} />
            <Pine x={600} y={535} h={74} />
            <Pine x={780} y={555} h={90} />
            <Pine x={830} y={540} h={108} />
            <Pine x={880} y={550} h={80} />
            <Pine x={55} y={560} h={58} pale />
            <Pine x={350} y={555} h={52} pale />
            <Pine x={520} y={560} h={48} pale />
            <Pine x={860} y={565} h={62} pale />
            <FoxSilhouette />
          </g>
        </svg>
      </Layer>

      <Layer index={6} setLayer={setLayer} z={7} blur>
        <svg className="parallax-svg" viewBox="0 0 960 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <g transform={mirror ? "translate(960 0) scale(-1 1)" : undefined}>
            <path d="M-20 0 L55 0 L48 640 L-20 640 Z" fill="#0a101c" opacity="0.92" />
            <path
              d="M48 80 C90 100 130 70 170 95 C210 120 160 150 120 145 C85 140 60 160 48 180 Z"
              fill="#0c1422"
              opacity="0.95"
            />
            <path
              d="M48 200 C110 210 150 180 200 210 C240 235 190 260 140 250 C95 242 65 265 48 290 Z"
              fill="#0c1422"
              opacity="0.9"
            />
            <path d="M20 0 L70 40 L55 0 Z" fill="#101828" />
            <path d="M30 120 L95 155 L55 125 Z" fill="#101828" opacity="0.85" />
          </g>
        </svg>
      </Layer>
    </div>
  )
}

function Layer({
  index,
  setLayer,
  z,
  blur,
  children,
}: {
  index: number
  setLayer: (index: number) => (node: HTMLDivElement | null) => void
  z: number
  blur?: boolean
  children: ReactNode
}) {
  return (
    <div
      ref={setLayer(index)}
      className={`parallax-layer${blur ? " is-blur" : ""}`}
      style={{ zIndex: z }}
    >
      {children}
    </div>
  )
}

function Pine({ x, y, h, pale = false }: { x: number; y: number; h: number; pale?: boolean }) {
  const w = h * 0.55
  const trunk = Math.max(2, h * 0.06)
  return (
    <g opacity={pale ? 0.5 : 0.9}>
      <rect x={x - trunk / 2} y={y - h * 0.12} width={trunk} height={h * 0.14} fill={pale ? "#2a3a52" : "#121c30"} />
      <path
        d={`M${x} ${y - h} L${x + w / 2} ${y - h * 0.38} L${x + w * 0.2} ${y - h * 0.38} L${x + w * 0.48} ${y - h * 0.08} L${x - w * 0.48} ${y - h * 0.08} L${x - w * 0.2} ${y - h * 0.38} L${x - w / 2} ${y - h * 0.38} Z`}
        fill={pale ? "#3a4d6a" : "#1c2a42"}
      />
      <path
        d={`M${x} ${y - h * 0.72} L${x + w * 0.38} ${y - h * 0.42} L${x - w * 0.38} ${y - h * 0.42} Z`}
        fill={pale ? "#455870" : "#24344f"}
        opacity="0.85"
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
}

const FLAKES: Flake[] = Array.from({ length: 150 }, (_, index) => {
  const seed = (index * 47) % 97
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

function FoxSilhouette() {
  // Upright alert fox facing slightly right (toward river / moon on send).
  return (
    <g className="parallax-fox" transform="translate(168 430)">
      <ellipse cx="42" cy="78" rx="28" ry="10" fill="#dfe8f6" opacity="0.5" />
      <path
        d="M28 72 C18 58 16 40 24 28 C28 22 34 20 40 24 C46 18 54 18 58 26 C66 30 70 42 66 56 C62 68 52 76 40 78 C34 78 30 76 28 72 Z"
        fill="#1a2438"
      />
      <path d="M24 28 L18 12 L32 24 Z" fill="#1a2438" />
      <path d="M54 26 L62 10 L48 24 Z" fill="#1a2438" />
      <path d="M20 14 L24 22" fill="none" stroke="#e8f0ff" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
      <path d="M58 12 L54 22" fill="none" stroke="#e8f0ff" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
      <ellipse cx="36" cy="40" rx="3" ry="2.2" fill="#c9d6ef" opacity="0.35" />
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
      <path
        d="M40 24 C48 20 58 28 62 38 C64 46 58 52 52 48"
        fill="none"
        stroke="#e8f0ff"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path d="M48 56 L58 72 L52 74 L44 62 Z" fill="#1a2438" />
      <path d="M34 58 L30 76 L36 76 L40 60 Z" fill="#1a2438" />
    </g>
  )
}
