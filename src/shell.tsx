import type { ReactNode } from "react"

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="site-header">
        <a className="wordmark" href="/">
          <Star />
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

function Star() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path fill="#c6a15b" d="M8 0 L9.2 6.2 L16 8 L9.2 9.8 L8 16 L6.8 9.8 L0 8 L6.8 6.2 Z" />
    </svg>
  )
}
