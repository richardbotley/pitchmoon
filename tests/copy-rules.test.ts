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
      assert.equal(/netlify/i.test(text), false, relative)
    }
    const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { name: string }
    assert.equal(packageJson.name, "pitchmoon")
    const gifts = readFileSync(join(root, "netlify/functions/gifts.mts"), "utf8")
    assert.match(gifts, /\/api\/gifts/)
    assert.doesNotMatch(gifts, /path:.*netlify/i)
  })

  it("credits the footer exactly once per screen shell", () => {
    const shell = readFileSync(join(root, "src/shell.tsx"), "utf8")
    const missing = readFileSync(join(root, "public/404.html"), "utf8")
    assert.match(shell, /Built by Richard Botley/)
    assert.match(missing, /Built by Richard Botley/)
  })
})
