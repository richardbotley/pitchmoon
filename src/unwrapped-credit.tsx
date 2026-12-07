/** Apex richardbotley.com has no live DNS yet; use the Netlify host until it does. */
export const HIRE_HREF = "https://richardbotley.netlify.app/?ref=pitchmoon"

export const UNWRAPPED_LINE = "Built for Netlify Unwrapped 2026. Powered by Netlify Server and Agent Runners."
export const BITBALLOON_LINE = "The balloon is a small nod to BitBalloon, the 2013 project Netlify grew out of."

export function UnwrappedFooter() {
  return (
    <footer className="unwrapped-footer">
      <p>{UNWRAPPED_LINE}</p>
      <p className="unwrapped-footer-note">{BITBALLOON_LINE}</p>
    </footer>
  )
}

export function HireMeLink() {
  return (
    <a className="hire-me" href={HIRE_HREF} target="_blank" rel="noopener" aria-label="Hire Richard Botley, opens his website">
      Hire me
    </a>
  )
}
