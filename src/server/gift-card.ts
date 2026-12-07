import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"
import { readEnv } from "./env.ts"

const TRUSTED_SUFFIXES = ["netlify.com", "amazon.com", "amazon.co.uk", "apple.com"]

export type GiftLinkCheck = { ok: true; href: string; host: string; trusted: boolean } | { ok: false; error: string }

export function giftCardKey(): Buffer | null {
  const raw = readEnv("GIFT_CARD_ENCRYPTION_KEY")
  if (!raw || raw.length < 16) return null
  return createHash("sha256").update(raw).digest()
}

export function giftCardsEnabled(): boolean {
  return giftCardKey() !== null
}

export function encryptSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, encrypted]).toString("base64")
}

export function decryptSecret(payload: string, key: Buffer): string | null {
  try {
    const bytes = Buffer.from(payload, "base64")
    if (bytes.length < 29) return null
    const iv = bytes.subarray(0, 12)
    const tag = bytes.subarray(12, 28)
    const encrypted = bytes.subarray(28)
    const decipher = createDecipheriv("aes-256-gcm", key, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8")
  } catch {
    return null
  }
}

export function checkGiftLink(value: string): GiftLinkCheck {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return { ok: false, error: "Use an https link." }
  }
  if (url.protocol !== "https:") return { ok: false, error: "Use an https link." }
  if (url.username || url.password) return { ok: false, error: "That link is not allowed." }
  const host = url.hostname.toLowerCase()
  if (!host || host === "localhost" || host.endsWith(".local")) return { ok: false, error: "That link is not allowed." }
  if (host.includes("xn--")) return { ok: false, error: "That link is not allowed." }
  if (isIpLiteral(host)) return { ok: false, error: "That link is not allowed." }
  const trusted = TRUSTED_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
  return { ok: true, href: url.toString(), host, trusted }
}

function isIpLiteral(host: string): boolean {
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return true
  if (host.startsWith("[") && host.endsWith("]")) return true
  if (host.includes(":")) return true
  return false
}
