import { useT } from "./i18n.tsx"

export const HIRE_HREF = "https://richardbotley.com/?ref=pitchmoon"

export function HireMeLink() {
  const t = useT()
  return (
    <a className="hire-me" href={HIRE_HREF} target="_blank" rel="noopener" aria-label={t("hire.aria")}>
      {t("hire.me")}
    </a>
  )
}
