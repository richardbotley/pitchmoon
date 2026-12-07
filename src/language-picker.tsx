import { useEffect, useId, useRef, useState } from "react"
import { LOCALE_LABELS, LOCALE_SHORT, LOCALES, useLocale, type Locale } from "./i18n.tsx"

export function LanguagePicker({ ink = false }: { ink?: boolean }) {
  const { locale, setLocale, t } = useLocale()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent | PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  function choose(next: Locale) {
    setLocale(next)
    setOpen(false)
  }

  return (
    <div className={`language-picker${ink ? " is-ink" : ""}${open ? " is-open" : ""}`} ref={rootRef}>
      <button
        type="button"
        className="language-picker-trigger"
        aria-label={t("lang.label")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">{LOCALE_SHORT[locale]}</span>
      </button>
      {open ? (
        <ul className="language-picker-menu" id={listId} role="listbox" aria-label={t("lang.label")}>
          {LOCALES.map((code) => (
            <li key={code} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={code === locale}
                className={code === locale ? "is-active" : undefined}
                onClick={() => choose(code)}
              >
                {LOCALE_LABELS[code]}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
