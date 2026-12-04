import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8")
const defaults = JSON.parse(readFileSync(new URL("./defaults.json", import.meta.url), "utf8"))

const fromEnv = {
  businessName: process.env.BUSINESS_NAME,
  tagline: process.env.TAGLINE,
  summary: process.env.SUMMARY,
  highlight1: process.env.HIGHLIGHT_1,
  highlight2: process.env.HIGHLIGHT_2,
  highlight3: process.env.HIGHLIGHT_3,
  recipientName: process.env.RECIPIENT_NAME,
  note: process.env.NOTE,
}

function valueFor(key) {
  const fromHost = fromEnv[key]
  if (typeof fromHost === "string" && fromHost.trim()) return fromHost.trim()
  return defaults[key] ?? ""
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

const rendered = html.replace(/\{\{([a-zA-Z0-9]+)\}\}/g, (match, key) => {
  if (!Object.prototype.hasOwnProperty.call(defaults, key) && !Object.prototype.hasOwnProperty.call(fromEnv, key)) {
    return match
  }
  return escapeHtml(valueFor(key))
})

const dist = fileURLToPath(new URL("./dist/", import.meta.url))
mkdirSync(dist, { recursive: true })
writeFileSync(new URL("./dist/index.html", import.meta.url), rendered)
