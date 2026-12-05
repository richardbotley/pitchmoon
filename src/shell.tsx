import type { ReactNode } from "react"

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="site-header">
        <a className="wordmark" href="/">
          <Logo />
          <span>Pitchmoon</span>
        </a>
        <p>A Christmas gift</p>
      </header>
      <main>
        <div className="panel">{children}</div>
      </main>
      <footer className="site-footer">Built by Richard Botley</footer>
    </>
  )
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
      <circle cx="22" cy="9" r="6" fill="#f6f1e7" />
      <circle cx="24.4" cy="8" r="5" fill="#14281f" />
      <path d="M10 20c-3.4 0-4.4-4.6 0-6.1 4.4-1.5 4.4 6.1 0 6.1z" fill="#8d3a45" />
      <path d="M8.6 20.2 L10 22.4 L11.4 20.2 Z" fill="#c6a15b" />
      <path d="M10 22.4 C11.4 25.2 8 27.2 10.6 30" fill="none" stroke="#f6f1e7" strokeWidth="0.9" />
    </svg>
  )
}
