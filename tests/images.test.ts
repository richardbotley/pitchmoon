import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { itemPhotoQuery, photoQuery, resolveItemImages } from "../src/server/images.ts"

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

  it("returns three Unsplash stills from one search when a key is set", async () => {
    process.env.UNSPLASH_ACCESS_KEY = "test-key"
    let searches = 0
    const fetchImpl = async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("api.unsplash.com/search/photos")) {
        searches += 1
        return Response.json({
          results: [1, 2, 3, 4].map((n) => ({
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
    const items = await resolveItemImages(
      { idea: "sourdough bakery", answers: ["warm bread"], highlights: ["Country loaves", "Seeded buns"] },
      { fetch: fetchImpl as typeof fetch },
    )
    assert.equal(searches, 1)
    assert.equal(items.length, 3)
    assert.equal(items[0]?.url.includes("photo-2"), true)
    assert.match(items[0]?.credit ?? "", /Photographer 2/)
    delete process.env.UNSPLASH_ACCESS_KEY
  })

  it("returns no item images when Unsplash is unset", async () => {
    delete process.env.UNSPLASH_ACCESS_KEY
    const items = await resolveItemImages(
      { idea: "bakery", answers: [], highlights: [] },
      { fetch: async () => {
        throw new Error("should not fetch")
      } },
    )
    assert.deepEqual(items, [])
  })
})
