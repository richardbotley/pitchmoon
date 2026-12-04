import { useEffect, useState, type MouseEvent } from "react"
import { createRoot } from "react-dom/client"
import { Shell } from "./shell.tsx"
import type { GiftResponse } from "./types.ts"
import "./styles.css"

type Phase = "wrapped" | "opening" | "open"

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

  function unwrap() {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduce) {
      setPhase("open")
      return
    }
    setPhase("opening")
    window.setTimeout(() => setPhase("open"), 650)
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
  return (
    <>
      <h1>{ready ? gift.gift.businessName : "A starter page"}</h1>
      {ready && gift.gift.tagline ? <p className="lede">{gift.gift.tagline}</p> : null}
      <p className="eyebrow">A note for you</p>
      <p className="note">{gift.gift.note}</p>
      {gift.gift.status === "fallback" ? (
        <div className="fallback">
          <p>The personalised page did not finish in time. Here are some names, and the starter page below.</p>
          <div className="name-columns">
            <div>
              <h2>Name ideas</h2>
              <ul className="name-list">
                {gift.gift.nameIdeas.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
            <div>
              <h2>Domain ideas</h2>
              <p className="quiet">Check these wherever you register domains.</p>
              <ul className="name-list domains">
                {gift.gift.domainIdeas.map((domain) => (
                  <li key={domain}>{domain}</li>
                ))}
              </ul>
            </div>
          </div>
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
    </>
  )
}

const root = document.getElementById("root")
if (root) createRoot(root).render(<UnwrapPage />)
