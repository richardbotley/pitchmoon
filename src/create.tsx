import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { AudioDock, useAmbientAudio } from "./audio-dock.tsx"
import { BalloonSwatch, GiftArt, PaperSwatch, RibbonSwatch } from "./gift-art.tsx"
import { LocaleProvider, useLocale, useT, type MessageKey } from "./i18n.tsx"
import { LanguagePicker } from "./language-picker.tsx"
import { LandingScene, Snow } from "./landing-art.tsx"
import { translateQuestion } from "./messages.ts"
import { Shell } from "./shell.tsx"
import type { ColourId, PackageChoice, PaperId } from "./server/package.ts"
import type { GiftResponse, TemplateId } from "./types.ts"
import "./styles.css"

type CreateLayout = "below" | "overlay"

const CHOICES: Array<{ id: TemplateId; labelKey: MessageKey }> = [
  { id: "shop", labelKey: "template.shop" },
  { id: "portfolio", labelKey: "template.portfolio" },
  { id: "business", labelKey: "template.business" },
  { id: "blog", labelKey: "template.blog" },
]

const IDEA_HINTS: Record<TemplateId, MessageKey> = {
  shop: "brief.ideaHint.shop",
  portfolio: "brief.ideaHint.portfolio",
  business: "brief.ideaHint.business",
  blog: "brief.ideaHint.blog",
}

const NOTE_HINTS: Record<TemplateId, MessageKey> = {
  shop: "brief.noteHint.shop",
  portfolio: "brief.noteHint.portfolio",
  business: "brief.noteHint.business",
  blog: "brief.noteHint.blog",
}

const PAPERS = [
  ["pattern", "pack.pattern"],
  ["forest", "pack.forest"],
  ["berry", "pack.berry"],
] as const satisfies ReadonlyArray<readonly [PaperId, MessageKey]>

const RIBBONS = [
  ["gold", "pack.gold"],
  ["cream", "pack.cream"],
  ["copper", "pack.copper"],
] as const satisfies ReadonlyArray<readonly [ColourId, MessageKey]>

const BALLOONS = [
  ["berry", "pack.berry"],
  ["gold", "pack.gold"],
  ["retro", "pack.retro"],
] as const satisfies ReadonlyArray<readonly [ColourId, MessageKey]>

const KNOWN_ERRORS: Record<string, MessageKey> = {
  "Enter their name.": "err.enterName",
  "Describe the idea in at least a short sentence.": "err.ideaShort",
  "Add a short note.": "err.addNote",
  "The questions could not be loaded.": "err.questions",
  "The gift could not be saved.": "err.giftSave",
}

type Step = "brief" | "ask" | "card" | "package" | "send"

type PrefetchCache = {
  key: string
  questions: string[]
  giftCards: boolean
  agentRunners: boolean
}

const IDEA_MIN = 20
const JUDGE_STORAGE_KEY = "pitchmoon-judge"

function judgeRequestHeaders(): Record<string, string> {
  try {
    const code = sessionStorage.getItem(JUDGE_STORAGE_KEY)
    if (!code) return {}
    return { "x-judge-code": code }
  } catch {
    return {}
  }
}

function CreatePage({ layout = "below" }: { layout?: CreateLayout }) {
  const t = useT()
  const { locale } = useLocale()
  const alertRef = useRef<HTMLParagraphElement>(null)
  const continueCueRef = useRef<HTMLDivElement>(null)
  const [heroFaded, setHeroFaded] = useState(false)
  const [composeOpen, setComposeOpen] = useState(false)
  const [narrow, setNarrow] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 640px)").matches : false,
  )
  const [recipientName, setRecipientName] = useState("")
  const [senderName, setSenderName] = useState("")
  const [businessIdea, setBusinessIdea] = useState("")
  const [note, setNote] = useState("")
  const [template, setTemplate] = useState<TemplateId>("shop")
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
  const [copied, setCopied] = useState(false)
  const [canShare, setCanShare] = useState(false)
  const linkRef = useRef<HTMLInputElement>(null)
  const riseSound = useRef<HTMLAudioElement | null>(null)
  const ambient = useAmbientAudio()
  const started = useRef(false)
  const prefetchCache = useRef<PrefetchCache | null>(null)
  const prefetchPromise = useRef<Promise<PrefetchCache | null> | null>(null)
  const prefetchAbort = useRef<AbortController | null>(null)
  // Phones always get the below-fold create page, even on /overlay.
  const viewLayout: CreateLayout = narrow ? "below" : layout

  useEffect(() => {
    try {
      const code = new URLSearchParams(window.location.search).get("judge")?.trim()
      if (code) sessionStorage.setItem(JUDGE_STORAGE_KEY, code)
    } catch {
      // sessionStorage or the URL can be unavailable.
    }
  }, [])

  function localizeError(raw: string | undefined, fallback: MessageKey): string {
    if (raw && KNOWN_ERRORS[raw]) return t(KNOWN_ERRORS[raw])
    if (raw) return raw
    return t(fallback)
  }

  useEffect(() => {
    if (riseSound.current) riseSound.current.volume = ambient.volume
  }, [ambient.volume])

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)")
    const sync = () => setNarrow(media.matches)
    sync()
    media.addEventListener("change", sync)
    return () => media.removeEventListener("change", sync)
  }, [])

  useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function")
  }, [])

  useEffect(() => {
    if (step !== "brief") return
    const idea = businessIdea.trim()
    if (idea.length < IDEA_MIN) return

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
    // Read volume once at send start. Do not put ambient.volume in deps: changing
    // the slider would cancel this effect and never restart polling.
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
          headers: { "content-type": "application/json", ...judgeRequestHeaders() },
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
          setError(localizeError(body.error, "err.giftSave"))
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
            if (cancelled) return
            if (statusResponse.ok) {
              setDone(statusBody)
              if (statusBody.gift.status === "ready" || statusBody.gift.status === "fallback") return
            }
          } catch {
            // Keep polling through transient failures.
          }
          if (!cancelled) pollTimer = window.setTimeout(() => void poll(), 2000)
        }
        pollTimer = window.setTimeout(() => void poll(), 2000)
      } catch {
        if (cancelled) return
        setError(t("err.giftSave"))
        setStep("package")
        started.current = false
      }
    })()

    return () => {
      cancelled = true
      if (pollTimer) window.clearTimeout(pollTimer)
    }
    // ambient.volume intentionally omitted: slider changes must not cancel polling.
  }, [step, answers, businessIdea, cardCode, cardLabel, cardLink, note, pack, recipientName, senderName, template])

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
    // Desktop compose stays on the hero; only phones still scroll to a below-fold form.
    if (viewLayout !== "below" || !narrow) return
    const onScroll = () => {
      // Fade early so the hero title never stacks under fixed Pitch Moon + volume chrome.
      const faded = window.scrollY > 36
      setHeroFaded(faded)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [viewLayout, narrow])

  useEffect(() => {
    if (!error) return
    const node = continueCueRef.current ?? alertRef.current
    // Scroll the alert + Continue group into the create-card viewport together.
    node?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [error])

  async function onBrief(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    if (!recipientName.trim()) {
      setError(t("err.enterName"))
      return
    }
    if (businessIdea.trim().length < IDEA_MIN) {
      setError(t("err.ideaShort"))
      return
    }
    setPending(true)
    try {
      const cached = await loadQuestions()
      if (!cached?.questions.length) {
        setError(t("err.questions"))
        return
      }
      setGiftCards(cached.giftCards)
      setQuestions(cached.questions)
      setAnswers(cached.questions.map((_, index) => answers[index] ?? ""))
      setAskIndex(0)
      setStep("ask")
    } catch (err) {
      setError(localizeError(err instanceof Error ? err.message : undefined, "err.questions"))
    } finally {
      setPending(false)
    }
  }

  function nextAfterQuestions() {
    // Note (and optional gift card) always come after the questions.
    setStep("card")
  }

  function selectTemplate(next: TemplateId) {
    // Hint text lives in the textarea placeholder only; do not fill the value.
    setTemplate(next)
    setError("")
  }

  function continueFromCard() {
    setError("")
    if (!note.trim()) {
      setError(t("err.addNote"))
      return
    }
    setStep("package")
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

  async function shareLink() {
    if (!done || !canShare) return
    try {
      await navigator.share({
        url: done.url,
        title: "Pitch Moon",
        text: t("ready.shareText"),
      })
    } catch {
      // User cancelled or share failed; keep the page as-is.
    }
  }

  const building = done?.gift.status === "building"
  const finished = Boolean(done && done.gift.status !== "building")
  const showParcel = step === "package" || step === "send" || Boolean(done)
  const flight = building || (step === "send" && !done) ? "rising" : finished ? "settled" : "idle"
  const rising = flight === "rising"
  const showParcelPreview = showParcel && !rising
  const skyWatching = rising
  const giftReady = finished && Boolean(done)
  const desktopCompose = !narrow && composeOpen && !skyWatching && !giftReady

  useEffect(() => {
    if (skyWatching || giftReady) setComposeOpen(false)
  }, [skyWatching, giftReady])

  useEffect(() => {
    if (!skyWatching) return
    window.scrollTo({ top: 0, behavior: "smooth" })
  }, [skyWatching])

  useEffect(() => {
    const watching = skyWatching || giftReady
    if (watching) document.body.dataset.sky = "watch"
    else delete document.body.dataset.sky
    return () => {
      delete document.body.dataset.sky
    }
  }, [skyWatching, giftReady])

  const scene = (
    <LandingScene
      variant="send"
      parallax={viewLayout === "overlay" || desktopCompose || !narrow ? "pointer" : "scroll+pointer"}
      flight={flight}
      pack={pack}
      showParcel={showParcel}
      tag={recipientName}
      from={senderName}
      soundOn={ambient.volume > 0}
      volume={ambient.volume}
    />
  )

  const readyStrip =
    giftReady && done ? (
      <div className="ready-strip">
        <p className="eyebrow">{t("ready.eyebrow")}</p>
        <p className="ready-strip-lede">
          {done.gift.status === "fallback"
            ? t("ready.starter")
            : done.gift.businessName
              ? t("ready.named", { name: done.gift.businessName })
              : t("ready.gift")}
        </p>
        {done.gift.status === "fallback" ? <p className="quiet">{t("ready.fallbackNote")}</p> : null}
        {done.gift.hasGiftCard ? <p className="quiet">{t("ready.giftCard")}</p> : null}
        <a className="primary ready-preview" href={done.url}>
          {t("ready.open")}
        </a>
        <p className="quiet ready-preview-cue">{t("ready.openCue")}</p>
        <p className="quiet">{t("ready.shareCue")}</p>
        <div className="link-row">
          <input ref={linkRef} type="url" readOnly value={done.url} aria-label={t("ready.linkAria")} />
          <button className="secondary" type="button" onClick={copyLink}>
            {copied ? t("ready.copied") : t("ready.copy")}
          </button>
          {canShare ? (
            <button className="secondary" type="button" onClick={shareLink}>
              {t("ready.share")}
            </button>
          ) : null}
        </div>
      </div>
    ) : null

  const formBody: ReactNode = (
    <>
          {error && step !== "brief" ? (
            <p className="alert" role="alert" ref={alertRef}>
              {error}
            </p>
          ) : null}
          {!done && step === "brief" ? (
            <>
              <p className="eyebrow">{t("brief.eyebrow")}</p>
              <h1>{t("hero.title")}</h1>
              <p className="lede">{t("brief.lede")}</p>
              <div className="brief-steps" aria-label={t("brief.stepsTitle")}>
                <p className="brief-steps-title">{t("brief.stepsTitle")}</p>
                <ol>
                  <li>{t("brief.step1")}</li>
                  <li>{t("brief.step2")}</li>
                  <li>{t("brief.step3")}</li>
                </ol>
              </div>
              <form onSubmit={onBrief} noValidate>
                <div className="name-row">
                  <label className="field">
                    {t("brief.theirName")}
                    <input type="text" value={recipientName} onChange={(event) => setRecipientName(event.target.value)} maxLength={80} required placeholder={t("brief.placeholderName")} />
                  </label>
                  <label className="field">
                    {t("brief.yourName")}
                    <input type="text" value={senderName} onChange={(event) => setSenderName(event.target.value)} maxLength={80} placeholder={t("brief.placeholderSender")} />
                  </label>
                </div>
                <fieldset className="choices">
                  <legend>{t("brief.starter")}</legend>
                  <div className="choice-row starters">
                    {CHOICES.map((choice) => (
                      <label key={choice.id}>
                        <input
                          type="radio"
                          name="template"
                          value={choice.id}
                          checked={template === choice.id}
                          onChange={() => selectTemplate(choice.id)}
                        />
                        {t(choice.labelKey)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="field">
                  {t("brief.idea")}
                  <textarea
                    value={businessIdea}
                    onChange={(event) => setBusinessIdea(event.target.value)}
                    rows={2}
                    maxLength={600}
                    minLength={IDEA_MIN}
                    required
                    placeholder={t(IDEA_HINTS[template])}
                  />
                </label>
                <div className="continue-cue" ref={continueCueRef}>
                  {error ? (
                    <p className="alert is-inline" role="alert">
                      {error}
                    </p>
                  ) : null}
                  <div className="actions">
                    <button className="primary" type="submit" disabled={pending}>
                      {pending ? t("brief.preparing") : t("brief.continue")}
                    </button>
                  </div>
                </div>
              </form>
            </>
          ) : null}
          {!done && step === "ask" ? (
            <>
              <p className="eyebrow">{t("ask.eyebrow", { n: askIndex + 1, total: questions.length })}</p>
              <h1 className="ask-heading">{translateQuestion(locale, questions[askIndex] ?? "")}</h1>
              <p className="quiet">{t("ask.optional")}</p>
              <label className="field">
                {t("ask.answer")}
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
                  {t("ask.back")}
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
                  {t("ask.skip")}
                </button>
                <button className="primary" type="button" onClick={() => (askIndex === questions.length - 1 ? nextAfterQuestions() : setAskIndex(askIndex + 1))}>
                  {t("ask.next")}
                </button>
              </div>
            </>
          ) : null}
          {!done && step === "card" ? (
            <>
              <p className="eyebrow">{t("card.eyebrow")}</p>
              <h1>{t("card.title")}</h1>
              <p className="lede">{t("card.lede")}</p>
              <label className="field">
                {t("brief.note")}
                <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={400} required placeholder={t(NOTE_HINTS[template])} />
              </label>
              {giftCards ? (
                <>
                  <p className="quiet">{t("card.giftOptional")}</p>
                  <label className="field">
                    {t("card.label")}
                    <input value={cardLabel} onChange={(event) => setCardLabel(event.target.value)} maxLength={80} placeholder={t("card.placeholderLabel")} />
                  </label>
                  <label className="field">
                    {t("card.link")}
                    <input value={cardLink} onChange={(event) => setCardLink(event.target.value)} maxLength={400} placeholder="https://" inputMode="url" />
                  </label>
                  <label className="field">
                    {t("card.code")}
                    <input value={cardCode} onChange={(event) => setCardCode(event.target.value)} maxLength={200} autoComplete="off" />
                  </label>
                </>
              ) : null}
              {error ? (
                <p className="alert is-inline" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="actions">
                <button className="secondary" type="button" onClick={() => setStep("ask")}>
                  {t("ask.back")}
                </button>
                <button className="primary" type="button" onClick={continueFromCard}>
                  {t("brief.continue")}
                </button>
              </div>
            </>
          ) : null}
          {!done && step === "package" ? (
            <>
              <p className="eyebrow">{t("pack.eyebrow")}</p>
              <h1>{t("pack.title")}</h1>
              <p className="quiet">{t("pack.quiet")}</p>
              <div className="parcel-preview" aria-hidden="true">
                <GiftArt choice={pack} tag={recipientName} from={senderName} />
              </div>
              <ChoiceRow
                legend={t("pack.paper")}
                kind="paper"
                options={PAPERS}
                value={pack.paper}
                onChange={(paper) => setPack({ ...pack, paper })}
              />
              <ChoiceRow
                legend={t("pack.ribbon")}
                kind="ribbon"
                options={RIBBONS}
                value={pack.ribbon}
                onChange={(ribbon) => setPack({ ...pack, ribbon })}
              />
              <ChoiceRow
                legend={t("pack.balloon")}
                kind="balloon"
                options={BALLOONS}
                value={pack.balloon}
                onChange={(balloon) => setPack({ ...pack, balloon })}
              />
              <div className="actions">
                <button className="secondary" type="button" onClick={() => setStep("card")}>
                  {t("ask.back")}
                </button>
                <button className="primary" type="button" onClick={() => setStep("send")}>
                  {t("pack.create")}
                </button>
              </div>
            </>
          ) : null}
          {!done && step === "send" ? (
            <>
              <p className="eyebrow">{t("send.eyebrow")}</p>
              <h1>{t("send.title")}</h1>
              <p className="quiet">{t("send.quiet")}</p>
              <p className="quiet spirit-cue">{t("send.journey")}</p>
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
      <div className="top-right-chrome">
        <LanguagePicker />
        <AudioDock {...ambient.dock} />
      </div>
    </>
  )

  const skyStatus = t("send.journey")

  if (viewLayout === "overlay") {
    return (
      <Shell wide create>
        {audio}
        <div className={`create-scene is-overlay${skyWatching ? " is-watching" : ""}`}>
          <div className="create-sky">{scene}</div>
          <Snow />
          {skyWatching ? <p className="sky-status">{skyStatus}</p> : null}
          {giftReady ? readyStrip : null}
          {!skyWatching && !giftReady ? (
            <div className="create-card">
              {formBody}
              <p className="layout-switch">
                <a href="/">{t("layout.below")}</a>
              </p>
            </div>
          ) : null}
        </div>
      </Shell>
    )
  }

  return (
    <Shell wide create>
      {audio}
      <div className={`create-page is-below${skyWatching ? " is-watching" : ""}${desktopCompose ? " is-composing" : ""}`}>
        <section className="parallax-hero-shell" aria-label={t("hero.valley")}>
          {scene}
          <Snow />
          {!skyWatching && !giftReady && !desktopCompose ? (
            <div className={`hero-copy${heroFaded ? " is-faded" : ""}`}>
              <h1 className="hero-title">{t("hero.title")}</h1>
              <p className="hero-lede">{t("hero.lede")}</p>
              <button
                className="primary hero-cta"
                type="button"
                onClick={() => {
                  if (narrow) {
                    document.getElementById("create")?.scrollIntoView({ behavior: "smooth", block: "start" })
                    return
                  }
                  setComposeOpen(true)
                }}
              >
                {t("hero.cta")}
              </button>
            </div>
          ) : null}
          {desktopCompose ? <div className="create-card">{formBody}</div> : null}
          {skyWatching ? <p className="sky-status">{skyStatus}</p> : null}
          {giftReady ? readyStrip : null}
        </section>
        {narrow && !skyWatching && !giftReady ? (
          <section id="create" className="create-below">
            <div className="create-panel">{formBody}</div>
          </section>
        ) : null}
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
  options: readonly (readonly [T, MessageKey])[]
  value: T
  onChange: (value: T) => void
}) {
  const t = useT()
  return (
    <fieldset className="choices">
      <legend>{legend}</legend>
      <div className="choice-row thumbs">
        {options.map(([id, labelKey]) => (
          <label key={id} className="thumb">
            <input type="radio" name={legend} value={id} checked={value === id} onChange={() => onChange(id)} />
            {kind === "paper" ? <PaperSwatch paper={id} /> : null}
            {kind === "ribbon" ? <RibbonSwatch ribbon={id} /> : null}
            {kind === "balloon" ? <BalloonSwatch balloon={id} /> : null}
            <span>{t(labelKey)}</span>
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
if (root) createRoot(root).render(
  <LocaleProvider>
    <CreatePage layout={detectLayout()} />
  </LocaleProvider>,
)
