import { useEffect, useRef, useState, type MouseEvent } from "react"
import { createRoot } from "react-dom/client"
import { Shell } from "./shell.tsx"
import type { GiftResponse } from "./types.ts"
import "./styles.css"

type Phase = "wrapped" | "opening" | "open"

const EXPLAINER =
  "Netlify hosts this preview and publishes the page when you deploy it. After you claim the site, it lives in your account. You can buy a domain there when you want one."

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
      setPhase("open")
      return
    }
    setPhase("opening")
    window.setTimeout(() => play(riseSound.current), 280)
    window.setTimeout(() => setPhase("open"), 1100)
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
    <Shell>
      <audio ref={unwrapSound} src="/sounds/unwrap.ogg" preload="none" />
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
          <p className="eyebrow">For {gift.gift.recipientName}</p>
          {phase !== "open" ? (
            <>
              <h1>This is for you</h1>
              <p className="lede">A Christmas gift is waiting.</p>
              <div className={phase === "opening" ? "stage is-opening" : "stage"}>
                <div className="moon" aria-hidden="true" />
                <div className="balloon" aria-hidden="true" />
                <div className="gift" aria-hidden="true">
                  <span className="bow">
                    <i />
                    <i />
                  </span>
                  <span className="ribbon-v" />
                  <span className="ribbon-h" />
                </div>
              </div>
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
  const art = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(gift.gift.artSvg)}`
  return (
    <>
      <img className="idea-art" alt="" src={art} />
      <h1>{ready ? gift.gift.businessName : "A starter page"}</h1>
      {ready && gift.gift.tagline ? <p className="lede">{gift.gift.tagline}</p> : null}
      <p className="eyebrow">A note for you</p>
      <p className="note">{gift.gift.note}</p>
      <h2>Domain ideas</h2>
      <p className="quiet">A live check says whether a name looks free. Unknown means the check did not answer.</p>
      <ul className="domain-table">
        {gift.gift.domains.map((domain) => (
          <li key={domain.host}>
            <span className="host">{domain.host}</span>
            <span className={`status status-${domain.status}`}>{labelFor(domain.status)}</span>
            <a href={domain.searchUrl} target="_blank" rel="noopener noreferrer">
              Search
            </a>
          </li>
        ))}
      </ul>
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
      <iframe className="frame" title="Preview of the site" src={`/preview/${gift.gift.id}`} />
      <h2>Want to keep it?</h2>
      <p className="lede">Deploy the page into your own account. You can buy a domain there when you are ready.</p>
      {gift.gift.deployUrl ? (
        <a className="deploy" href={gift.gift.deployUrl} target="_blank" rel="noopener noreferrer" onClick={onClaim}>
          <img src="https://www.netlify.com/img/deploy/button.svg" alt="Deploy to Netlify" width="146" height="32" />
        </a>
      ) : (
        <p className="quiet">Deploying this page into your own account is not available from this host yet.</p>
      )}
      {claimNote ? <p className="quiet">{claimNote}</p> : null}
      <section className="host-note">
        <h2>Built on Netlify</h2>
        <p>{EXPLAINER}</p>
      </section>
    </>
  )
}

function labelFor(status: GiftResponse["gift"]["domains"][number]["status"]): string {
  if (status === "available") return "Available"
  if (status === "taken") return "Taken"
  return "Unknown"
}

const root = document.getElementById("root")
if (root) createRoot(root).render(<UnwrapPage />)
