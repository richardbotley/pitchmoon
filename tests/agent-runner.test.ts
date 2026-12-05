import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { createAgentPersonaliser, parseCopy } from "../src/server/agent-runner.ts"
import type { PersonaliseInput } from "../src/server/personalise.ts"

const input: PersonaliseInput = {
  recipientName: "Ava Laurent",
  businessIdea: "A Saturday sourdough bakery for the neighbourhood",
  note: "Here it is as a page.",
  templateId: "shop",
}

const copy = {
  businessName: "Saturday Oven",
  tagline: "Bread for the weekend.",
  summary: "A neighbourhood bakery that bakes on Saturday.",
  highlights: ["Country loaves", "Seeded tins", "Flour to take home"],
  nameIdeas: ["Saturday Oven", "Neighbourhood Loaf", "Weekend Crumb", "Oven House"],
  domainIdeas: ["saturday-oven.com", "neighbourhood-loaf.com", "weekend-crumb.com", "oven-house.com"],
}

type Call = { url: string; method: string; body: string | undefined; authorization: string | null }

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
}

describe("agent runner client", () => {
  it("reads ask-mode copy and does not use a live host", async () => {
    const calls: Call[] = []
    let runnerGets = 0
    const fetchImpl: typeof fetch = async (url, init) => {
      const href = String(url)
      calls.push({
        url: href,
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? init.body : undefined,
        authorization: new Headers(init?.headers).get("authorization"),
      })
      assert.equal(href.startsWith("https://api.netlify.com/api/v1/"), true)
      if (init?.method === "POST" && href.endsWith("/agent_runners")) {
        const payload = JSON.parse(String(init.body))
        assert.equal(payload.mode, "ask")
        assert.equal(payload.agent, "claude")
        assert.match(payload.prompt, /Ava Laurent/)
        return jsonResponse({ id: "run-1", state: "new" })
      }
      if (href.endsWith("/sessions")) {
        return jsonResponse([{ id: "session-1", state: "done", result: "```json\n" + JSON.stringify(copy) + "\n```" }])
      }
      if (href.endsWith("/run-1")) {
        runnerGets += 1
        return jsonResponse({ id: "run-1", state: runnerGets > 1 ? "done" : "running" })
      }
      return jsonResponse({ error: "unexpected" }, 500)
    }

    const personaliser = createAgentPersonaliser({
      token: "test-token",
      siteId: "site-1",
      agent: "claude",
      branch: "",
      timeoutMs: 1_000,
      pollMs: 0,
      fetch: fetchImpl,
    })
    const result = await personaliser.personalise(input)
    assert.equal(result.ok, true)
    if (!result.ok) return
    assert.equal(result.source, "agent")
    assert.equal(result.copy.businessName, "Saturday Oven")
    assert.equal(result.copy.domainIdeas[0], "saturday-oven.com")
    assert.equal(calls[0]?.authorization, "Bearer test-token")
    assert.equal(calls.some((call) => call.url.includes("api.netlify.com") && call.method === "POST"), true)
  })

  it("stops a run that does not finish before the timeout", async () => {
    const calls: string[] = []
    const fetchImpl: typeof fetch = async (url, init) => {
      const href = String(url)
      calls.push(`${init?.method ?? "GET"} ${href}`)
      if (init?.method === "POST" && href.endsWith("/stop")) return new Response(null, { status: 202 })
      if (init?.method === "POST") return jsonResponse({ id: "run-2", state: "running" })
      return jsonResponse({ id: "run-2", state: "running" })
    }
    const personaliser = createAgentPersonaliser({
      token: "test-token",
      siteId: "site-1",
      agent: "claude",
      branch: "main",
      timeoutMs: 30,
      pollMs: 5,
      fetch: fetchImpl,
    })
    const result = await personaliser.personalise(input)
    assert.equal(result.ok, false)
    if (result.ok) return
    assert.equal(result.reason, "timeout")
    assert.equal(calls.some((call) => call.startsWith("POST") && call.endsWith("/stop")), true)
  })

  it("stops a run that asks a question", async () => {
    const calls: string[] = []
    const fetchImpl: typeof fetch = async (url, init) => {
      const href = String(url)
      calls.push(`${init?.method ?? "GET"} ${href}`)
      if (init?.method === "POST" && href.endsWith("/stop")) return new Response(null, { status: 202 })
      if (init?.method === "POST") return jsonResponse({ id: "run-3", state: "new" })
      return jsonResponse({ id: "run-3", state: "await_input" })
    }
    const personaliser = createAgentPersonaliser({
      token: "test-token",
      siteId: "site-1",
      agent: "claude",
      branch: "",
      timeoutMs: 1_000,
      pollMs: 0,
      fetch: fetchImpl,
    })
    const result = await personaliser.personalise(input)
    assert.equal(result.ok, false)
    if (result.ok) return
    assert.equal(result.reason, "error")
    assert.equal(calls.some((call) => call.endsWith("/stop")), true)
  })

  it("names the endpoint when the runner rejects the token", async () => {
    const personaliser = createAgentPersonaliser({
      token: "test-token",
      siteId: "site-1",
      agent: "claude",
      branch: "",
      timeoutMs: 1_000,
      pollMs: 0,
      fetch: async () => new Response("no", { status: 401 }),
    })
    const result = await personaliser.personalise(input)
    assert.equal(result.ok, false)
    if (result.ok) return
    assert.match(result.message, /401/)
    assert.match(result.message, /POST https:\/\/api\.netlify\.com\/api\/v1\/sites\/site-1\/agent_runners/)
  })

  it("stops waiting when the runner call does not answer", async () => {
    const personaliser = createAgentPersonaliser({
      token: "test-token",
      siteId: "site-1",
      agent: "claude",
      branch: "",
      timeoutMs: 1_000,
      pollMs: 0,
      requestTimeoutMs: 30,
      fetch: () => new Promise(() => undefined),
    })
    const result = await personaliser.personalise(input)
    assert.equal(result.ok, false)
    if (result.ok) return
    assert.match(result.message, /timed out POST https:\/\/api\.netlify\.com\/api\/v1\/sites\/site-1\/agent_runners/)
  })

  it("does not call fetch when the token or site id is missing", async () => {
    let called = false
    const personaliser = createAgentPersonaliser({
      token: "",
      siteId: "",
      agent: "claude",
      branch: "",
      timeoutMs: 1_000,
      pollMs: 0,
      fetch: async () => {
        called = true
        throw new Error("no network")
      },
    })
    const result = await personaliser.personalise(input)
    assert.equal(called, false)
    assert.equal(result.ok, false)
  })

  it("fills gaps when the reply is partial", () => {
    const parsed = parseCopy(JSON.stringify({ businessName: "Oven <Co>", highlights: ["Loaves"] }), input)
    assert.ok(parsed)
    assert.equal(parsed?.businessName, "Oven <Co>")
    assert.equal((parsed?.highlight2 ?? "").length > 0, true)
    assert.equal(parsed?.nameIdeas.length, 4)
  })
})
