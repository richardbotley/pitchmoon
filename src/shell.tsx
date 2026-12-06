import { useState, type ReactNode } from "react"

export function Shell({
  children,
  wide = false,
  create = false,
}: {
  children: ReactNode
  wide?: boolean
  create?: boolean
}) {
  const [aboutOpen, setAboutOpen] = useState(false)

  if (create) {
    return (
      <div className="scene-shell">
        <div className="scene-chrome">
          <a className="wordmark scene-wordmark" href="/">
            <Logo />
            <span>Pitch Moon</span>
          </a>
          <button className="about-toggle" type="button" aria-expanded={aboutOpen} onClick={() => setAboutOpen((open) => !open)}>
            About
          </button>
        </div>
        {aboutOpen ? (
          <p className="about-note" role="note">
            A winter gift that turns an idea into a live site.
          </p>
        ) : null}
        <main className="scene-main">{children}</main>
      </div>
    )
  }

  return (
    <>
      <header className="site-header is-compact">
        <a className="wordmark" href="/">
          <Logo />
          <span>Pitch Moon</span>
        </a>
        <p>A winter gift</p>
      </header>
      <main>
        <div className={wide ? "panel panel-wide" : "panel"}>{children}</div>
      </main>
      <p className="corner-credit">Built by Richard</p>
    </>
  )
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="#14281f" />
      <circle cx="20" cy="15" r="11" fill="#f6f1e7" />
      <circle cx="24.5" cy="12.5" r="9" fill="#14281f" />
      <ellipse cx="11" cy="12" rx="8" ry="9.5" fill="#8d3a45" />
      <ellipse cx="8.2" cy="8.8" rx="2.2" ry="3.2" fill="#f6f1e7" opacity="0.35" />
      <path d="M8.4 20.8 L11 24.2 L13.6 20.8 Z" fill="#c6a15b" />
      <path d="M11 24.2 C13.4 27.4 9.2 29.6 12.2 32" fill="none" stroke="#f6f1e7" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
