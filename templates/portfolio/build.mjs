import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { artDataUri, hashText, starterArt } from "./art.mjs"

const STARTER = "portfolio"
const DIRECTION = { shop: "market", portfolio: "night", business: "lantern", blog: "journal" }

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8")
const defaults = JSON.parse(readFileSync(new URL("./defaults.json", import.meta.url), "utf8"))

function pick(value, fallback) {
  if (typeof value === "string" && value.trim()) return value.trim()
  return fallback ?? ""
}

function sentence(title, name) {
  const text = String(title).replace(/\s+/g, " ").trim()
  if (!text) return ""
  if (/[.!?]$/.test(text) && text.length > 48) return text
  if (STARTER === "shop") return `${text}. You can ask for this at ${name}.`
  if (STARTER === "portfolio") return `${text}. A piece from the work of ${name}.`
  if (STARTER === "business") return `${text}. Ask ${name} how to begin.`
  return `${text}. A shorter piece beside the main essay.`
}

function ribbon(recipient, sender) {
  const who = recipient.trim() || "you"
  if (sender.trim()) return `A gift for ${who}, from ${sender.trim()}, made as a gift on Pitch Moon.`
  return `A gift for ${who}, made as a gift on Pitch Moon.`
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

const name = pick(process.env.BUSINESS_NAME, defaults.businessName)
const highlights = [1, 2, 3].map((n) => pick(process.env[`HIGHLIGHT_${n}`], defaults[`highlight${n}`]))
const bodies = [1, 2, 3].map((n) => {
  const explicit = process.env[`BODY_${n}`]
  if (explicit && explicit.trim()) return explicit.trim()
  if (process.env[`HIGHLIGHT_${n}`]) return sentence(highlights[n - 1], name)
  return defaults[`body${n}`] || sentence(highlights[n - 1], name)
})
const personalised = Boolean(process.env.BUSINESS_NAME && process.env.BUSINESS_NAME.trim())
const fields = {
  ...defaults,
  businessName: name,
  tagline: pick(process.env.TAGLINE, defaults.tagline),
  summary: pick(process.env.SUMMARY, defaults.summary),
  highlight1: highlights[0],
  highlight2: highlights[1],
  highlight3: highlights[2],
  body1: bodies[0],
  body2: bodies[1],
  body3: bodies[2],
  recipientName: pick(process.env.RECIPIENT_NAME, defaults.recipientName),
  note: pick(process.env.NOTE, defaults.note),
  hours: personalised ? pick(process.env.HOURS, "") : pick(process.env.HOURS, defaults.hours),
  ribbon: ribbon(pick(process.env.RECIPIENT_NAME, defaults.recipientName), process.env.SENDER_NAME || ""),
  imageCredit: pick(process.env.IMAGE_CREDIT, ""),
  creditHref: pick(process.env.CREDIT_HREF, ""),
  itemImage1: pick(process.env.ITEM_IMAGE_1, defaults.itemImage1 || ""),
  itemImage2: pick(process.env.ITEM_IMAGE_2, defaults.itemImage2 || ""),
  itemImage3: pick(process.env.ITEM_IMAGE_3, defaults.itemImage3 || ""),
  artSrc: pick(process.env.IMAGE_URL, "") || artDataUri(
    starterArt(
      process.env.DIRECTION || DIRECTION[STARTER],
      process.env.ART_SEED ? Number(process.env.ART_SEED) : hashText(`${name} ${pick(process.env.SUMMARY, defaults.summary)}`),
    ),
  ),
}

let rendered = html.replace(/\{\{([a-zA-Z0-9]+)\}\}/g, (match, key) => {
  if (!Object.prototype.hasOwnProperty.call(fields, key)) return match
  return escapeHtml(fields[key] ?? "")
})
if (!String(fields.creditHref ?? "").trim()) {
  rendered = rendered.replace(/[ \t]*<p class="credit"><a href="">[\s\S]*?<\/a><\/p>[ \t]*\n?/g, "")
}

mkdirSync(fileURLToPath(new URL("./dist/", import.meta.url)), { recursive: true })
writeFileSync(new URL("./dist/index.html", import.meta.url), rendered)
