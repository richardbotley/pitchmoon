import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react"
import { createRoot } from "react-dom/client"
import { AudioDock, useAmbientAudio } from "./audio-dock.tsx"
import { GiftArt } from "./gift-art.tsx"
import { LandingScene, Snow } from "./landing-art.tsx"
import { parsePackage } from "./server/package.ts"
import { Shell } from "./shell.tsx"
import type { GiftResponse } from "./types.ts"
import "./styles.css"

type Phase = "wrapped" | "opening" | "landed" | "open"

function giftIdFromPath(): string {
  const parts = window.location.pathname.split("/").filter(Boolean)
  return parts[0] === "g" ? (parts[1] ?? "") : ""
}

function UnwrapPage() {
  const id = giftIdFromPath()
  const [gift, setGift] = useState<GiftResponse | null>(null)
  const [error, setError] = useState("")
  const [phase, setPhase] = useState<Phase>("wrapped")
  const [claimNote, setClaimNote] = useState("")
  const [narrow, setNarrow] = useState(false)
  const [balloonPopped, setBalloonPopped] = useState(false)
  const unwrapSound = useRef<HTMLAudioElement | null>(null)
  const riseSound = useRef<HTMLAudioElement | null>(null)
  const starSound = useRef<HTMLAudioElement | null>(null)
  const ambient = useAmbientAudio({ enabled: phase !== "open" })

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)")
    const sync = () => setNarrow(media.matches)
    sync()
    media.addEventListener("change", sync)
    return () => media.removeEventListener("change", sync)
  }, [])

  useEffect(() => {
    if (unwrapSound.current) unwrapSound.current.volume = ambient.volume
    if (riseSound.current) riseSound.current.volume = ambient.volume
    if (starSound.current) starSound.current.volume = ambient.volume
  }, [ambient.volume])

  useEffect(() => {
    if (!id) {
      setError("This gift link does not match a saved gift.")
      return
    }
    let cancelled = false
    let pollTimer: number | null = null

    const load = async () => {
      try {
        const response = await fetch(`/api/gifts/${id}`)
        const body = (await response.json()) as GiftResponse & { error?: string }
        if (!response.ok) throw new Error(body.error || "This gift link does not match a saved gift.")
        if (cancelled) return
        setGift(body)
        setError("")
        if (body.gift.status === "building") {
          const pollUntil = Date.now() + 5.5 * 60 * 1000
          const poll = async () => {
            if (cancelled || Date.now() > pollUntil) return
            try {
              const statusResponse = await fetch(`/api/gifts/${id}`)
              const statusBody = (await statusResponse.json()) as GiftResponse & { error?: string }
              if (!statusResponse.ok || cancelled) return
              setGift(statusBody)
              if (statusBody.gift.status === "ready" || statusBody.gift.status === "fallback") return
            } catch {
              // Keep polling through transient failures.
            }
            if (!cancelled) pollTimer = window.setTimeout(() => void poll(), 2000)
          }
          pollTimer = window.setTimeout(() => void poll(), 2000)
        }
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : "This gift link does not match a saved gift.")
      }
    }

    void load()
    return () => {
      cancelled = true
      if (pollTimer) window.clearTimeout(pollTimer)
    }
  }, [id])

  function play(audio: HTMLAudioElement | null) {
    if (ambient.volume <= 0 || !audio) return
    audio.currentTime = 0
    void audio.play().catch(() => undefined)
  }

  function unwrap() {
    if (phase !== "wrapped") return
    play(unwrapSound.current)
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduce || narrow) {
      setPhase("landed")
      return
    }
    setPhase("opening")
    window.setTimeout(() => setPhase("landed"), 3400)
  }

  function openGift() {
    setPhase("open")
  }

  function popBalloon() {
    if (phase !== "landed" || balloonPopped) return
    setBalloonPopped(true)
    play(starSound.current)
    window.setTimeout(() => setBalloonPopped(false), 2000)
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

  if (phase === "open" && gift) {
    return (
      <Shell wide>
        <audio ref={unwrapSound} src="/sounds/moon-jingle.ogg" preload="none" />
        <audio ref={riseSound} src="/sounds/rise.ogg" preload="none" />
        <Opened gift={gift} claimNote={claimNote} onClaim={onClaim} />
      </Shell>
    )
  }

  const pack = gift ? parsePackage(gift.gift.packageChoice, 1) : null
  // Settled at the moon; opening falls toward the fox; landed holds the final pose.
  const flight =
    phase === "opening" ? "descending" : phase === "landed" ? "landed" : pack ? "settled" : "idle"

  return (
    <Shell wide create>
      <audio ref={unwrapSound} src="/sounds/moon-jingle.ogg" preload="none" />
      <audio ref={riseSound} src="/sounds/rise.ogg" preload="none" />
      <audio ref={starSound} src="/sounds/star.mp3" preload="none" />
      <audio ref={ambient.musicRef} src="/sounds/moonlit-tinsel.mp3" preload="none" loop />
      <audio ref={ambient.windRef} src="/sounds/wind.mp3" preload="none" loop />
      <div className="create-scene is-overlay">
        <div className="create-sky">
          <LandingScene
            variant="receive"
            parallax="pointer"
            flight={flight}
            pack={pack}
            showParcel={(phase === "opening" || phase === "wrapped") && Boolean(pack)}
            tag={gift?.gift.recipientName ?? ""}
            from={gift?.gift.senderName ?? ""}
            soundOn={ambient.volume > 0}
            volume={ambient.volume}
          />
        </div>
        <Snow />
        <AudioDock {...ambient.dock} />
        <div className="create-card">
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
              {gift.gift.senderName ? <p className="quiet gift-from">from {gift.gift.senderName}</p> : null}
              <h1>
                {phase === "opening"
                  ? "Coming down"
                  : phase === "landed"
                    ? "It has landed"
                    : gift.gift.status === "building"
                      ? "Almost ready"
                      : "This is for you"}
              </h1>
              <p className="lede">
                {phase === "opening"
                  ? "The parcel is leaving the moon."
                  : phase === "landed"
                    ? "The parcel is here. Open it when you are ready."
                    : gift.gift.status === "building"
                      ? "Their page is still being prepared."
                      : "A winter gift is waiting under the moon."}
              </p>
              {phase === "landed" && pack ? (
                <div className={`parcel-preview${balloonPopped ? " is-popped" : ""}`}>
                  <button
                    className="balloon-pop"
                    type="button"
                    aria-label="Pop the balloon"
                    onClick={popBalloon}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        popBalloon()
                      }
                    }}
                  >
                    <GiftArt choice={pack} tag={gift.gift.recipientName} from={gift.gift.senderName} />
                    {balloonPopped ? <span className="balloon-confetti" aria-hidden="true" /> : null}
                  </button>
                </div>
              ) : null}
              {phase === "landed" ? (
                <p className="quiet">Take a breath. The gift page is one click away.</p>
              ) : phase === "opening" ? (
                <p className="quiet">Watch it settle under the winter sky.</p>
              ) : gift.gift.status === "building" ? (
                <p className="quiet">You can wait a moment, or unwrap when you are ready. The preview updates when the page is ready.</p>
              ) : (
                <p className="quiet">
                  {narrow
                    ? "The winter sky sits behind this card. Unwrap when you are ready."
                    : "A moonlit valley waits behind this card. Unwrap when you are ready."}
                </p>
              )}
              <div className="actions">
                {phase === "landed" ? (
                  <button className="primary" type="button" onClick={openGift}>
                    Open the gift
                  </button>
                ) : (
                  <button className="primary" type="button" onClick={unwrap} disabled={phase === "opening"}>
                    {phase === "opening" ? "Opening" : "Unwrap"}
                  </button>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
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
  const building = gift.gift.status === "building"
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
      <HowThisWasMade gift={gift.gift} />
      <div className="opened-site">
        <p className="eyebrow opened-kicker">{ready ? "Website Gift Unwrapped" : building ? "Almost ready" : "A starter"}</p>
        <h1>{ready ? gift.gift.businessName : building ? "Preparing their page" : "A starter page"}</h1>
        {ready && gift.gift.tagline ? <p className="lede">{gift.gift.tagline}</p> : null}
        {building ? (
          <p className="quiet">The personalised page is still filling in. This preview updates when it is ready.</p>
        ) : null}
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
        <div className="preview-shell">
          <iframe
            className="frame"
            title="Preview of the site"
            src={`/preview/${gift.gift.id}`}
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          />
        </div>
        {ready ? (
          <p className="quiet made-for">
            {gift.gift.businessName} was made for {gift.gift.recipientName}
            {gift.gift.senderName ? `, from ${gift.gift.senderName}` : ""}.
          </p>
        ) : null}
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
          <h2>Now make it yours</h2>
          <p className="lede">This gift is a website starter you can edit yourself. Deploy it into your own Netlify account, change the copy and layout, and Netlify hosts it for you. Add a domain there whenever you are ready.</p>
          <p className="quiet">This needs a free Netlify account. Netlify will ask you to sign in with GitHub.</p>
          {gift.gift.deployUrl ? (
            <a className="deploy" href={gift.gift.deployUrl} target="_blank" rel="noopener noreferrer" onClick={onClaim}>
              <img src="https://www.netlify.com/img/deploy/button.svg" alt="Deploy to Netlify" width="146" height="32" />
            </a>
          ) : (
            <p className="quiet">Deploying this page into your own account is not available from this host yet.</p>
          )}
          {claimNote ? <p className="quiet">{claimNote}</p> : null}
          <GithubHelpForm giftId={gift.gift.id} />
        </section>
      </div>
      <aside className="send-along" aria-label="Send your own gift">
        <p>
          Want to send a winter gift of your own?{" "}
          <a href="/">Make a Pitch Moon gift</a>
        </p>
      </aside>
    </div>
  )
}

function HowThisWasMade({ gift }: { gift: GiftResponse["gift"] }) {
  const building = gift.status === "building"
  const ready = gift.status === "ready" || gift.status === "fallback"
  const [open, setOpen] = useState(ready)
  const primitives = gift.buildPrimitives
  const duration =
    typeof gift.buildDurationMs === "number" && gift.buildDurationMs > 0
      ? gift.buildDurationMs < 1000
        ? `${gift.buildDurationMs} ms`
        : `${(gift.buildDurationMs / 1000).toFixed(gift.buildDurationMs < 10_000 ? 1 : 0)} s`
      : null
  const gateway = Boolean(primitives?.exampleCopy)
  return (
    <details
      className="how-made"
      open={open}
      onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>Netlify Unwrapped</summary>
      <p className="quiet">This gift is an entry in Netlify Unwrapped 2026, Track 1. Here is what ran to make it.</p>
      {building ? (
        <p className="quiet">The background build is still running. This list fills in when the page is ready.</p>
      ) : (
        <>
          <ul>
            <li>
              <strong>Netlify Server</strong>
              <span>Accepted the gift and kept building after the reply went out, using waitUntil.</span>
            </li>
            <li>
              <strong>Agent Runner</strong>
              <span>
                {primitives?.agentRunner
                  ? "Wrote the page copy in the background."
                  : "Not used for this gift. The starter copy was used."}
              </span>
            </li>
            {gateway ? (
              <li>
                <strong>AI Gateway</strong>
                <span>Wrote example copy for the preview.</span>
              </li>
            ) : null}
            <li>
              <strong>Blobs</strong>
              <span>Stored the gift record so this link keeps working.</span>
            </li>
            {primitives?.domains ? (
              <li>
                <strong>Domains</strong>
                <span>
                  Checked which name ideas looked free, with DNS and registry lookup from Netlify Server, and cached the
                  answers in Blobs.
                </span>
              </li>
            ) : null}
            {duration ? (
              <li>
                <strong>Build time</strong>
                <span>{duration}</span>
              </li>
            ) : null}
          </ul>
        </>
      )}
    </details>
  )
}

function GithubHelpForm({ giftId }: { giftId: string }) {
  const [email, setEmail] = useState("")
  const [status, setStatus] = useState<"idle" | "pending" | "ok" | "error">("idle")

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status === "pending" || status === "ok") return
    setStatus("pending")
    const body = new URLSearchParams({
      "form-name": "github-help",
      "bot-field": "",
      email: email.trim(),
      giftId,
    })
    try {
      const response = await fetch("/__forms.html", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      })
      setStatus(response.ok ? "ok" : "error")
    } catch {
      setStatus("error")
    }
  }

  if (status === "ok") {
    return (
      <div className="github-help">
        <p className="quiet">Thanks. We will email you with a short GitHub walkthrough.</p>
      </div>
    )
  }

  return (
    <form className="github-help" name="github-help" onSubmit={onSubmit}>
      <input type="hidden" name="form-name" value="github-help" />
      <p className="github-help-lead">Need help setting up GitHub? Leave your email and we will guide you through it later.</p>
      <p className="visually-hidden" aria-hidden="true">
        <label>
          Do not fill
          <input name="bot-field" tabIndex={-1} autoComplete="off" />
        </label>
      </p>
      <label className="field">
        Email
        <input
          type="email"
          name="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          autoComplete="email"
          placeholder="you@example.com"
        />
      </label>
      <input type="hidden" name="giftId" value={giftId} />
      <div className="actions">
        <button className="secondary" type="submit" disabled={status === "pending"}>
          {status === "pending" ? "Sending" : "Send me help"}
        </button>
      </div>
      {status === "error" ? <p className="alert">The email could not be saved. Try again in a moment.</p> : null}
    </form>
  )
}

function GiftCard({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState<{ label: string; link: string; linkHost: string; linkTrusted: boolean; code: string; warning: string } | null>(null)
  const [error, setError] = useState("")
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
