export type Locale = "en" | "pt-BR" | "es" | "de"

export const LOCALES: readonly Locale[] = ["en", "pt-BR", "es", "de"]

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  "pt-BR": "Português (Brasil)",
  es: "Español",
  de: "Deutsch",
}

export const LOCALE_SHORT: Record<Locale, string> = {
  en: "EN",
  "pt-BR": "PT",
  es: "ES",
  de: "DE",
}

const KEY = "pitchmoon-lang"

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "pt-BR" || value === "es" || value === "de"
}

export function readLocale(): Locale {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (isLocale(raw)) return raw
  } catch {
    // Storage blocked.
  }
  return "en"
}

export function writeLocale(locale: Locale) {
  try {
    window.localStorage.setItem(KEY, locale)
  } catch {
    // Storage blocked.
  }
}
