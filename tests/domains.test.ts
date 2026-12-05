import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { domainCandidates } from "../src/server/domains.ts"
import { classifyRdapResponse, checkDomains, memoryCache, rdapBaseForTld } from "../src/server/rdap.ts"
import { maybeAiImage } from "../src/server/ai-image.ts"
import { createPersonaliser } from "../src/server/personalise.ts"

const idea = "A Saturday sourdough bakery for the neighbourhood"

describe("domain shortlist", () => {
  it("uses several patterns and top level domains", () => {
    const hosts = domainCandidates(idea, "Saturday Sourdough")
    assert.ok(hosts.length >= 8)
    assert.ok(hosts.length <= 30)
    assert.ok(hosts.some((host) => host.endsWith(".io")))
    assert.ok(hosts.some((host) => host.startsWith("get")))
    assert.equal(hosts.some((host) => host.endsWith(".co")), false)
    assert.equal(new Set(hosts).size, hosts.length)
  })

  it("does not offer a lone colour as a name", () => {
    const hosts = domainCandidates("A small plant shop with blue flowers", "Plant Shop")
    assert.equal(hosts.includes("blue.studio"), false)
    assert.equal(hosts.includes("plant.shop"), false)
    assert.ok(hosts.some((host) => host.startsWith("plant")))
  })

  it("reads a registry base from the bootstrap document", () => {
    const base = rdapBaseForTld(
      { services: [[["com", "net"], ["https://rdap.example/com/v1"]]] },
      "com",
    )
    assert.equal(base, "https://rdap.example/com/v1/")
    assert.equal(rdapBaseForTld({ services: [] }, "studio"), null)
  })

  it("never calls a name available unless the registry answers 404", () => {
    assert.equal(classifyRdapResponse(404, "application/rdap+json", '{"errorCode":404}'), "available")
    assert.equal(classifyRdapResponse(200, "application/rdap+json", '{"objectClassName":"domain","ldhName":"a.com"}'), "taken")
    assert.equal(classifyRdapResponse(500, "text/plain", "nope"), "unknown")
    assert.equal(classifyRdapResponse(404, "text/html", "<html>missing</html>"), "unknown")
  })

  it("caches a lookup and leaves a missing registry as unknown", async () => {
    const cache = memoryCache()
    const calls: string[] = []
    const fetchImpl: typeof fetch = async (url) => {
      const href = String(url)
      calls.push(href)
      if (href.endsWith("dns.json")) {
        return new Response(JSON.stringify({ services: [[["com"], ["https://rdap.example/com/v1/"]]] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      }
      return new Response('{"errorCode":404}', { status: 404, headers: { "content-type": "application/rdap+json" } })
    }
    const first = await checkDomains(["saturday-sourdough.com", "sourdough.studio"], { fetch: fetchImpl, cache })
    assert.equal(first[0]?.status, "available")
    assert.equal(first[1]?.status, "unknown")
    const again = await checkDomains(["saturday-sourdough.com"], { fetch: fetchImpl, cache })
    assert.equal(again[0]?.status, "available")
    assert.equal(calls.filter((url) => url.includes("rdap.example") && url.includes("saturday-sourdough.com")).length, 1)
  })

  it("retries a rate limit and then reads a free answer", async () => {
    let registryCalls = 0
    const fetchImpl: typeof fetch = async (url) => {
      const href = String(url)
      if (href.includes("dns-query")) {
        return new Response(JSON.stringify({ Status: 3 }), { status: 200, headers: { "content-type": "application/dns-json" } })
      }
      if (href.endsWith("dns.json")) {
        return new Response(JSON.stringify({ services: [[["shop"], ["https://rdap.example/shop/"]]] }), { status: 200 })
      }
      registryCalls += 1
      if (registryCalls === 1) return new Response("slow", { status: 429 })
      return new Response('{"errorCode":404}', { status: 404, headers: { "content-type": "application/rdap+json" } })
    }
    const result = await checkDomains(["plantshop.shop"], { fetch: fetchImpl, cache: memoryCache() })
    assert.equal(result[0]?.status, "available")
    assert.equal(registryCalls, 2)
    assert.equal(result[0]?.searchUrl, "")
  })

  it("asks Identity Digital about .io and stops after four free names", async () => {
    const urls: string[] = []
    const fetchImpl: typeof fetch = async (url) => {
      const href = String(url)
      urls.push(href)
      if (href.includes("dns-query")) {
        return new Response(JSON.stringify({ Status: 3 }), { status: 200, headers: { "content-type": "application/dns-json" } })
      }
      if (href.endsWith("dns.json")) return new Response(JSON.stringify({ services: [] }), { status: 200 })
      return new Response('{"errorCode":404}', { status: 404, headers: { "content-type": "application/rdap+json" } })
    }
    const result = await checkDomains(
      ["one.com", "two.com", "three.com", "four.com", "five.com", "plantshop.io"],
      { fetch: fetchImpl, cache: memoryCache() },
    )
    assert.equal(result.filter((domain) => domain.status === "available").length, 4)
    assert.equal(urls.some((url) => url.includes("five.com")), false)
    const io = await checkDomains(["plantshop.io"], { fetch: fetchImpl, cache: memoryCache() })
    assert.equal(io[0]?.status, "available")
    assert.ok(urls.some((url) => url.startsWith("https://rdap.identitydigital.services/domain/plantshop.io")))
  })

  it("treats name servers as taken", async () => {
    const fetchImpl: typeof fetch = async (url) => {
      const href = String(url)
      if (href.includes("dns-query")) {
        return new Response(JSON.stringify({ Status: 0, Answer: [{ type: 2, data: "ns.example" }] }), {
          status: 200,
          headers: { "content-type": "application/dns-json" },
        })
      }
      return new Response(JSON.stringify({ services: [] }), { status: 200 })
    }
    const result = await checkDomains(["blue.studio"], { fetch: fetchImpl, cache: memoryCache() })
    assert.equal(result[0]?.status, "taken")
  })
})

describe("optional image path", () => {
  it("does not call the gateway when the flag is off", async () => {
    const previous = process.env.AI_IMAGES_ENABLED
    delete process.env.AI_IMAGES_ENABLED
    try {
      assert.equal(await maybeAiImage("a bakery"), null)
    } finally {
      if (previous === undefined) delete process.env.AI_IMAGES_ENABLED
      else process.env.AI_IMAGES_ENABLED = previous
    }
  })
})

describe("runner fallback", () => {
  it("uses the stub when the token is missing", async () => {
    const previousFlag = process.env.AGENT_RUNNERS_ENABLED
    const previousToken = process.env.NETLIFY_AUTH_TOKEN
    const previousSite = process.env.AGENT_RUNNER_SITE_ID
    process.env.AGENT_RUNNERS_ENABLED = "true"
    delete process.env.NETLIFY_AUTH_TOKEN
    delete process.env.AGENT_RUNNER_SITE_ID
    let called = false
    try {
      const personaliser = createPersonaliser({
        fetch: async () => {
          called = true
          throw new Error("should not run")
        },
      })
      const result = await personaliser.personalise({
        recipientName: "Ava",
        businessIdea: idea,
        note: "A note for you.",
        templateId: "shop",
      })
      assert.equal(called, false)
      assert.equal(result.ok, true)
      if (result.ok) assert.equal(result.source, "stub")
    } finally {
      restore("AGENT_RUNNERS_ENABLED", previousFlag)
      restore("NETLIFY_AUTH_TOKEN", previousToken)
      restore("AGENT_RUNNER_SITE_ID", previousSite)
    }
  })
})

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}
