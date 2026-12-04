import { useRef, useState, type FormEvent } from "react"
import { createRoot } from "react-dom/client"
import { Shell } from "./shell.tsx"
import type { GiftResponse, TemplateChoice } from "./types.ts"
import "./styles.css"

const CHOICES: Array<{ id: TemplateChoice; label: string }> = [
  { id: "auto", label: "Choose for me" },
  { id: "shop", label: "Shop" },
  { id: "portfolio", label: "Portfolio" },
  { id: "waitlist", label: "Waitlist" },
  { id: "blog", label: "Blog" },
]

function CreatePage() {
  const [recipientName, setRecipientName] = useState("")
  const [businessIdea, setBusinessIdea] = useState("")
  const [note, setNote] = useState("")
  const [template, setTemplate] = useState<TemplateChoice>("auto")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState<GiftResponse | null>(null)
  const [copied, setCopied] = useState(false)
  const linkRef = useRef<HTMLInputElement>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    const name = recipientName.trim()
    const idea = businessIdea.trim()
    const message = note.trim()
    if (!name) {
      setError("Enter their name.")
      return
    }
    if (idea.length < 8) {
      setError("Describe the idea in a few words.")
      return
    }
    if (!message) {
      setError("Add a short note.")
      return
    }
    setPending(true)
    try {
      const response = await fetch("/api/gifts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recipientName: name,
          businessIdea: idea,
          note: message,
          template,
        }),
      })
      const body = (await response.json()) as GiftResponse & { error?: string }
      if (!response.ok) {
        setError(body.error || "The gift could not be saved.")
        return
      }
      setDone(body)
    } catch {
      setError("The gift could not be saved.")
    } finally {
      setPending(false)
    }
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

  if (done) {
    return (
      <Shell>
        <p className="eyebrow">Ready</p>
        <h1>The gift is ready</h1>
        <p className="lede">Send this link to {done.gift.recipientName}.</p>
        {done.gift.status === "fallback" ? (
          <p className="alert">
            The personalised page did not finish in time. The link still opens the starter page and a few name ideas.
          </p>
        ) : (
          <p className="quiet">The page will ask them to unwrap it.</p>
        )}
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
      </Shell>
    )
  }

  return (
    <Shell>
      <p className="eyebrow">A Christmas gift</p>
      <h1>Give a website</h1>
      <p className="lede">
        Write their name, the idea, and a short note. They unwrap a one-page site, and they can deploy it into their own
        account if they want to keep it.
      </p>
      <form onSubmit={onSubmit}>
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        <label className="field">
          Their name
          <input
            type="text"
            name="recipientName"
            autoComplete="name"
            maxLength={80}
            value={recipientName}
            onChange={(event) => setRecipientName(event.target.value)}
            placeholder="Ava Laurent"
            required
          />
        </label>
        <label className="field">
          The idea
          <textarea
            name="businessIdea"
            rows={2}
            maxLength={600}
            value={businessIdea}
            onChange={(event) => setBusinessIdea(event.target.value)}
            placeholder="A Saturday sourdough bakery for the neighbourhood"
            required
          />
        </label>
        <label className="field">
          A note
          <textarea
            name="note"
            rows={2}
            maxLength={400}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="You keep talking about this. Here it is as a page."
            required
          />
        </label>
        <fieldset className="choices">
          <legend>
            Starter <span className="hint">Choose for me matches the idea to a shop, portfolio, waitlist, or blog.</span>
          </legend>
          <div className="choice-row">
            {CHOICES.map((choice) => (
              <label key={choice.id}>
                <input
                  type="radio"
                  name="template"
                  value={choice.id}
                  checked={template === choice.id}
                  onChange={() => setTemplate(choice.id)}
                />
                {choice.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="actions">
          <button className="primary" type="submit" disabled={pending}>
            {pending ? "Creating the gift" : "Create gift"}
          </button>
        </div>
      </form>
    </Shell>
  )
}

const root = document.getElementById("root")
if (root) createRoot(root).render(<CreatePage />)
