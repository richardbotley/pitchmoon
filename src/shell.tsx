import type { ReactNode } from "react"

export function Shell({ children, wide = false, create = false }: { children: ReactNode; wide?: boolean; create?: boolean }) {
  return (
    <>
      <header className="site-header">
        <a className="wordmark" href="/">
          <Logo />
          <span>Pitch Moon</span>
        </a>
        <p>A festive gift</p>
      </header>
      <main className={create ? "create-main" : undefined}>
        <div className={wide || create ? "panel panel-wide" : "panel"}>{children}</div>
      </main>
      <footer className="site-footer">Built by Richard</footer>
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
