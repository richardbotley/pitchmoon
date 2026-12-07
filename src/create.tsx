import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { AudioDock, useAmbientAudio } from "./audio-dock.tsx"
import { BalloonSwatch, GiftArt, PaperSwatch, RibbonSwatch } from "./gift-art.tsx"
import { LandingScene, Snow } from "./landing-art.tsx"
import { Shell } from "./shell.tsx"
import type { ColourId, PackageChoice, PaperId } from "./server/package.ts"
import type { GiftResponse, TemplateChoice } from "./types.ts"
import "./styles.css"

type CreateLayout = "below" | "overlay"

const CHOICES: Array<{ id: TemplateChoice; label: string }> = [
  { id: "shop", label: "Shop" },
  { id: "portfolio", label: "Portfolio" },
  { id: "business", label: "Business" },
  { id: "blog", label: "Blog" },
]

const PAPERS = [
  ["pattern", "Pattern"],
  ["forest", "Forest"],
  ["berry", "Berry"],
] as const satisfies ReadonlyArray<readonly [PaperId, string]>

const RIBBONS = [
  ["gold", "Gold"],
  ["cream", "Cream"],
  ["copper", "Copper"],
] as const satisfies ReadonlyArray<readonly [ColourId, string]>

const BALLOONS = [
  ["berry", "Berry"],
  ["gold", "Gold"],
  ["retro", "Retro"],
] as const satisfies ReadonlyArray<readonly [ColourId, string]>

type Step = "brief" | "ask" | "card" | "package" | "send"

type PrefetchCache = {
  key: string
  questions: string[]
  giftCards: boolean
  agentRunners: boolean
}

function CreatePage({ layout = "below" }: { layout?: CreateLayout }) {
  const alertRef = useRef<HTMLParagraphElement>(null)
  const continueCueRef = useRef<HTMLDivElement>(null)
  const [heroFaded, setHeroFaded] = useState(false)
  const [recipientName, setRecipientName] = useState("")
  const [senderName, setSenderName] = useState("")
  const [businessIdea, setBusinessIdea] = useState("")
  const [note, setNote] = useState("")
  const [template, setTemplate] = useState<TemplateChoice>("shop")
  const [questions, setQuestions] = useState<string[]>([])
  const [answers, setAnswers] = useState<string[]>([])
  const [askIndex, setAskIndex] = useState(0)
  const [giftCards, setGiftCards] = useState(false)
  const [cardLink, setCardLink] = useState("")
  const [cardCode, setCardCode] = useState("")
  const [cardLabel, setCardLabel] = useState("")
  const [pack, setPack] = useState<PackageChoice>({
    paper: "pattern",
    shape: "small",
    ribbon: "gold",
    balloon: "berry",
    paperSeed: Math.floor(Math.random() * 1_000_000_000),
  })
  const [step, setStep] = useState<Step>("brief")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState<GiftResponse | null>(null)
  const [agentRunners, setAgentRunners] = useState(false)
  const [copied, setCopied] = useState(false)
  const linkRef = useRef<HTMLInputElement>(null)
  const riseSound = useRef<HTMLAudioElement | null>(null)
  const ambient = useAmbientAudio()
  const started = useRef(false)
  const prefetchCache = useRef<PrefetchCache | null>(null)
  const prefetchPromise = useRef<Promise<PrefetchCache | null> | null>(null)
  const prefetchAbort = useRef<AbortController | null>(null)

  useEffect(() => {
    if (riseSound.current) riseSound.current.volume = ambient.volume
  }, [ambient.volume])

  useEffect(() => {
    if (step !== "brief") return
    const idea = businessIdea.trim()
    if (idea.length < 8) return

    const key = `${template}|${idea}`
    if (prefetchCache.current?.key === key) return

    const handle = window.setTimeout(() => {
      prefetchAbort.current?.abort()
      const controller = new AbortController()
      prefetchAbort.current = controller
      const run = (async (): Promise<PrefetchCache | null> => {
        try {
          const [optionsResponse, questionResponse] = await Promise.all([
            fetch("/api/gifts/options", { signal: controller.signal }),
            fetch("/api/gifts/questions", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ businessIdea: idea, template }),
              signal: controller.signal,
            }),
          ])
          const options = (await optionsResponse.json()) as { giftCards?: boolean; agentRunners?: boolean }
          const asked = (await questionResponse.json()) as { questions?: string[]; error?: string }
          if (!questionResponse.ok || !asked.questions?.length) return null
          const cached: PrefetchCache = {
            key,
            questions: asked.questions,
            giftCards: Boolean(options.giftCards),
            agentRunners: Boolean(options.agentRunners),
          }
          prefetchCache.current = cached
          return cached
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return null
          return null
        }
      })()
      prefetchPromise.current = run
    }, 500)

    return () => {
      window.clearTimeout(handle)
    }
  }, [businessIdea, template, step])

  useEffect(() => {
    if (step !== "send" || started.current) return
    started.current = true
    const began = Date.now()
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (ambient.volume > 0 && riseSound.current) {
      riseSound.current.currentTime = 0
      void riseSound.current.play().catch(() => undefined)
    }
    let cancelled = false
    let pollTimer: number | null = null

    void (async () => {
      try {
        const response = await fetch("/api/gifts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            recipientName: recipientName.trim(),
            senderName: senderName.trim(),
            businessIdea: businessIdea.trim(),
            note: note.trim(),
            template,
            answers,
            packageChoice: pack,
            giftCard: cardLink.trim() || cardCode.trim() ? { link: cardLink.trim(), code: cardCode.trim(), label: cardLabel.trim() } : undefined,
          }),
        })
        const body = (await response.json()) as GiftResponse & { error?: string }
        const wait = Math.max(0, (reduce ? 200 : 600) - (Date.now() - began))
        await new Promise((resolve) => window.setTimeout(resolve, wait))
        if (cancelled) return
        if (!response.ok) {
          setError(body.error || "The gift could not be saved.")
          setStep("package")
          started.current = false
          return
        }
        setDone(body)
        if (body.gift.status === "ready" || body.gift.status === "fallback") return

        const pollUntil = Date.now() + 5.5 * 60 * 1000
        const poll = async () => {
          if (cancelled || Date.now() > pollUntil) return
          try {
            const statusResponse = await fetch(`/api/gifts/${body.gift.id}`)
            const statusBody = (await statusResponse.json()) as GiftResponse & { error?: string }
            if (!statusResponse.ok || cancelled) return
            setDone(statusBody)
            if (statusBody.gift.status === "ready" || statusBody.gift.status === "fallback") return
          } catch {
            // Keep polling through transient failures.
          }
          if (!cancelled) pollTimer = window.setTimeout(() => void poll(), 2000)
        }
        pollTimer = window.setTimeout(() => void poll(), 2000)
      } catch {
        if (cancelled) return
        setError("The gift could not be saved.")
        setStep("package")
        started.current = false
      }
    })()

    return () => {
      cancelled = true
      if (pollTimer) window.clearTimeout(pollTimer)
    }
  }, [step, answers, businessIdea, cardCode, cardLabel, cardLink, note, pack, recipientName, senderName, ambient.volume, template])

  async function loadQuestions(): Promise<PrefetchCache | null> {
    const idea = businessIdea.trim()
    const key = `${template}|${idea}`
    if (prefetchCache.current?.key === key) return prefetchCache.current
    if (prefetchPromise.current) {
      const fromFlight = await prefetchPromise.current
      if (fromFlight?.key === key) return fromFlight
    }

    const [optionsResponse, questionResponse] = await Promise.all([
      fetch("/api/gifts/options"),
      fetch("/api/gifts/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ businessIdea: idea, template }),
      }),
    ])
    const options = (await optionsResponse.json()) as { giftCards?: boolean; agentRunners?: boolean }
    const asked = (await questionResponse.json()) as { questions?: string[]; error?: string }
    if (!questionResponse.ok || !asked.questions?.length) {
      throw new Error(asked.error || "The questions could not be loaded.")
    }
    const cached: PrefetchCache = {
      key,
      questions: asked.questions,
      giftCards: Boolean(options.giftCards),
      agentRunners: Boolean(options.agentRunners),
    }
    prefetchCache.current = cached
    return cached
  }

  useEffect(() => {
    if (layout !== "below") return
    const onScroll = () => {
      // Fade early so the hero title never stacks under fixed Pitch Moon + volume chrome.
      const faded = window.scrollY > 36
      setHeroFaded(faded)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [layout])

  useEffect(() => {
    if (!error) return
    const node = continueCueRef.current ?? alertRef.current
    // Keep the validation copy and Continue button together in the card viewport.
    node?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [error])

  async function onBrief(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    if (!recipientName.trim()) {
      setError("Enter their name.")
      return
    }
    if (businessIdea.trim().length < 8) {
      setError("Describe the idea in a few words. We need enough to build from.")
      return
    }
    if (!note.trim()) {
      setError("Add a short note.")
      return
    }
    setPending(true)
    try {
      const cached = await loadQuestions()
      if (!cached?.questions.length) {
        setError("The questions could not be loaded.")
        return
      }
      setGiftCards(cached.giftCards)
      setAgentRunners(cached.agentRunners)
      setQuestions(cached.questions)
      setAnswers(cached.questions.map((_, index) => answers[index] ?? ""))
      setAskIndex(0)
      setStep("ask")
    } catch (err) {
      setError(err instanceof Error ? err.message : "The questions could not be loaded.")
    } finally {
      setPending(false)
    }
  }

  function nextAfterQuestions() {
    setStep(giftCards ? "card" : "package")
  }

  async function copyLink() {
    if (!done) return
    try {
      await navigator.clipboard.writeText(done.url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      linkRef.current?.select()
    }
  }

  const building = done?.gift.status === "building"
  const finished = Boolean(done && done.gift.status !== "building")
  const showParcel = step === "package" || step === "send" || Boolean(done)
  const flight = building || (step === "send" && !done) ? "rising" : finished ? "settled" : "idle"
  const rising = flight === "rising"
  const showParcelPreview = showParcel && !rising

  const scene = (
    <LandingScene
      variant="send"
      parallax={layout === "overlay" ? "pointer" : "scroll+pointer"}
      flight={flight}
      pack={pack}
      showParcel={showParcel}
      tag={recipientName}
      from={senderName}
      soundOn={ambient.volume > 0}
      volume={ambient.volume}
    />
  )

  const formBody: ReactNode = (
    <>
          {error && step !== "brief" ? (
            <p className="alert" role="alert" ref={alertRef}>
              {error}
            </p>
          ) : null}
          {done ? (
            <>
              <p className="eyebrow">{building ? "Preparing" : "Ready"}</p>
              <h1>{building ? "Preparing their page" : "The gift is ready"}</h1>
              {building ? (
                <>
                  <p className="lede">The link appears when the page is finished.</p>
                  <p className="quiet">Netlify Server accepted the gift and is still building it.</p>
                  <p className="quiet">
                    {agentRunners || done.gift.buildPrimitives?.agentRunner
                      ? "The Agent Runner is writing the page."
                      : "The page is being written."}
                  </p>
                  <p className="quiet spirit-cue">Steer left or right while it rises.</p>
                </>
              ) : done.gift.status === "fallback" ? (
                <>
                  <p className="lede">Send this link to {done.gift.recipientName}.</p>
                  <p className="alert">The personalised page did not finish in time. The link still opens the starter page and a few name ideas.</p>
                  {done.gift.hasGiftCard ? <p className="quiet">A gift card is included. The code stays hidden until they unwrap it.</p> : null}
                  <div className="link-row">
                    <input ref={linkRef} type="url" readOnly value={done.url} aria-label="Gift link" />
                    <button className="secondary" type="button" onClick={copyLink}>
                      {copied ? "Copied" : "Copy link"}
                    </button>
                  </div>
                  <p>
                    <a className="inline" href={done.url}>
                      Open the gift
                    </a>
                  </p>
                </>
              ) : (
                <>
                  <p className="lede">Send this link to {done.gift.recipientName}.</p>
                  <p className="quiet">
                    {done.gift.businessName ? `${done.gift.businessName} is ready. ` : null}
                    The page will ask them to unwrap it.
                  </p>
                  {done.gift.hasGiftCard ? <p className="quiet">A gift card is included. The code stays hidden until they unwrap it.</p> : null}
                  <div className="link-row">
                    <input ref={linkRef} type="url" readOnly value={done.url} aria-label="Gift link" />
                    <button className="secondary" type="button" onClick={copyLink}>
                      {copied ? "Copied" : "Copy link"}
                    </button>
                  </div>
                  <p>
                    <a className="inline" href={done.url}>
                      Open the gift
                    </a>
                  </p>
                </>
              )}
            </>
          ) : null}
          {!done && step === "brief" ? (
            <>
              <p className="eyebrow">A festive gift</p>
              <h1>Gift a Dream</h1>
              <p className="lede">Give a gentle push toward a small business or hobby they love, with a website and support to follow their dreams this festive season.</p>
              <form onSubmit={onBrief} noValidate>
                <div className="name-row">
                  <label className="field">
                    Their name
                    <input type="text" value={recipientName} onChange={(event) => setRecipientName(event.target.value)} maxLength={80} required placeholder="Mai" />
                  </label>
                  <label className="field">
                    Your name
                    <input type="text" value={senderName} onChange={(event) => setSenderName(event.target.value)} maxLength={80} placeholder="Richard (optional)" />
                  </label>
                </div>
                <label className="field">
                  The idea
                  <textarea
                    value={businessIdea}
                    onChange={(event) => setBusinessIdea(event.target.value)}
                    rows={2}
                    maxLength={600}
                    minLength={8}
                    required
                    placeholder="A small plant shop with pots and cuttings"
                  />
                </label>
                <label className="field">
                  A note
                  <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={400} required placeholder="For the windowsill you keep talking about." />
                </label>
                <fieldset className="choices">
                  <legend>Starter</legend>
                  <div className="choice-row">
                    {CHOICES.map((choice) => (
                      <label key={choice.id}>
                        <input type="radio" name="template" value={choice.id} checked={template === choice.id} onChange={() => setTemplate(choice.id)} />
                        {choice.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="continue-cue" ref={continueCueRef}>
                  {error ? (
                    <p className="alert is-inline" role="alert">
                      {error}
                    </p>
                  ) : null}
                  <div className="actions">
                    <button className="primary" type="submit" disabled={pending}>
                      {pending ? "Preparing questions" : "Continue"}
                    </button>
                  </div>
                </div>
              </form>
            </>
          ) : null}
          {!done && step === "ask" ? (
            <>
              <p className="eyebrow">
                Question {askIndex + 1} of {questions.length}
              </p>
              <h1 className="ask-heading">{questions[askIndex]}</h1>
              <p className="quiet">Optional. Skip any of these.</p>
              <label className="field">
                Answer
                <textarea
                  className="ask-answer"
                  value={answers[askIndex] ?? ""}
                  onChange={(event) => {
                    const next = [...answers]
                    next[askIndex] = event.target.value
                    setAnswers(next)
                  }}
                  rows={3}
                  maxLength={240}
                />
              </label>
              <div className="actions">
                <button className="secondary" type="button" onClick={() => (askIndex === 0 ? setStep("brief") : setAskIndex(askIndex - 1))}>
                  Back
                </button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    const next = [...answers]
                    next[askIndex] = ""
                    setAnswers(next)
                    if (askIndex === questions.length - 1) nextAfterQuestions()
                    else setAskIndex(askIndex + 1)
                  }}
                >
                  Skip
                </button>
                <button className="primary" type="button" onClick={() => (askIndex === questions.length - 1 ? nextAfterQuestions() : setAskIndex(askIndex + 1))}>
                  Next
                </button>
              </div>
            </>
          ) : null}
          {!done && step === "card" ? (
            <>
              <p className="eyebrow">Optional</p>
              <h1>Add a gift card</h1>
              <p className="lede">Paste a link or a code you already bought, to help with a domain or hosting. Pitch Moon does not process payments. Only the recipient sees this after they unwrap the gift.</p>
              <label className="field">
                Label
                <input value={cardLabel} onChange={(event) => setCardLabel(event.target.value)} maxLength={80} placeholder="For the domain and hosting" />
              </label>
              <label className="field">
                Link
                <input value={cardLink} onChange={(event) => setCardLink(event.target.value)} maxLength={400} placeholder="https://" inputMode="url" />
              </label>
              <label className="field">
                Code
                <input value={cardCode} onChange={(event) => setCardCode(event.target.value)} maxLength={200} autoComplete="off" />
              </label>
              <div className="actions">
                <button className="secondary" type="button" onClick={() => setStep("ask")}>
                  Back
                </button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    setCardLink("")
                    setCardCode("")
                    setCardLabel("")
                    setStep("package")
                  }}
                >
                  Skip
                </button>
                <button className="primary" type="button" onClick={() => setStep("package")}>
                  Continue
                </button>
              </div>
            </>
          ) : null}
          {!done && step === "package" ? (
            <>
              <p className="eyebrow">The parcel</p>
              <h1>Wrap it</h1>
              <p className="quiet">Paper, ribbon, and balloon update the preview.</p>
              <div className="parcel-preview" aria-hidden="true">
                <GiftArt choice={pack} tag={recipientName} from={senderName} />
              </div>
              <ChoiceRow
                legend="Paper"
                kind="paper"
                options={PAPERS}
                value={pack.paper}
                onChange={(paper) => setPack({ ...pack, paper })}
              />
              <ChoiceRow
                legend="Ribbon"
                kind="ribbon"
                options={RIBBONS}
                value={pack.ribbon}
                onChange={(ribbon) => setPack({ ...pack, ribbon })}
              />
              <ChoiceRow
                legend="Balloon"
                kind="balloon"
                options={BALLOONS}
                value={pack.balloon}
                onChange={(balloon) => setPack({ ...pack, balloon })}
              />
              <div className="actions">
                <button className="secondary" type="button" onClick={() => setStep(giftCards ? "card" : "ask")}>
                  Back
                </button>
                <button className="primary" type="button" onClick={() => setStep("send")}>
                  Create gift
                </button>
              </div>
            </>
          ) : null}
          {!done && step === "send" ? (
            <>
              <p className="eyebrow">Sending</p>
              <h1>Sending the gift</h1>
              <p className="quiet">The link appears when the page is ready.</p>
              <p className="quiet spirit-cue">Steer left or right while it rises.</p>
              {showParcelPreview ? (
                <div className="parcel-preview" aria-hidden="true">
                  <GiftArt choice={pack} tag={recipientName} from={senderName} />
                </div>
              ) : null}
            </>
          ) : null}
    </>
  )

  const audio = (
    <>
      <audio ref={riseSound} src="/sounds/rise.ogg" preload="none" />
      <audio ref={ambient.musicRef} src="/sounds/moonlit-tinsel.mp3" preload="none" loop />
      <audio ref={ambient.windRef} src="/sounds/wind.mp3" preload="none" loop />
      <AudioDock {...ambient.dock} />
    </>
  )

  if (layout === "overlay") {
    return (
      <Shell wide create>
        {audio}
        <div className="create-scene is-overlay">
          <div className="create-sky">{scene}</div>
          <Snow />
          <div className="create-card">
            {formBody}
            <p className="layout-switch">
              <a href="/">Try the below-fold layout</a>
            </p>
          </div>
        </div>
      </Shell>
    )
  }

  return (
    <Shell wide create>
      {audio}
      <div className="create-page is-below">
        <section className="parallax-hero-shell" aria-label="Winter valley">
          {scene}
          <Snow />
          <div className={`hero-copy${heroFaded ? " is-faded" : ""}`}>
            <p className="hero-brand">Pitch Moon</p>
            <h1 className="hero-title">Gift a Dream</h1>
            <p className="hero-lede">A winter gift that turns an idea into a live site under a moonlit valley.</p>
            <button
              className="primary hero-cta"
              type="button"
              onClick={() => document.getElementById("create")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            >
              Make a gift
            </button>
            <p className="layout-switch hero-switch">
              <a href="/overlay">Try the overlay layout</a>
            </p>
          </div>
        </section>
        <section id="create" className="create-below">
          <div className="create-panel">
            {formBody}
          </div>
        </section>
      </div>
    </Shell>
  )
}

function ChoiceRow<T extends string>({
  legend,
  kind,
  options,
  value,
  onChange,
}: {
  legend: string
  kind: "paper" | "ribbon" | "balloon"
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="choices">
      <legend>{legend}</legend>
      <div className="choice-row thumbs">
        {options.map(([id, label]) => (
          <label key={id} className="thumb">
            <input type="radio" name={legend} value={id} checked={value === id} onChange={() => onChange(id)} />
            {kind === "paper" ? <PaperSwatch paper={id} /> : null}
            {kind === "ribbon" ? <RibbonSwatch ribbon={id} /> : null}
            {kind === "balloon" ? <BalloonSwatch balloon={id} /> : null}
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function detectLayout(): CreateLayout {
  if (document.body.dataset.layout === "overlay") return "overlay"
  const path = window.location.pathname.replace(/\/+$/, "") || "/"
  if (path === "/overlay" || path.endsWith("/overlay.html")) return "overlay"
  return "below"
}

const root = document.getElementById("root")
if (root) createRoot(root).render(<CreatePage layout={detectLayout()} />)
