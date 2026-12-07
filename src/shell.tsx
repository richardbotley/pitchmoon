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
      {/* Tight crop: cream crescent fills the right. */}
      <circle cx="21" cy="17" r="13" fill="#f6f1e7" />
      <circle cx="27.5" cy="13.5" r="11.5" fill="#14281f" />
      {/* Berry balloon overlaps the crescent. */}
      <circle cx="11" cy="11.5" r="9.8" fill="#8d3a45" />
      <circle cx="7.6" cy="8.2" r="2.6" fill="#f6f1e7" opacity="0.4" />
      {/* Gold gift on the crescent tip, string from the balloon. */}
      <path d="M11 21.2 L14.2 24.2" fill="none" stroke="#c6a15b" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M12.2 23.2 L16.4 23.2 L16.4 27.6 L12.2 27.6 Z" fill="#c6a15b" />
      <path d="M14.3 23.2 L14.3 27.6" fill="none" stroke="#14281f" strokeWidth="1" opacity="0.35" />
      <path d="M13.1 23.2 C12.4 21.6 13.4 20.8 14.3 21.8 C15.2 20.8 16.2 21.6 15.5 23.2 Z" fill="#c6a15b" />
    </svg>
  )
}
