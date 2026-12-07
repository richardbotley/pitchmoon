import { LOCALE_LABELS, LOCALES, useLocale, type Locale } from "./i18n.tsx"

export function LanguagePicker({ ink = false }: { ink?: boolean }) {
  const { locale, setLocale, t } = useLocale()
  return (
    <label className={`language-picker${ink ? " is-ink" : ""}`}>
      <span className="visually-hidden">{t("lang.label")}</span>
      <select
        value={locale}
        aria-label={t("lang.label")}
        onChange={(event) => setLocale(event.target.value as Locale)}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {LOCALE_LABELS[code]}
          </option>
        ))}
      </select>
    </label>
  )
}
