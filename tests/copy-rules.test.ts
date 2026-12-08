import assert from "node:assert/strict"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

const root = new URL("..", import.meta.url).pathname

function filesUnder(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist" || entry === ".git" || entry === ".netlify" || entry === "template-sources.ts") continue
    const path = join(dir, entry)
    const info = statSync(path)
    if (info.isDirectory()) out.push(...filesUnder(path))
    else out.push(path)
  }
  return out
}

describe("copy rules", () => {
  it("does not use an em dash or the forbidden product name", () => {
    const files = filesUnder(root).filter((path) => !path.includes(`${join("src", "server", "template-sources.ts")}`))
    const offenders: string[] = []
    for (const path of files) {
      if (path.endsWith(".png") || path.endsWith(".woff2")) continue
      const text = readFileSync(path, "utf8")
      const banned = ["intent", "domains"].join("")
      if (text.includes("\u2014") || text.includes("\u2013") || text.toLowerCase().includes(banned)) {
        offenders.push(path)
      }
    }
    assert.deepEqual(offenders, [])
  })

  it("keeps the host name out of product routes and screen copy", () => {
    const uiFiles = [
      "index.html",
      "unwrap.html",
      "public/404.html",
      "src/create.tsx",
      "src/unwrap.tsx",
      "src/shell.tsx",
      "src/styles.css",
    ]
    for (const relative of uiFiles) {
      let text = readFileSync(join(root, relative), "utf8")
      text = text.replaceAll("https://www.netlify.com/img/deploy/button.svg", "")
      text = text.replaceAll("Deploy to Netlify", "")
      text = text.replaceAll("/.netlify/images", "")
      text = text.replaceAll("Built on Netlify", "")
      text = text.replaceAll("A live preview, hosted on Netlify.", "")
      text = text.replaceAll(
        "This gift is a website starter you can edit yourself. Deploy it into your own Netlify account, change the copy and layout, and Netlify hosts it for you. Add a domain there whenever you are ready.",
        "",
      )
      text = text.replaceAll(
        "This needs a free Netlify account. Netlify will ask you to sign in with GitHub.",
        "",
      )
      text = text.replaceAll(
        "Names that looked free when this gift was made. You can buy one on Netlify after you deploy, and Netlify checks the price and availability again at that moment.",
        "",
      )
      text = text.replaceAll("Netlify Server", "")
      text = text.replaceAll("Netlify Unwrapped", "")
      text = text.replaceAll("Netlify Unwrapped 2026", "")
      text = text.replaceAll("Agent Runners", "")
      text = text.replaceAll(
        "Names, notes, and the idea are stored in Netlify Blobs so the gift link can open. An email is saved only if someone asks for GitHub help, and it is used to send that guidance. A gift card link or code, if added, stays hidden until the recipient unwraps it. Nothing is sold.",
        "",
      )
      text = text.replaceAll(
        "Netlify is the platform that hosts this gift. The pieces below are what built the page.",
        "",
      )
      text = text.replaceAll("Netlify Server kept that count.", "")
      text = text.replaceAll(
        "Netlify hosts this preview and publishes the page when you deploy it. After you claim the site, it lives in your account. You can buy a domain there when you want one.",
        "",
      )
      text = text.replaceAll(
        "Give someone a one-page website for their business idea. They unwrap it under the moon and deploy it to their own Netlify account.",
        "",
      )
      assert.equal(/netlify/i.test(text), false, relative)
    }
    const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { name: string }
    assert.equal(packageJson.name, "pitchmoon")
    const server = readFileSync(join(root, "netlify/server/index.ts"), "utf8")
    assert.match(server, /\/api\/gifts/)
    assert.match(server, /\/g\/\*/)
    assert.doesNotMatch(server, /path:.*netlify/i)
  })

  it("credits the footer exactly once per screen shell", () => {
    const shell = readFileSync(join(root, "src/shell.tsx"), "utf8")
    const missing = readFileSync(join(root, "public/404.html"), "utf8")
    const credit = readFileSync(join(root, "src/unwrapped-credit.tsx"), "utf8")
    const unwrap = readFileSync(join(root, "src/unwrap.tsx"), "utf8")
    const messages = readFileSync(join(root, "src/messages.ts"), "utf8")
    assert.match(shell, /t\("about\.madeBy"\)/)
    assert.match(messages, /"about\.madeBy": "Made by Richard"/)
    assert.equal((messages.match(/"about\.madeBy": "Made by Richard"/g) ?? []).length, 1)
    assert.match(missing, /Built by Richard/)
    assert.doesNotMatch(shell, /Made by Richard Botley/)
    assert.doesNotMatch(missing, /Built by Richard Botley/)
    assert.match(credit, /t\("hire\.me"\)/)
    assert.match(messages, /"hire\.me": "Hire me"/)
    assert.match(credit, /richardbotley\.com\/"/)
    assert.doesNotMatch(credit, /ref=pitchmoon/)
    assert.match(unwrap, /t\("how\.summary"\)/)
    assert.match(messages, /"how\.summary": "Netlify Unwrapped"/)
    assert.match(unwrap, /t\("how\.runnerNo"\)/)
    assert.match(messages, /"how\.runnerNo": "Not used for this gift\. The starter copy was used\."/)
    assert.doesNotMatch(unwrap, /questions coming from the Runner/i)
  })

  it("keeps locale catalogs complete and free of banned punctuation", async () => {
    const { catalogs, en } = await import("../src/messages.ts")
    const enKeys = Object.keys(en).sort()
    const banned = ["intent", "domains"].join("")
    for (const [locale, table] of Object.entries(catalogs)) {
      assert.deepEqual(Object.keys(table).sort(), enKeys, locale)
      for (const [key, value] of Object.entries(table)) {
        assert.equal(value.includes("\u2014"), false, `${locale}:${key} em dash`)
        assert.equal(value.includes("\u2013"), false, `${locale}:${key} en dash`)
        assert.equal(value.toLowerCase().includes(banned), false, `${locale}:${key} forbidden name`)
      }
    }
    assert.equal(catalogs.en["about.madeBy"], "Made by Richard")
    assert.equal(catalogs.en["hire.me"], "Hire me")
    assert.equal(catalogs.en["how.summary"], "Netlify Unwrapped")
  })
})
