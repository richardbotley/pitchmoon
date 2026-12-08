import assert from "node:assert/strict"
import { afterEach, describe, it } from "node:test"
import { buildGift, createGift, deleteGiftCard, getGift, revealGiftCard } from "../src/server/gifts.ts"
import { checkGiftLink } from "../src/server/gift-card.ts"
import { resolveHero } from "../src/server/images.ts"
import { questionBank } from "../src/server/questions.ts"
import { memoryStore } from "../src/server/store.ts"
import { createStubPersonaliser } from "../src/server/stub.ts"
import type { BinaryStore } from "../src/server/blobs.ts"
import type { TemplateId } from "../src/types.ts"

const envKeys = ["GIFT_CARD_ENCRYPTION_KEY", "UNSPLASH_ACCESS_KEY", "AI_IMAGES_ENABLED", "AGENT_RUNNERS_ENABLED"]
const saved = new Map<string, string | undefined>()

function remember() {
  for (const key of envKeys) saved.set(key, process.env[key])
}

afterEach(() => {
  for (const [key, value] of saved) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  saved.clear()
})

describe("round 4 questions, cards, and pictures", () => {
  it("asks exactly three questions from the bank", () => {
    const shop = questionBank("shop", "A small plant shop with pots and cuttings")
    assert.equal(shop.length, 3)
    assert.match(shop.join(" "), /plant or pot/i)
    assert.doesNotMatch(shop.join(" "), /Who are the first customers|stay off the public page/i)
    const blog = questionBank("blog", "A short journal about walks")
    assert.equal(blog.length, 3)
    assert.match(blog.join(" "), /topics/i)
    assert.doesNotMatch(blog.join(" "), /Who is it written for|stay off the public page/i)
    const business = questionBank("business", "A coaching practice for new founders")
    assert.equal(business.length, 3)
    assert.doesNotMatch(business.join(" "), /Who is this business for|stay off the public page/i)
    const portfolio = questionBank("portfolio", "A photographer portfolio")
    assert.equal(portfolio.length, 3)
    assert.doesNotMatch(portfolio.join(" "), /Who should find this page|stay off the public page/i)
    const longIdea = `A neighbourhood bakery ${"with Saturday loaves ".repeat(12)}`
    assert.ok(longIdea.length > 180)
    assert.equal(questionBank("shop", longIdea).length, 3)
  })

  it("refuses a gift card when the encryption key is missing", async () => {
    remember()
    delete process.env.GIFT_CARD_ENCRYPTION_KEY
    const store = memoryStore()
    const created = await createGift(store, base({ giftCard: { code: "ABC-123" } }), options())
    assert.equal(created.ok, false)
    if (created.ok) return
    assert.equal(created.status, 400)
  })

  it("stores a gift card encrypted, then reveals and deletes it", async () => {
    remember()
    process.env.GIFT_CARD_ENCRYPTION_KEY = "unit-test-key-value"
    const store = memoryStore()
    const giftOptions = options()
    const created = await createGift(
      store,
      base({
        senderName: "Richard",
        answers: ["Ferns"],
        giftCard: { label: "For the domain", link: "https://example.com/card", code: "FERN-42" },
      }),
      giftOptions,
    )
    assert.equal(created.ok, true)
    if (!created.ok) return
    await buildGift(store, createStubPersonaliser(), created.body.gift.id, giftOptions)
    const ready = await store.get(created.body.gift.id)
    assert.equal(ready?.status, "ready")
    const body = await getGift(store, created.body.gift.id, giftOptions)
    assert.ok(body)
    assert.equal(body.gift.hasGiftCard, true)
    assert.equal(body.gift.senderName, "Richard")
    assert.match(body.gift.deployUrl ?? "", /SENDER_NAME=Richard/)
    assert.doesNotMatch(JSON.stringify(body), /FERN-42/)
    const savedGift = await store.get(created.body.gift.id)
    const stored = JSON.stringify(savedGift)
    assert.doesNotMatch(stored, /FERN-42/)
    assert.doesNotMatch(stored, /example\.com\/card/)
    const revealed = await revealGiftCard(store, created.body.gift.id)
    assert.equal(revealed.ok, true)
    if (!revealed.ok) return
    assert.equal(revealed.body.code, "FERN-42")
    assert.equal(revealed.body.linkHost, "example.com")
    assert.equal(revealed.body.linkTrusted, false)
    const removed = await deleteGiftCard(store, created.body.gift.id)
    assert.equal(removed.ok, true)
    const again = await revealGiftCard(store, created.body.gift.id)
    assert.equal(again.ok, false)
  })

  it("rejects a link that is not https", () => {
    assert.equal(checkGiftLink("http://example.com").ok, false)
    assert.equal(checkGiftLink("javascript:alert(1)").ok, false)
    const trusted = checkGiftLink("https://app.netlify.com/gift")
    assert.equal(trusted.ok, true)
    if (trusted.ok) assert.equal(trusted.trusted, true)
  })

  it("hotlinks an Unsplash photo and keeps the credit", async () => {
    remember()
    delete process.env.AI_IMAGES_ENABLED
    process.env.UNSPLASH_ACCESS_KEY = "unit-test-key"
    const calls: Array<{ url: string; authorization: string }> = []
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      calls.push({ url, authorization: headers.get("authorization") ?? "" })
      if (url.includes("/search/photos")) {
        return new Response(JSON.stringify({
          results: [{
            urls: { regular: "https://images.unsplash.com/photo-plant?ixid=abc" },
            links: { html: "https://unsplash.com/photos/plant", download_location: "https://api.unsplash.com/photos/plant/download" },
            user: { name: "Ada Lane", links: { html: "https://unsplash.com/@ada" } },
            alt_description: "potted fern on a wooden table",
          }],
        }), { status: 200, headers: { "content-type": "application/json" } })
      }
      return new Response("", { status: 200 })
    }
    const assets: BinaryStore = { async get() { return null }, async put() {} }
    const hero = await resolveHero(
      { id: "gift", idea: "A small plant shop", answers: ["ferns"], templateId: "shop" as TemplateId, siteUrl: "https://gifts.example" },
      { fetch: fetchImpl, assets },
    )
    assert.equal(hero?.kind, "unsplash")
    assert.equal(hero?.url, "https://images.unsplash.com/photo-plant?ixid=abc")
    assert.match(hero?.credit ?? "", /Ada Lane/)
    assert.match(hero?.credit ?? "", /Unsplash/)
    assert.match(hero?.creditHref ?? "", /utm_source=pitchmoon/)
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.equal(calls[0]?.authorization, "Client-ID unit-test-key")
    assert.equal(calls.some((call) => call.url.includes("/download")), true)
  })
})

function base(extra: Record<string, unknown> = {}) {
  return {
    recipientName: "Mai",
    businessIdea: "A small plant shop with pots and cuttings",
    note: "For the windowsill you keep talking about.",
    template: "shop",
    ...extra,
  }
}

function options() {
  return {
    siteUrl: "https://gifts.example",
    deployRepositoryUrl: "https://github.com/richardbotley/pitchmoon-gift",
    now: () => "2026-12-05T00:00:00.000Z",
    checkDomains: async () => [],
  }
}
