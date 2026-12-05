import type { SiteCopy, TemplateId } from "../types.ts"
import { createAgentPersonaliser, type AgentRunnerConfig } from "./agent-runner.ts"
import { readEnv, readNumber } from "./env.ts"
import { createStubPersonaliser, type StubMode } from "./stub.ts"

export type PersonaliseInput = {
  recipientName: string
  businessIdea: string
  note: string
  templateId: TemplateId
  answers?: string[]
}

export type PersonaliseResult =
  | { ok: true; source: "stub" | "agent"; copy: SiteCopy }
  | { ok: false; reason: "timeout" | "error"; message: string }

export interface Personaliser {
  personalise(input: PersonaliseInput): Promise<PersonaliseResult>
}

export function createPersonaliser(options?: { fetch?: typeof fetch }): Personaliser {
  const stub = createStubPersonaliser({
    mode: stubMode(readEnv("PERSONALISATION_STUB_MODE")),
    delayMs: readNumber("PERSONALISATION_STUB_DELAY_MS", 0),
  })
  if (readEnv("AGENT_RUNNERS_ENABLED") !== "true") return stub
  const token = readEnv("NETLIFY_AUTH_TOKEN") ?? ""
  const siteId = readEnv("AGENT_RUNNER_SITE_ID") ?? ""
  if (!token || !siteId) return stub
  const config: AgentRunnerConfig = {
    token,
    siteId,
    agent: readEnv("AGENT_RUNNER_AGENT") || "claude",
    branch: readEnv("AGENT_RUNNER_BRANCH") || "",
    timeoutMs: Math.min(readNumber("PERSONALISATION_TIMEOUT_MS", 10_000), 10_000),
    pollMs: 1_000,
    requestTimeoutMs: 8_000,
    fetch: options?.fetch ?? fetch,
  }
  const agent = createAgentPersonaliser(config)
  const quietStub = createStubPersonaliser({ mode: "ok" })
  return {
    async personalise(input) {
      const result = await agent.personalise(input)
      if (result.ok) return result
      console.error(
        `personalisation runner fallback: ${result.message} tokenLength=${token.length} siteIdLength=${siteId.length}`,
      )
      return quietStub.personalise(input)
    },
  }
}

function stubMode(value: string | undefined): StubMode {
  if (value === "fail" || value === "timeout") return value
  return "ok"
}
