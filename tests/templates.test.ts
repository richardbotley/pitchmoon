import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import { renderTemplate } from "../src/server/html.ts"
import { templateSources } from "../src/server/template-sources.ts"
import { TEMPLATE_IDS } from "../src/types.ts"

describe("starter templates", () => {
  it("fills every placeholder from the defaults", () => {
    for (const id of TEMPLATE_IDS) {
      const source = templateSources[id]
      const keys = Object.keys(source.defaults)
      for (const key of keys) {
        assert.match(source.html, new RegExp(`\\{\\{${key}\\}\\}`), `${id} missing ${key}`)
      }
      for (const match of source.html.matchAll(/\{\{(\w+)\}\}/g)) {
        assert.equal(match[1] in source.defaults, true, `${id} has unknown ${match[1]}`)
      }
      const rendered = renderTemplate(source.html, source.defaults)
      assert.doesNotMatch(rendered, /\{\{[a-zA-Z0-9]+\}\}/)
      assert.match(rendered, new RegExp(source.defaults.businessName))
    }
  })

  it("builds a personalised shop page from environment values", () => {
    const dir = mkdtempSync(join(tmpdir(), "pitchmoon-shop-"))
    try {
      cpSync("templates/shop", dir, { recursive: true })
      const result = spawnSync("node", ["build.mjs"], {
        cwd: dir,
        env: {
          ...process.env,
          BUSINESS_NAME: "Saturday <Sourdough>",
          TAGLINE: "Warm bread.",
          SUMMARY: "A bakery.",
          HIGHLIGHT_1: "Loaves",
          HIGHLIGHT_2: "Buns",
          HIGHLIGHT_3: "Flour",
          RECIPIENT_NAME: "Ava",
          NOTE: "For you.",
        },
        encoding: "utf8",
      })
      assert.equal(result.status, 0, result.stderr)
      const html = readFileSync(join(dir, "dist", "index.html"), "utf8")
      assert.match(html, /Saturday &lt;Sourdough&gt;/)
      assert.doesNotMatch(html, /\{\{businessName\}\}/)
      assert.doesNotMatch(html, /<Sourdough>/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("builds the starter when no values are set", () => {
    const dir = mkdtempSync(join(tmpdir(), "pitchmoon-blog-"))
    try {
      cpSync("templates/blog", dir, { recursive: true })
      const result = spawnSync("node", ["build.mjs"], {
        cwd: dir,
        env: { PATH: process.env.PATH },
        encoding: "utf8",
      })
      assert.equal(result.status, 0, result.stderr)
      const html = readFileSync(join(dir, "dist", "index.html"), "utf8")
      assert.match(html, /Field Notes/)
      assert.doesNotMatch(html, /\{\{/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
