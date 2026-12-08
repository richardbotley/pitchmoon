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
      for (const match of source.html.matchAll(/\{\{(\w+)\}\}/g)) {
        assert.equal(match[1] in source.defaults, true, `${id} has unknown ${match[1]}`)
      }
      const rendered = renderTemplate(source.html, source.defaults)
      assert.doesNotMatch(rendered, /\{\{[a-zA-Z0-9]+\}\}/)
      assert.match(rendered, new RegExp(source.defaults.businessName))
      assert.doesNotMatch(rendered, /A note with the gift/)
    }
  })

  it("gives the blog starter a tall hero before the brand mast and nav", () => {
    const source = templateSources.blog
    const band = source.html.indexOf('class="band"')
    const mast = source.html.indexOf('class="mast"')
    const nav = source.html.indexOf('class="site-nav"')
    assert.ok(band > 0 && mast > band && nav > mast)
    assert.match(source.html, /height:\s*min\(48vw,\s*360px\)/)
    assert.match(source.html, /object-position:\s*center/)
    const rendered = renderTemplate(source.html, source.defaults)
    assert.match(rendered, /class="band"/)
    assert.match(rendered, new RegExp(source.defaults.businessName))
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

  it("builds each starter with a seeded picture, ribbon, and card sentences", () => {
    const samples = {
      shop: {
        BUSINESS_NAME: "Saturday Sourdough",
        TAGLINE: "Warm bread on Saturday mornings.",
        SUMMARY: "A neighbourhood bakery that bakes one day a week.",
        HIGHLIGHT_1: "Country loaves",
        HIGHLIGHT_2: "Seeded buns",
        HIGHLIGHT_3: "A bag of flour",
        RECIPIENT_NAME: "Ava",
        NOTE: "For Saturday mornings at your table.",
        SENDER_NAME: "Richard",
        DIRECTION: "market",
        ART_SEED: "1200",
      },
      portfolio: {
        BUSINESS_NAME: "North Room",
        TAGLINE: "Selected work.",
        SUMMARY: "A studio page with three recent pieces.",
        HIGHLIGHT_1: "A bakery identity",
        HIGHLIGHT_2: "A reading room",
        HIGHLIGHT_3: "Winter posters",
        RECIPIENT_NAME: "Mina",
        NOTE: "Your work, set out plainly.",
        DIRECTION: "night",
        ART_SEED: "880",
      },
      business: {
        BUSINESS_NAME: "Northwood Work",
        TAGLINE: "Steady help for the next step.",
        SUMMARY: "A clear page for the services, the approach, and how to begin.",
        HIGHLIGHT_1: "What we offer",
        HIGHLIGHT_2: "Clear next steps",
        HIGHLIGHT_3: "A way to get in touch",
        RECIPIENT_NAME: "Sam",
        NOTE: "A first page for the business.",
        DIRECTION: "lantern",
        ART_SEED: "440",
      },
      blog: {
        BUSINESS_NAME: "Field Journal",
        TAGLINE: "Notes from the week.",
        SUMMARY: "One essay and two shorter pieces.",
        HIGHLIGHT_1: "After the market",
        HIGHLIGHT_2: "A walk after rain",
        HIGHLIGHT_3: "What to keep",
        RECIPIENT_NAME: "Jo",
        NOTE: "The first page is yours.",
        DIRECTION: "journal",
        ART_SEED: "77",
      },
    }
    const arts = []
    for (const [id, env] of Object.entries(samples)) {
      const dir = mkdtempSync(join(tmpdir(), `pitchmoon-${id}-`))
      try {
        cpSync(`templates/${id}`, dir, { recursive: true })
        const result = spawnSync("node", ["build.mjs"], { cwd: dir, env: { ...process.env, ...env }, encoding: "utf8" })
        assert.equal(result.status, 0, result.stderr)
        const html = readFileSync(join(dir, "dist", "index.html"), "utf8")
        assert.doesNotMatch(html, /\{\{/)
        assert.match(html, new RegExp(env.BUSINESS_NAME))
        assert.match(html, /made as a gift on Pitch Moon/)
        assert.doesNotMatch(html, /pitchmoon-2883c1\.netlify\.app/)
        assert.match(html, /data:image\/svg\+xml/)
        assert.match(html, new RegExp(`A gift for ${env.RECIPIENT_NAME}`))
        const footer = html.slice(html.lastIndexOf("<footer"))
        assert.doesNotMatch(footer, /Made as a gift on Pitch Moon/)
        assert.doesNotMatch(footer, new RegExp(env.NOTE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
        assert.doesNotMatch(html, /A note with the gift/)
        assert.doesNotMatch(html, new RegExp(env.NOTE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
        if (id === "shop") {
          assert.match(html, /A gift for Ava, from Richard, made as a gift on Pitch Moon\./)
          assert.match(html, /Country loaves\. You can ask for this at Saturday Sourdough\./)
        }
        if (id === "blog") {
          assert.match(html, /After the market\. A shorter piece beside the main essay\./)
        }
        arts.push(html.match(/data:image\/svg\+xml[^"]+/)?.[0])
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }
    assert.equal(new Set(arts).size, 4)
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
