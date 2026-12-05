import { useEffect, useRef, useState, type MouseEvent } from "react"
import { createRoot } from "react-dom/client"
import { ParcelScene } from "./parcel.tsx"
import { parsePackage } from "./server/package.ts"
import { Shell } from "./shell.tsx"
import type { GiftResponse } from "./types.ts"
import "./styles.css"

type Phase = "wrapped" | "opening" | "open"

function giftIdFromPath(): string {
  const parts = window.location.pathname.split("/").filter(Boolean)
  return parts[0] === "g" ? (parts[1] ?? "") : ""
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

function isNarrow(): boolean {
  return window.matchMedia("(max-width: 640px)").matches
}

function UnwrapPage() {
  const id = giftIdFromPath()
  const [gift, setGift] = useState<GiftResponse | null>(null)
  const [error, setError] = useState("")
  const [phase, setPhase] = useState<Phase>("wrapped")
  const [claimNote, setClaimNote] = useState("")
  const [soundOn, setSoundOn] = useState(false)
  const unwrapSound = useRef<HTMLAudioElement | null>(null)
  const riseSound = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    setSoundOn(window.localStorage.getItem("pitchmoon-sound") === "on")
  }, [])

  useEffect(() => {
    if (!id) {
      setError("This gift link does not match a saved gift.")
      return
    }
    let cancelled = false
    fetch(`/api/gifts/${id}`)
      .then(async (response) => {
        const body = (await response.json()) as GiftResponse & { error?: string }
        if (!response.ok) throw new Error(body.error || "This gift link does not match a saved gift.")
        if (!cancelled) setGift(body)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "This gift link does not match a saved gift.")
      })
    return () => {
      cancelled = true
    }
  }, [id])

  function toggleSound() {
    const next = !soundOn
    setSoundOn(next)
    window.localStorage.setItem("pitchmoon-sound", next ? "on" : "off")
  }

  function play(audio: HTMLAudioElement | null) {
    if (!soundOn || !audio) return
    audio.currentTime = 0
    void audio.play().catch(() => undefined)
  }

  function unwrap() {
    const reduce = prefersReducedMotion()
    const narrow = isNarrow()
    play(unwrapSound.current)
    if (reduce || narrow) {
      window.setTimeout(() => setPhase("open"), 400)
      return
    }
    setPhase("opening")
    window.setTimeout(() => play(riseSound.current), 280)
    window.setTimeout(() => setPhase("open"), 3500)
  }

  async function onClaim(event: MouseEvent<HTMLAnchorElement>) {
    if (!gift?.gift.deployUrl) return
    event.preventDefault()
    const target = gift.gift.deployUrl
    try {
      const response = await fetch(`/api/gifts/${gift.gift.id}/claim`, { method: "POST" })
      if (response.ok) {
        const body = (await response.json()) as GiftResponse
        setGift(body)
        setClaimNote("Claimed. Finish the deploy in the new tab.")
      }
    } catch {
      setClaimNote("The claim could not be saved. The deploy page is still opening.")
    }
    const opened = window.open(target, "_blank", "noopener,noreferrer")
    if (!opened) window.location.assign(target)
  }

  return (
    <Shell wide={phase === "open"}>
      <audio ref={unwrapSound} src="/sounds/moon-jingle.ogg" preload="none" />
      <audio ref={riseSound} src="/sounds/rise.ogg" preload="none" />
      <div className="sound-row">
        <button className="secondary" type="button" aria-pressed={soundOn} onClick={toggleSound}>
          {soundOn ? "Sound on" : "Sound off"}
        </button>
      </div>
      {!gift && !error ? <p className="quiet">Loading the gift.</p> : null}
      {error ? (
        <>
          <h1>This gift is not here</h1>
          <p className="alert" role="alert">
            {error}
          </p>
        </>
      ) : null}
      {gift ? (
        <>
          {phase !== "open" ? <p className="eyebrow">For {gift.gift.recipientName}</p> : null}
          {phase !== "open" ? (
            <>
              <h1>This is for you</h1>
              <p className="lede">A festive gift is waiting.</p>
              <ParcelScene choice={parsePackage(gift.gift.packageChoice, 1)} mode={phase === "opening" ? "float" : "still"} />
              <button className="primary" type="button" onClick={unwrap}>
                Unwrap
              </button>
            </>
          ) : (
            <Opened gift={gift} claimNote={claimNote} onClaim={onClaim} />
          )}
        </>
      ) : null}
    </Shell>
  )
}

function Opened({
  gift,
  claimNote,
  onClaim,
}: {
  gift: GiftResponse
  claimNote: string
  onClaim: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const ready = gift.gift.status === "ready" && gift.gift.businessName
  const hero = heroSrc(gift)
  const pack = parsePackage(gift.gift.packageChoice, 1)
  return (
    <div className="opened">
      <aside className={`gift-tag paper-${pack.paper} ribbon-${pack.ribbon}`}>
        <span className="gift-tag-string" aria-hidden="true" />
        <span className="gift-tag-hole" aria-hidden="true" />
        <p className="eyebrow">A note for you</p>
        <p className="note">{gift.gift.note}</p>
        {gift.gift.hasGiftCard ? <GiftCard id={gift.gift.id} label={gift.gift.giftCardLabel} /> : null}
      </aside>
      <div className="opened-site">
        <img className="idea-art" alt="" src={hero.src} onError={(event) => { if (hero.fallback) event.currentTarget.src = hero.fallback }} />
        {gift.gift.hero?.credit ? (
          <p className="quiet">
            {gift.gift.hero.creditHref ? (
              <a href={gift.gift.hero.creditHref} target="_blank" rel="noopener noreferrer">
                {gift.gift.hero.credit}
              </a>
            ) : (
              gift.gift.hero.credit
            )}
          </p>
        ) : null}
        <h1>{ready ? gift.gift.businessName : "A starter page"}</h1>
        {ready && gift.gift.tagline ? <p className="lede">{gift.gift.tagline}</p> : null}
        {gift.gift.status === "fallback" ? (
          <div className="fallback">
            <p>The personalised page did not finish in time. The starter page is below, with a few names.</p>
            <h2>Name ideas</h2>
            <ul className="name-list">
              {gift.gift.nameIdeas.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <h2>The page</h2>
        <p className="quiet">A live preview, hosted on Netlify.</p>
        <iframe className="frame" title="Preview of the site" src={`/preview/${gift.gift.id}`} />
        <section className="domain-ideas">
          <h2>Domain ideas</h2>
          <p className="quiet">Names that looked free when this gift was made. You can buy one on Netlify after you deploy, and Netlify checks the price and availability again at that moment.</p>
          {gift.gift.domains.length === 0 ? (
            <p>No free names looked right for this idea. Try a different word when you buy.</p>
          ) : (
            <ul className="domain-table">
              {gift.gift.domains.map((domain) => (
                <li key={domain.host}>
                  <span className="host">{domain.host}</span>
                  <span className={`status status-${domain.status}`}>{labelFor(domain.status)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="host-note">
          <h2>Keep it</h2>
          <p className="lede">Deploy the page into your own Netlify account and it becomes yours. Netlify hosts it for you, and when you want a domain you can buy one there and Netlify connects it.</p>
          {gift.gift.deployUrl ? (
            <a className="deploy" href={gift.gift.deployUrl} target="_blank" rel="noopener noreferrer" onClick={onClaim}>
              <img src="https://www.netlify.com/img/deploy/button.svg" alt="Deploy to Netlify" width="146" height="32" />
            </a>
          ) : (
            <p className="quiet">Deploying this page into your own account is not available from this host yet.</p>
          )}
          {claimNote ? <p className="quiet">{claimNote}</p> : null}
        </section>
      </div>
    </div>
  )
}

function heroSrc(gift: GiftResponse): { src: string; fallback: string } {
  const hero = gift.gift.hero
  const svg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(gift.gift.artSvg)}`
  if (!hero?.url || hero.kind === "svg") return { src: svg, fallback: "" }
  if (hero.kind === "unsplash") return { src: hero.url, fallback: svg }
  const cdn = `/.netlify/images?url=${encodeURIComponent(hero.url)}&w=1200&fm=webp`
  return { src: cdn, fallback: hero.url }
}

function GiftCard({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState<{ label: string; link: string; linkHost: string; linkTrusted: boolean; code: string; warning: string } | null>(null)
  const [gone, setGone] = useState(false)
  const [error, setError] = useState("")
  if (gone) return <p className="quiet">The gift card was deleted from this gift.</p>
  async function reveal() {
    setError("")
    const response = await fetch(`/api/gifts/${id}/card`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reveal" }) })
    const body = (await response.json()) as { error?: string; label?: string; link?: string; linkHost?: string; linkTrusted?: boolean; code?: string; warning?: string }
    if (!response.ok) {
      setError(body.error || "The gift card could not be opened.")
      return
    }
    setOpen({
      label: body.label || label,
      link: body.link || "",
      linkHost: body.linkHost || "",
      linkTrusted: Boolean(body.linkTrusted),
      code: body.code || "",
      warning: body.warning || "",
    })
  }
  async function remove() {
    await fetch(`/api/gifts/${id}/card`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "delete" }) })
    setGone(true)
    setOpen(null)
  }
  return (
    <section className="gift-card">
      <h2>Gift card</h2>
      <p className="quiet">{label || "Included with this gift."} Pitch Moon did not buy this card or check the balance. Treat the gift link like cash.</p>
      {!open ? (
        <button className="secondary" type="button" onClick={() => void reveal()}>
          Reveal
        </button>
      ) : (
        <>
          {open.warning ? <p>{open.warning}</p> : null}
          {open.link ? (
            <p>
              <a href={open.link} target="_blank" rel="noopener noreferrer nofollow">
                Open the link
              </a>
              {open.linkTrusted ? null : <span className="quiet"> Check this host before you open it: {open.linkHost}</span>}
            </p>
          ) : null}
          {open.code ? <p className="code">{open.code}</p> : null}
          <button className="secondary" type="button" onClick={() => void remove()}>
            Delete after I copy it
          </button>
        </>
      )}
      {error ? <p className="alert">{error}</p> : null}
    </section>
  )
}

function labelFor(status: GiftResponse["gift"]["domains"][number]["status"]): string {
  if (status === "available") return "Available"
  if (status === "taken") return "Taken"
  return "Unknown"
}

const root = document.getElementById("root")
if (root) createRoot(root).render(<UnwrapPage />)
