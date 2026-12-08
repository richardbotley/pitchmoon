import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react"
import { createRoot } from "react-dom/client"
import { AudioDock, useAmbientAudio } from "./audio-dock.tsx"
import { GiftArt } from "./gift-art.tsx"
import { LocaleProvider, useT } from "./i18n.tsx"
import { LanguagePicker } from "./language-picker.tsx"
import { LandingScene, Snow } from "./landing-art.tsx"
import { parsePackage } from "./server/package.ts"
import { Shell } from "./shell.tsx"
import type { GiftResponse } from "./types.ts"
import "./styles.css"

type Phase = "wrapped" | "opening" | "landed" | "open"

// Same breakpoint as the portrait moon crop. The fall happens inside that crop, so it never reads.
function narrowReceive(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches
}

function giftIdFromPath(): string {
  const parts = window.location.pathname.split("/").filter(Boolean)
  return parts[0] === "g" ? (parts[1] ?? "") : ""
}

function UnwrapPage() {
  const t = useT()
  const id = giftIdFromPath()
  const [gift, setGift] = useState<GiftResponse | null>(null)
  const [error, setError] = useState("")
  const [phase, setPhase] = useState<Phase>("wrapped")
  // Checked once, when the receive sequence starts. Desktop stays on the moon-to-ground fall.
  const [skipDescent] = useState(() => narrowReceive())
  const [claimNote, setClaimNote] = useState("")
  const [balloonPopped, setBalloonPopped] = useState(false)
  const unwrapSound = useRef<HTMLAudioElement | null>(null)
  const riseSound = useRef<HTMLAudioElement | null>(null)
  const starSound = useRef<HTMLAudioElement | null>(null)
  const ambient = useAmbientAudio({ enabled: phase !== "open" })

  useEffect(() => {
    if (unwrapSound.current) unwrapSound.current.volume = ambient.volume
    if (riseSound.current) riseSound.current.volume = ambient.volume
    if (starSound.current) starSound.current.volume = ambient.volume
  }, [ambient.volume])

  useEffect(() => {
    if (!id) {
      setError(t("unwrap.missing"))
      return
    }
    let cancelled = false
    let pollTimer: number | null = null

    const load = async () => {
      try {
        const response = await fetch(`/api/gifts/${id}`)
        const body = (await response.json()) as GiftResponse & { error?: string }
        if (!response.ok) {
          const raw = body.error || "This gift link does not match a saved gift."
          throw new Error(raw === "This gift link does not match a saved gift." ? t("unwrap.missing") : raw)
        }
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
        if (!cancelled) {
          const message = err instanceof Error ? err.message : ""
          setError(
            !message || message === "This gift link does not match a saved gift."
              ? t("unwrap.missing")
              : message,
          )
        }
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
    if (reduce || skipDescent) {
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
    const opened = window.open(target, "_blank", "noopener,noreferrer")
    if (!opened) setClaimNote(t("opened.popupBlocked"))
    try {
      const response = await fetch(`/api/gifts/${gift.gift.id}/claim`, { method: "POST" })
      if (response.ok) {
        const body = (await response.json()) as GiftResponse
        setGift(body)
        if (opened) setClaimNote(t("opened.claimOk"))
      }
    } catch {
      if (opened) setClaimNote(t("opened.claimFail"))
    }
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
  // On a phone the fall is cropped off the moon, so the parcel is already in that pose.
  const flight =
    phase === "opening"
      ? "descending"
      : phase === "landed" || (skipDescent && phase === "wrapped" && pack)
        ? "landed"
        : pack
          ? "settled"
          : "idle"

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
        <div className="top-right-chrome">
          <LanguagePicker />
          <AudioDock {...ambient.dock} />
        </div>
        <div className={`create-card${phase === "landed" ? " is-landed" : ""}`}>
          {!gift && !error ? <p className="quiet">{t("unwrap.loading")}</p> : null}
          {error ? (
            <>
              <h1>{t("unwrap.missingTitle")}</h1>
              <p className="alert" role="alert">
                {error}
              </p>
            </>
          ) : null}
          {gift ? (
            <>
              <p className="eyebrow">{t("unwrap.for", { name: gift.gift.recipientName })}</p>
              {gift.gift.senderName ? <p className="quiet gift-from">{t("unwrap.from", { name: gift.gift.senderName })}</p> : null}
              <h1>
                {phase === "opening"
                  ? t("unwrap.comingDown")
                  : phase === "landed"
                    ? t("unwrap.landed")
                    : gift.gift.status === "building"
                      ? t("unwrap.almostReady")
                      : t("unwrap.forYou")}
              </h1>
              <p className="lede">
                {phase === "opening"
                  ? t("unwrap.leavingMoon")
                  : phase === "landed"
                    ? t("unwrap.parcelHere")
                    : gift.gift.status === "building"
                      ? t("unwrap.stillPrep")
                      : t("unwrap.waitingMoon")}
              </p>
              {phase === "landed" && pack ? (
                <div className={`parcel-preview${balloonPopped ? " is-popped" : ""}`}>
                  <button
                    className="balloon-pop"
                    type="button"
                    aria-label={t("unwrap.popAria")}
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
                <p className="quiet">{t("unwrap.breath")}</p>
              ) : phase === "opening" ? (
                <p className="quiet">{t("unwrap.watchSettle")}</p>
              ) : gift.gift.status === "building" ? (
                <p className="quiet">{t("unwrap.waitOrUnwrap")}</p>
              ) : null}
              <div className="actions">
                {phase === "landed" ? (
                  <button className="primary" type="button" onClick={openGift}>
                    {t("unwrap.openGift")}
                  </button>
                ) : (
                  <button className="primary" type="button" onClick={unwrap} disabled={phase === "opening"}>
                    {phase === "opening" ? t("unwrap.opening") : t("unwrap.unwrap")}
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
  const t = useT()
  const ready = gift.gift.status === "ready" && gift.gift.businessName
  const building = gift.gift.status === "building"
  const pack = parsePackage(gift.gift.packageChoice, 1)
  const shareRef = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const [canShare, setCanShare] = useState(false)

  useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function")
  }, [])

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(gift.url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      shareRef.current?.select()
    }
  }

  async function shareGiftLink() {
    if (!canShare) return
    try {
      await navigator.share({
        url: gift.url,
        title: "Pitch Moon",
        text: t("opened.shareText"),
      })
    } catch {
      // User cancelled or share failed.
    }
  }

  return (
    <div className="opened">
      <aside className={`gift-tag paper-${pack.paper} ribbon-${pack.ribbon}`}>
        <span className="gift-tag-string" aria-hidden="true" />
        <span className="gift-tag-hole" aria-hidden="true" />
        <p className="eyebrow">{t("opened.note")}</p>
        <p className="note">{gift.gift.note}</p>
        {gift.gift.hasGiftCard ? <GiftCard id={gift.gift.id} label={gift.gift.giftCardLabel} /> : null}
      </aside>
      <HowThisWasMade gift={gift.gift} />
      <div className="opened-site">
        <p className="eyebrow opened-kicker">
          {ready ? t("opened.kickerReady") : building ? t("opened.kickerAlmost") : t("opened.kickerStarter")}
        </p>
        <h1>{ready ? gift.gift.businessName : building ? t("opened.preparing") : t("opened.starterPage")}</h1>
        {ready && gift.gift.tagline ? <p className="lede">{gift.gift.tagline}</p> : null}
        {building ? <p className="quiet">{t("opened.fillingIn")}</p> : null}
        {gift.gift.status === "fallback" ? (
          <div className="fallback">
            <p>{t("opened.fallback")}</p>
            <h2>{t("opened.nameIdeas")}</h2>
            <ul className="name-list">
              {gift.gift.nameIdeas.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="preview-heading">
          <div>
            <h2>{t("opened.thePage")}</h2>
            <p className="quiet">{t("opened.previewQuiet")}</p>
          </div>
        </div>
        <a className="primary preview-open" href={`/preview/${gift.gift.id}`} target="_blank" rel="noopener noreferrer">
          {t("opened.openFullPage")}
        </a>
        <p className="quiet preview-open-cue">{t("opened.openFullPageCue")}</p>
        <div className="preview-shell">
          <iframe
            className="frame"
            title={t("opened.previewTitle")}
            src={`/preview/${gift.gift.id}`}
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          />
        </div>
        {ready ? (
          <p className="quiet made-for">
            {gift.gift.senderName
              ? t("opened.madeFor", {
                  business: gift.gift.businessName ?? "",
                  recipient: gift.gift.recipientName,
                  sender: gift.gift.senderName,
                })
              : t("opened.madeForNoSender", {
                  business: gift.gift.businessName ?? "",
                  recipient: gift.gift.recipientName,
                })}
          </p>
        ) : null}
        <section className="domain-ideas">
          <h2>{t("opened.domains")}</h2>
          <p className="quiet">{t("opened.domainsQuiet")}</p>
          {gift.gift.domains.length === 0 ? (
            <p>{t("opened.noDomains")}</p>
          ) : (
            <ul className="domain-table">
              {gift.gift.domains.map((domain) => (
                <li key={domain.host}>
                  <span className="host">{domain.host}</span>
                  <span className={`status status-${domain.status}`}>{labelFor(domain.status, t)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="host-note">
          <h2>{t("opened.yours")}</h2>
          <p className="lede">{t("opened.yoursLede")}</p>
          <p className="quiet">{t("opened.needsAccount")}</p>
          {gift.gift.deployUrl ? (
            <a className="deploy" href={gift.gift.deployUrl} target="_blank" rel="noopener noreferrer" onClick={onClaim}>
              <img src="https://www.netlify.com/img/deploy/button.svg" alt={t("opened.deployAlt")} width="146" height="32" />
            </a>
          ) : (
            <p className="quiet">{t("opened.deployUnavailable")}</p>
          )}
          {claimNote ? <p className="quiet">{claimNote}</p> : null}
          <GithubHelpForm giftId={gift.gift.id} />
        </section>
      </div>
      <section className="opened-share">
        <h2>{t("opened.shareTitle")}</h2>
        <p className="quiet">{t("opened.shareCue")}</p>
        <div className="link-row">
          <input ref={shareRef} type="url" readOnly value={gift.url} aria-label={t("opened.linkAria")} />
          <button className="secondary" type="button" onClick={copyShareLink}>
            {copied ? t("opened.copied") : t("opened.copy")}
          </button>
          {canShare ? (
            <button className="secondary" type="button" onClick={shareGiftLink}>
              {t("opened.share")}
            </button>
          ) : null}
        </div>
      </section>
      <aside className="send-along" aria-label={t("opened.sendAlong")}>
        <p>
          {t("opened.sendOwn")}{" "}
          <a href="/">{t("opened.makeGift")}</a>
        </p>
      </aside>
    </div>
  )
}

function HowThisWasMade({ gift }: { gift: GiftResponse["gift"] }) {
  const t = useT()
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
      <summary>
        <span className="how-made-mark" aria-hidden="true" />
        <span className="how-made-title">{t("how.summary")}</span>
      </summary>
      <p className="quiet how-made-intro">{t("how.intro")}</p>
      {building ? (
        <p className="quiet">{t("how.building")}</p>
      ) : (
        <>
          <ul>
            <li>
              <strong>{t("how.runner")}</strong>
              <span>{primitives?.agentRunner ? t("how.runnerYes") : t("how.runnerNo")}</span>
            </li>
            <li>
              <strong>{t("how.server")}</strong>
              <span>{t("how.serverBody")}</span>
            </li>
            {gateway ? (
              <li>
                <strong>{t("how.gateway")}</strong>
                <span>{t("how.gatewayBody")}</span>
              </li>
            ) : null}
            <li>
              <strong>{t("how.blobs")}</strong>
              <span>{t("how.blobsBody")}</span>
            </li>
            {primitives?.domains ? (
              <li>
                <strong>{t("how.domains")}</strong>
                <span>{t("how.domainsBody")}</span>
              </li>
            ) : null}
            {duration ? (
              <li>
                <strong>{t("how.buildTime")}</strong>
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
  const t = useT()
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
        <p className="quiet">{t("github.thanks")}</p>
      </div>
    )
  }

  return (
    <form className="github-help" name="github-help" onSubmit={onSubmit}>
      <input type="hidden" name="form-name" value="github-help" />
      <p className="github-help-lead">{t("github.lead")}</p>
      <p className="visually-hidden" aria-hidden="true">
        <label>
          {t("github.honeypot")}
          <input name="bot-field" tabIndex={-1} autoComplete="off" />
        </label>
      </p>
      <label className="field">
        {t("github.email")}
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
          {status === "pending" ? t("github.sending") : t("github.send")}
        </button>
      </div>
      {status === "error" ? <p className="alert">{t("github.error")}</p> : null}
    </form>
  )
}

function GiftCard({ id, label }: { id: string; label: string }) {
  const t = useT()
  const [open, setOpen] = useState<{ label: string; link: string; linkHost: string; linkTrusted: boolean; code: string; warning: string } | null>(null)
  const [error, setError] = useState("")
  async function reveal() {
    setError("")
    const response = await fetch(`/api/gifts/${id}/card`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reveal" }) })
    const body = (await response.json()) as { error?: string; label?: string; link?: string; linkHost?: string; linkTrusted?: boolean; code?: string; warning?: string }
    if (!response.ok) {
      const raw = body.error || "The gift card could not be opened."
      setError(raw === "The gift card could not be opened." ? t("giftcard.error") : raw)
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
      <h2>{t("giftcard.title")}</h2>
      <p className="quiet">{t("giftcard.blurb", { label: label || t("giftcard.included") })}</p>
      {!open ? (
        <button className="secondary" type="button" onClick={() => void reveal()}>
          {t("giftcard.reveal")}
        </button>
      ) : (
        <>
          {open.warning ? <p>{open.warning}</p> : null}
          {open.link ? (
            <p>
              <a href={open.link} target="_blank" rel="noopener noreferrer nofollow">
                {t("giftcard.openLink")}
              </a>
              {open.linkTrusted ? null : <span className="quiet"> {t("giftcard.checkHost", { host: open.linkHost })}</span>}
            </p>
          ) : null}
          {open.code ? <p className="code">{open.code}</p> : null}
        </>
      )}
      {error ? <p className="alert">{error}</p> : null}
    </section>
  )
}

function labelFor(
  status: GiftResponse["gift"]["domains"][number]["status"],
  t: (key: "opened.available" | "opened.taken" | "opened.unknown") => string,
): string {
  if (status === "available") return t("opened.available")
  if (status === "taken") return t("opened.taken")
  return t("opened.unknown")
}

const root = document.getElementById("root")
if (root) createRoot(root).render(
  <LocaleProvider>
    <UnwrapPage />
  </LocaleProvider>,
)
