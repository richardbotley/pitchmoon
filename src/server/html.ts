export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

export function renderTemplate(html: string, fields: Record<string, string>): string {
  return html.replace(/\{\{([a-zA-Z0-9]+)\}\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) return match
    return escapeHtml(fields[key] ?? "")
  })
}
