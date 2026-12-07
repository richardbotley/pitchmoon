import { useState, type ReactNode } from "react"
import { useT } from "./i18n.tsx"
import { LanguagePicker } from "./language-picker.tsx"
import { HireMeLink } from "./unwrapped-credit.tsx"

export function Shell({
  children,
  wide = false,
  create = false,
}: {
  children: ReactNode
  wide?: boolean
  create?: boolean
}) {
  const t = useT()
  const [aboutOpen, setAboutOpen] = useState(false)

  if (create) {
    return (
      <div className="scene-shell">
        <div className="scene-chrome">
          <a className="wordmark scene-wordmark" href="/">
            <Logo />
            <span>Pitch Moon</span>
          </a>
        </div>
        <div className="about-corner">
          <button className="about-toggle" type="button" aria-expanded={aboutOpen} onClick={() => setAboutOpen((open) => !open)}>
            {t("about")}
          </button>
          {aboutOpen ? <AboutNote /> : null}
        </div>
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
        <LanguagePicker ink />
      </header>
      <div className="about-corner about-corner-ink">
        <button className="about-toggle about-toggle-ink" type="button" aria-expanded={aboutOpen} onClick={() => setAboutOpen((open) => !open)}>
          {t("about")}
        </button>
        {aboutOpen ? <AboutNote /> : null}
      </div>
      <main>
        <div className={wide ? "panel panel-wide" : "panel"}>{children}</div>
      </main>
    </>
  )
}

function AboutNote() {
  const t = useT()
  return (
    <div className="about-note" role="note">
      <p>{t("about.lede")}</p>
      <p>{t("about.privacy")}</p>
      <p>{t("about.music")}</p>
      <p className="about-credit">
        {t("about.madeBy")} <HireMeLink />
      </p>
    </div>
  )
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="#14281f" />
      {/* F1c: full cream moon with balloon higher on the left. */}
      <circle cx="16" cy="16" r="12" fill="#f6f1e7" />
      <circle cx="12" cy="11" r="6.2" fill="#8d3a45" />
      <circle cx="9.6" cy="8.8" r="1.8" fill="#f6f1e7" opacity="0.45" />
      <path d="M12 17.2 C12.4 19.2 12.8 20.6 13.4 21.8" fill="none" stroke="#c6a15b" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M11.2 21.6 L15.6 21.6 L15.6 25.8 L11.2 25.8 Z" fill="#c6a15b" />
      <path d="M13.4 21.6 L13.4 25.8" fill="none" stroke="#14281f" strokeWidth="1" opacity="0.4" />
      <path d="M12.2 21.6 C11.6 20.2 12.6 19.5 13.4 20.4 C14.2 19.5 15.2 20.2 14.6 21.6 Z" fill="#c6a15b" />
    </svg>
  )
}
