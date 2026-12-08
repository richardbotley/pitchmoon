import assert from "node:assert/strict"
import { afterEach, describe, it } from "node:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileGiftStore, netlifyGiftStore } from "../src/server/blobs.ts"
import { createPersonaliser } from "../src/server/personalise.ts"
import { buildGift, createGift, claimGift, getGift, previewHtml } from "../src/server/gifts.ts"
import { localNames } from "../src/server/names.ts"
import { chooseTemplate } from "../src/server/templates.ts"
import { memoryStore } from "../src/server/store.ts"
import { deployUrlFor } from "../src/server/deploy.ts"
import { resolveSiteUrl } from "../src/server/env.ts"
import type { GiftRecord } from "../src/server/store.ts"
import type { Personaliser } from "../src/server/personalise.ts"
import type { CreateInput, GiftOptions } from "../src/server/gifts.ts"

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

function options(overrides: { siteUrl?: string; deployRepositoryUrl?: string | null; now?: () => string; buildDeadlineMs?: number } = {}): GiftOptions {
  return {
    siteUrl: overrides.siteUrl ?? "https://gifts.example",
    deployRepositoryUrl:
      overrides.deployRepositoryUrl === undefined
        ? "https://github.com/richardbotley/pitchmoon"
        : overrides.deployRepositoryUrl,
    now: overrides.now ?? (() => "2026-12-04T12:00:00.000Z"),
    buildDeadlineMs: overrides.buildDeadlineMs,
  }
}

async function createAndBuild(
  store: { get: (id: string) => Promise<GiftRecord | null>; put: (gift: GiftRecord) => Promise<void> },
  personaliser: Personaliser,
  input: CreateInput,
  giftOptions: GiftOptions = options(),
) {
  const created = await createGift(store, input, giftOptions)
  if (!created.ok) return created
  await buildGift(store, personaliser, created.body.gift.id, giftOptions)
  const body = await getGift(store, created.body.gift.id, giftOptions)
  assert.ok(body)
  return { ok: true as const, body }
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
    assert.equal(chooseTemplate("A coaching practice for new founders"), "business")
  })
})

describe("create, read, claim", () => {
  it("returns a building gift without awaiting the personaliser", async () => {
    saveEnv()
    delete process.env.AGENT_RUNNERS_ENABLED
    const store = memoryStore()
    const created = await createGift(
      store,
      {
        recipientName: "Ava",
        businessIdea: idea,
        note,
        template: "shop",
      },
      options(),
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    assert.equal(created.body.gift.status, "building")
    assert.equal(created.body.gift.businessName, null)
    assert.match(created.body.url, /^https:\/\/gifts\.example\/g\/[0-9a-f-]{36}$/)
    const saved = await store.get(created.body.gift.id)
    assert.equal(saved?.status, "building")
    assert.equal(saved?.source, "stub")
    assert.equal(saved?.buildStartedAt, "2026-12-04T12:00:00.000Z")
  })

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
    const created = await createAndBuild(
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
    const created = await createAndBuild(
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

  it("puts three Unsplash item photos into the shop preview", async () => {
    saveEnv()
    delete process.env.AGENT_RUNNERS_ENABLED
    const store = memoryStore()
    const giftOptions: GiftOptions = {
      ...options(),
      loadPhotos: async () => ({
        hero: null,
        items: [
          { url: "https://images.unsplash.com/photo-a?w=400", credit: "A", creditHref: "https://unsplash.com" },
          { url: "https://images.unsplash.com/photo-b?w=400", credit: "B", creditHref: "https://unsplash.com" },
          { url: "https://images.unsplash.com/photo-c?w=400", credit: "C", creditHref: "https://unsplash.com" },
        ],
      }),
    }
    const created = await createAndBuild(
      store,
      createPersonaliser(),
      { recipientName: "Ava", businessIdea: idea, note, template: "shop" },
      giftOptions,
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    const saved = await store.get(created.body.gift.id)
    assert.equal(saved?.itemImages?.length, 3)
    assert.match(saved?.previewHtml ?? "", /photo-a\?w=400/)
    assert.match(saved?.previewHtml ?? "", /photo-b\?w=400/)
    assert.match(saved?.previewHtml ?? "", /photo-c\?w=400/)
    assert.match(saved?.previewHtml ?? "", /class="item-media"/)
    assert.match(created.body.gift.deployUrl ?? "", /ITEM_IMAGE_1=/)
  })

  it("saves a fallback with name ideas and the untouched starter", async () => {
    const store = memoryStore()
    const personaliser: Personaliser = {
      async personalise() {
        return { ok: false, reason: "timeout", message: "too slow" }
      },
    }
    const created = await createAndBuild(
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

  it("rebuilds the live footer from the gift name and omits an empty credit", async () => {
    const store = memoryStore()
    const created = await createGift(
      store,
      { recipientName: "Ava", businessIdea: idea, note, template: "business" },
      options(),
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    const saved = await store.get(created.body.gift.id)
    assert.ok(saved)
    saved.businessName = "Oak & Pine"
    saved.templateId = "business"
    saved.hero = { kind: "unsplash", url: "https://images.example/oak.jpg", credit: "", creditHref: "" }
    await store.put(saved)

    const html = await previewHtml(store, saved.id)
    assert.ok(html)
    assert.match(html, /Oak &amp; Pine is open for the right kind of work\. Say hello\./)
    const footer = html.slice(html.lastIndexOf("<footer"))
    assert.doesNotMatch(footer, /Northwood/)
    assert.doesNotMatch(html, /<a href=""><\/a>/)
    assert.doesNotMatch(html, /class="credit"/)

    saved.hero = { kind: "unsplash", url: "https://images.example/oak.jpg", credit: "Ada Lovelace", creditHref: "https://unsplash.com/photos/abc" }
    await store.put(saved)
    const credited = await previewHtml(store, saved.id)
    assert.match(credited ?? "", /class="credit"/)
    assert.match(credited ?? "", /href="https:\/\/unsplash.com\/photos\/abc"/)
    assert.match(credited ?? "", /Ada Lovelace/)

    saved.businessName = "   "
    saved.templateId = "blog"
    saved.hero = null
    await store.put(saved)
    const unnamed = await previewHtml(store, saved.id)
    assert.ok(unnamed)
    const unnamedFooter = unnamed.slice(unnamed.lastIndexOf("<footer"))
    assert.doesNotMatch(unnamedFooter, /Field Notes/)
    assert.doesNotMatch(unnamedFooter, /Northwood/)
    assert.doesNotMatch(unnamed, /class="credit"/)
    assert.doesNotMatch(unnamed, /The person behind Field Notes/)
  })

  it("forces stub fallback when the build deadline elapses", async () => {
    const store = memoryStore()
    const personaliser: Personaliser = {
      async personalise() {
        await new Promise((resolve) => setTimeout(resolve, 50))
        return {
          ok: true,
          source: "stub",
          copy: {
            businessName: "Too Late",
            tagline: "Too late",
            summary: "Too late",
            highlight1: "a",
            highlight2: "b",
            highlight3: "c",
            recipientName: "Ava",
            note,
            nameIdeas: ["Too Late"],
            domainIdeas: ["toolate.com"],
          },
        }
      },
    }
    const created = await createAndBuild(
      store,
      personaliser,
      { recipientName: "Ava", businessIdea: idea, note, template: "shop" },
      options({ buildDeadlineMs: 5 }),
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    assert.equal(created.body.gift.status, "fallback")
    assert.equal(created.body.gift.businessName, null)
    const saved = await store.get(created.body.gift.id)
    assert.equal(saved?.source, "fallback")
    assert.match(saved?.failureReason ?? "", /timed out/i)
  })

  it("publishes only free names and reads them back without another lookup", async () => {
    const store = memoryStore()
    let calls = 0
    const personaliser: Personaliser = {
      async personalise() {
        return { ok: false, reason: "timeout", message: "too slow" }
      },
    }
    const created = await createAndBuild(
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
    const created = await createAndBuild(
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
    const short = await createGift(
      store,
      { recipientName: "Ava", businessIdea: "Bakery", note, template: "shop" },
      options(),
    )
    assert.equal(short.ok, false)
    if (short.ok) return
    assert.equal(short.status, 400)

    const nineteen = "A small plant store"
    assert.equal([...nineteen].length, 19)
    const almost = await createGift(
      store,
      { recipientName: "Ava", businessIdea: nineteen, note, template: "shop" },
      options(),
    )
    assert.equal(almost.ok, false)
    if (almost.ok) return
    assert.equal(almost.status, 400)

    const bad = await createGift(
      store,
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
    const created = await createAndBuild(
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
      const created = await createAndBuild(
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

  it("prefers an https request origin over SITE_URL", () => {
    saveEnv()
    process.env.SITE_URL = "https://pitchmoon-2883c1.netlify.app/"
    assert.equal(resolveSiteUrl("https://pitchmoon.com"), "https://pitchmoon.com")
    assert.equal(resolveSiteUrl("http://localhost:8888"), "https://pitchmoon-2883c1.netlify.app")
    delete process.env.SITE_URL
    assert.equal(resolveSiteUrl("http://localhost:8888/"), "http://localhost:8888")
  })
})
