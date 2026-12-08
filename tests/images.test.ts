import assert from "node:assert/strict"
import { afterEach, describe, it } from "node:test"
import {
  itemPhotoQuery,
  photoQuery,
  pauseUnsplash,
  resetUnsplashPause,
  resolveGiftPhotos,
  resolveItemImages,
  unsplashIsPaused,
} from "../src/server/images.ts"

afterEach(() => {
  resetUnsplashPause()
  delete process.env.UNSPLASH_ACCESS_KEY
  delete process.env.AI_IMAGES_ENABLED
})

const emptyAssets = {
  async get() {
    return null
  },
  async put() {},
}

describe("item images", () => {
  it("builds a short Unsplash query from idea and highlights", () => {
    const query = itemPhotoQuery(
      "A Saturday sourdough bakery for the neighbourhood",
      ["warm loaves", "seeded buns"],
      ["Country loaves", "Seeded buns", "A bag of flour"],
    )
    assert.match(query, /sourdough|bakery|loaves|buns|flour/i)
    assert.ok(query.split(/\s+/).length <= 10)
    assert.notEqual(query, photoQuery("A Saturday sourdough bakery", []))
  })

  it("returns hero and three stills from one Unsplash search", async () => {
    process.env.UNSPLASH_ACCESS_KEY = "test-key"
    let searches = 0
    const fetchImpl = async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("api.unsplash.com/search/photos")) {
        searches += 1
        return Response.json({
          results: [1, 2, 3, 4, 5].map((n) => ({
            id: `photo-${n}`,
            alt_description: n === 1 ? "portrait of a baker" : `sourdough loaf ${n}`,
            urls: { small: `https://images.unsplash.com/photo-${n}?w=400`, regular: `https://images.unsplash.com/photo-${n}?w=800` },
            links: { html: `https://unsplash.com/photos/photo-${n}`, download_location: `https://api.unsplash.com/photos/photo-${n}/download` },
            user: { name: `Photographer ${n}`, links: { html: `https://unsplash.com/@user${n}` } },
          })),
        })
      }
      return new Response(null, { status: 204 })
    }
    const photos = await resolveGiftPhotos(
      {
        id: "gift-1",
        idea: "sourdough bakery",
        answers: ["warm bread"],
        highlights: ["Country loaves", "Seeded buns"],
        templateId: "shop",
        siteUrl: "https://gifts.example",
      },
      { fetch: fetchImpl as typeof fetch, assets: emptyAssets },
    )
    assert.equal(searches, 1)
    assert.equal(photos.hero?.kind, "unsplash")
    assert.equal(photos.hero?.url.includes("photo-2"), true)
    assert.equal(photos.items.length, 3)
    assert.equal(photos.items[0]?.url.includes("photo-3"), true)
  })

  it("soft-fails and pauses when Unsplash returns 403 demo limit", async () => {
    process.env.UNSPLASH_ACCESS_KEY = "test-key"
    let searches = 0
    const fetchImpl = async () => {
      searches += 1
      return new Response("Rate Limit Exceeded", { status: 403, headers: { "retry-after": "120" } })
    }
    const first = await resolveGiftPhotos(
      {
        id: "gift-1",
        idea: "bakery",
        answers: [],
        highlights: ["Loaves"],
        templateId: "shop",
        siteUrl: "https://gifts.example",
      },
      { fetch: fetchImpl as typeof fetch, assets: emptyAssets },
    )
    assert.equal(first.hero, null)
    assert.deepEqual(first.items, [])
    assert.equal(unsplashIsPaused(), true)

    const second = await resolveItemImages(
      { idea: "bakery", answers: [], highlights: ["Loaves"] },
      { fetch: fetchImpl as typeof fetch },
    )
    assert.deepEqual(second, [])
    assert.equal(searches, 1)
  })

  it("returns no item images when Unsplash is unset", async () => {
    delete process.env.UNSPLASH_ACCESS_KEY
    const items = await resolveItemImages(
      { idea: "bakery", answers: [], highlights: [] },
      {
        fetch: async () => {
          throw new Error("should not fetch")
        },
      },
    )
    assert.deepEqual(items, [])
  })

  it("skips Unsplash while a pause is active", async () => {
    process.env.UNSPLASH_ACCESS_KEY = "test-key"
    pauseUnsplash(60_000)
    const photos = await resolveGiftPhotos(
      {
        id: "gift-1",
        idea: "bakery",
        answers: [],
        highlights: [],
        templateId: "shop",
        siteUrl: "https://gifts.example",
      },
      {
        fetch: async () => {
          throw new Error("should not fetch while paused")
        },
        assets: emptyAssets,
      },
    )
    assert.equal(photos.hero, null)
    assert.deepEqual(photos.items, [])
  })
})
