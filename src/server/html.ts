export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

export function renderTemplate(html: string, fields: Record<string, string>): string {
  const rendered = html.replace(/\{\{([a-zA-Z0-9]+)\}\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) return match
    return escapeHtml(fields[key] ?? "")
  })
  return omitEmptyCredit(rendered, fields.creditHref)
}

/** Drop the photo-credit paragraph when there is no credit URL. Templates' build.mjs copies this. */
export function omitEmptyCredit(html: string, creditHref: string | undefined): string {
  if (creditHref === undefined || creditHref.trim()) return html
  return html.replace(/[ \t]*<p class="credit"><a href="">[\s\S]*?<\/a><\/p>[ \t]*\n?/g, "")
}
