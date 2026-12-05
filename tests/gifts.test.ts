import assert from "node:assert/strict"
import { afterEach, describe, it } from "node:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileGiftStore, netlifyGiftStore } from "../src/server/blobs.ts"
import { createPersonaliser } from "../src/server/personalise.ts"
import { createGift, claimGift, getGift } from "../src/server/gifts.ts"
import { localNames } from "../src/server/names.ts"
import { chooseTemplate } from "../src/server/templates.ts"
import { memoryStore } from "../src/server/store.ts"
import { deployUrlFor } from "../src/server/deploy.ts"
import { resolveSiteUrl } from "../src/server/env.ts"
import type { GiftRecord } from "../src/server/store.ts"
import type { Personaliser } from "../src/server/personalise.ts"

const idea = "A Saturday sourdough bakery for the neighbourhood"
const note = "You keep talking about this. Here it is as a page."

const envKeys = [
  "SITE_URL",
  "AGENT_RUNNERS_ENABLED",
  "NETLIFY_AUTH_TOKEN",
  "AGENT_RUNNER_SITE_ID",
  "PERSONALISATION_STUB_MODE",
  "DEPLOY_REPOSITORY_URL",
]

const savedEnv = new Map<string, string | undefined>()

function saveEnv() {
  for (const key of envKeys) savedEnv.set(key, process.env[key])
}

function restoreEnv() {
  for (const [key, value] of savedEnv) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

afterEach(() => {
  restoreEnv()
})

function options(overrides: { siteUrl?: string; deployRepositoryUrl?: string | null; now?: () => string } = {}) {
  return {
    siteUrl: overrides.siteUrl ?? "https://gifts.example",
    deployRepositoryUrl:
      overrides.deployRepositoryUrl === undefined
        ? "https://github.com/richardbotley/pitchmoon"
        : overrides.deployRepositoryUrl,
    now: overrides.now ?? (() => "2026-12-04T12:00:00.000Z"),
  }
}

describe("names and templates", () => {
  it("builds a short name from the idea", () => {
    const names = localNames(idea)
    assert.equal(names[0], "Saturday Sourdough")
    assert.equal(names.length, 4)
    assert.match(names[1], /Sourdough/)
  })

  it("matches a bakery to the shop starter", () => {
    assert.equal(chooseTemplate(idea), "shop")
    assert.equal(chooseTemplate("A weekly newsletter about bread ovens"), "blog")
    assert.equal(chooseTemplate("A photographer portfolio"), "portfolio")
    assert.equal(chooseTemplate("A waitlist for the launch"), "waitlist")
  })
})

describe("create, read, claim", () => {
  it("creates a ready gift with the stub and an escaped preview", async () => {
    saveEnv()
    delete process.env.AGENT_RUNNERS_ENABLED
    const calls: string[] = []
    const personaliser = createPersonaliser({
      fetch: async () => {
        calls.push("fetch")
        throw new Error("fetch should not be called")
      },
    })
    const store = memoryStore()
    const created = await createGift(
      store,
      personaliser,
      {
        recipientName: "Ava Laurent <admin>",
        businessIdea: idea,
        note: note + " <script>alert(1)</script>",
        template: "auto",
      },
      options(),
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    assert.equal(calls.length, 0)
    assert.equal(created.body.gift.status, "ready")
    assert.equal(created.body.gift.templateId, "shop")
    assert.equal(created.body.gift.businessName, "Saturday Sourdough")
    assert.match(created.body.url, /^https:\/\/gifts\.example\/g\/[0-9a-f-]{36}$/)
    assert.match(created.body.gift.deployUrl ?? "", /create_from_path=templates(%2F|\/)shop/)
    assert.match(created.body.gift.deployUrl ?? "", /BUSINESS_NAME=/)
    assert.doesNotMatch(created.body.gift.deployUrl ?? "", /<script>/)

    const saved = await store.get(created.body.gift.id)
    assert.equal(saved?.source, "stub")
    assert.match(saved?.previewHtml ?? "", /Saturday Sourdough/)
    assert.match(saved?.previewHtml ?? "", /Ava Laurent &lt;admin&gt;/)
    assert.doesNotMatch(saved?.previewHtml ?? "", /A note with the gift/)
    assert.doesNotMatch(saved?.previewHtml ?? "", /<script>alert/)
    assert.doesNotMatch(saved?.previewHtml ?? "", /<script>alert\(1\)<\/script>/)

    const loaded = await getGift(store, created.body.gift.id, options())
    assert.equal(loaded?.gift.businessName, "Saturday Sourdough")

    const claimed = await claimGift(store, created.body.gift.id, options())
    assert.equal(claimed?.gift.claimedAt, "2026-12-04T12:00:00.000Z")
    const again = await claimGift(store, created.body.gift.id, options({ now: () => "2026-12-05T00:00:00.000Z" }))
    assert.equal(again?.gift.claimedAt, "2026-12-04T12:00:00.000Z")
  })

  it("keeps an explicit starter when the idea suggests another", async () => {
    const store = memoryStore()
    const created = await createGift(
      store,
      createPersonaliser(),
      { recipientName: "Ava", businessIdea: idea, note, template: "blog" },
      options({ deployRepositoryUrl: null }),
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    assert.equal(created.body.gift.templateId, "blog")
    assert.equal(created.body.gift.deployUrl, null)
  })

  it("saves a fallback with name ideas and the untouched starter", async () => {
    const store = memoryStore()
    const personaliser: Personaliser = {
      async personalise() {
        return { ok: false, reason: "timeout", message: "too slow" }
      },
    }
    const created = await createGift(
      store,
      personaliser,
      { recipientName: "Ava", businessIdea: idea, note, template: "shop" },
      options(),
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    assert.equal(created.body.gift.status, "fallback")
    assert.equal(created.body.gift.businessName, null)
    assert.deepEqual(created.body.gift.nameIdeas, localNames(idea))
    assert.equal(created.body.gift.domains.length, 0)
    assert.match(created.body.gift.artSvg, /<svg/)
    const saved = await store.get(created.body.gift.id)
    assert.equal(saved?.source, "fallback")
    assert.match(saved?.previewHtml ?? "", /The Corner Shop/)
    assert.doesNotMatch(saved?.previewHtml ?? "", /sourdough/i)
    assert.doesNotMatch(saved?.previewHtml ?? "", /\{\{businessName\}\}/)
    assert.equal(created.body.gift.deployUrl?.includes("#"), false)
  })

  it("publishes only free names and reads them back without another lookup", async () => {
    const store = memoryStore()
    let calls = 0
    const personaliser: Personaliser = {
      async personalise() {
        return { ok: false, reason: "timeout", message: "too slow" }
      },
    }
    const created = await createGift(
      store,
      personaliser,
      { recipientName: "Ava", businessIdea: idea, note, template: "shop" },
      {
        ...options(),
        checkDomains: async (hosts) => {
          calls += 1
          return hosts.slice(0, 3).map((host, index) => ({
            host,
            status: index === 1 ? ("taken" as const) : ("available" as const),
            searchUrl: `https://www.namecheap.com/domains/registration/results/?domain=${host}`,
          }))
        },
      },
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    assert.equal(calls, 1)
    assert.deepEqual(
      created.body.gift.domains.map((domain) => domain.host),
      created.body.gift.domains.filter((domain) => domain.status === "available").map((domain) => domain.host),
    )
    assert.equal(created.body.gift.domains.length, 2)
    assert.ok(created.body.gift.domains.every((domain) => domain.searchUrl === ""))
    const loaded = await getGift(store, created.body.gift.id, options())
    assert.equal(calls, 1)
    assert.equal(loaded?.gift.domains.length, 2)
  })

  it("falls back when personalisation throws", async () => {
    const store = memoryStore()
    const personaliser: Personaliser = {
      async personalise() {
        throw new Error("boom")
      },
    }
    const created = await createGift(
      store,
      personaliser,
      { recipientName: "Ava", businessIdea: idea, note, template: "shop" },
      options(),
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    assert.equal(created.body.gift.status, "fallback")
  })

  it("rejects a short idea and an unknown starter", async () => {
    const store = memoryStore()
    const personaliser = createPersonaliser()
    const short = await createGift(
      store,
      personaliser,
      { recipientName: "Ava", businessIdea: "Bakery", note, template: "shop" },
      options(),
    )
    assert.equal(short.ok, false)
    if (short.ok) return
    assert.equal(short.status, 400)

    const bad = await createGift(
      store,
      personaliser,
      { recipientName: "Ava", businessIdea: idea, note, template: "forum" },
      options(),
    )
    assert.equal(bad.ok, false)
  })

  it("does not load a gift with a bad id", async () => {
    const store = memoryStore()
    assert.equal(await getGift(store, "not-a-gift", options()), null)
  })
})

describe("deploy links and site url", () => {
  it("rejects a repository that is not https", () => {
    const gift = {
      templateId: "shop",
      status: "ready",
      businessName: "Saturday Sourdough",
      tagline: "Warm bread.",
      summary: "A bakery.",
      highlights: ["Loaves", "Buns", "Flour"],
      recipientName: "Ava",
      note: "For you.",
    } as GiftRecord
    assert.equal(deployUrlFor(gift, "http://github.com/example/pitchmoon"), null)
    assert.equal(deployUrlFor(gift, "not a url"), null)
  })

  it("keeps local gifts in the file store across a new store handle", async () => {
    saveEnv()
    process.env.PITCHMOON_LOCAL_BLOBS = "1"
    const store = netlifyGiftStore("dev")
    const created = await createGift(
      store,
      createPersonaliser(),
      { recipientName: "Ava", businessIdea: idea, note, template: "shop" },
      options({ deployRepositoryUrl: null }),
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    const loaded = await netlifyGiftStore("dev").get(created.body.gift.id)
    assert.equal(loaded?.businessName, "Saturday Sourdough")
    rmSync(join(process.cwd(), ".netlify", "blobs-local", "gifts-dev", `${created.body.gift.id}.json`), {
      force: true,
    })
  })

  it("round-trips a gift through the local file store", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pitchmoon-gifts-"))
    try {
      const store = fileGiftStore("dev", dir)
      const created = await createGift(
        store,
        createPersonaliser(),
        { recipientName: "Ava", businessIdea: idea, note, template: "shop" },
        options({ deployRepositoryUrl: null }),
      )
      assert.equal(created.ok, true)
      if (!created.ok) return
      const loaded = await store.get(created.body.gift.id)
      assert.equal(loaded?.businessName, "Saturday Sourdough")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("uses SITE_URL when it is set", () => {
    saveEnv()
    process.env.SITE_URL = "https://pitchmoon.com/"
    assert.equal(resolveSiteUrl("http://localhost:8888"), "https://pitchmoon.com")
    delete process.env.SITE_URL
    assert.equal(resolveSiteUrl("http://localhost:8888/"), "http://localhost:8888")
  })
})
