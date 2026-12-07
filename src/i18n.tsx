import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { catalogs, type MessageKey } from "./messages.ts"
import { LOCALE_LABELS, LOCALE_SHORT, LOCALES, readLocale, writeLocale, type Locale } from "./locale-prefs.ts"

export type { Locale, MessageKey }
export { LOCALE_LABELS, LOCALE_SHORT, LOCALES }

type Vars = Record<string, string | number>

type LocaleContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: MessageKey, vars?: Vars) => string
}

const LocaleContext = createContext<LocaleContextValue | null>(null)

function format(template: string, vars?: Vars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = vars[name]
    return value == null ? `{${name}}` : String(value)
  })
}

export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const table = catalogs[locale] ?? catalogs.en
  const raw = table[key] ?? catalogs.en[key] ?? key
  return format(raw, vars)
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => (typeof window === "undefined" ? "en" : readLocale()))

  useEffect(() => {
    document.documentElement.lang = locale === "pt-BR" ? "pt-BR" : locale
  }, [locale])

  const value = useMemo<LocaleContextValue>(() => {
    return {
      locale,
      setLocale: (next) => {
        writeLocale(next)
        setLocaleState(next)
      },
      t: (key, vars) => translate(locale, key, vars),
    }
  }, [locale])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error("useLocale needs LocaleProvider")
  return ctx
}

export function useT() {
  return useLocale().t
}
