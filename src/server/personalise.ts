import type { SiteCopy, TemplateId } from "../types.ts"
import { createAgentPersonaliser, type AgentRunnerConfig } from "./agent-runner.ts"
import { readEnv, readNumber } from "./env.ts"
import { createStubPersonaliser, type StubMode } from "./stub.ts"

export type PersonaliseInput = {
  recipientName: string
  businessIdea: string
  note: string
  templateId: TemplateId
}

export type PersonaliseResult =
  | { ok: true; source: "stub" | "agent"; copy: SiteCopy }
  | { ok: false; reason: "timeout" | "error"; message: string }

export interface Personaliser {
  personalise(input: PersonaliseInput): Promise<PersonaliseResult>
}

export function createPersonaliser(options?: { fetch?: typeof fetch }): Personaliser {
  if (readEnv("AGENT_RUNNERS_ENABLED") === "true") {
    const config: AgentRunnerConfig = {
      token: readEnv("NETLIFY_AUTH_TOKEN") ?? "",
      siteId: readEnv("AGENT_RUNNER_SITE_ID") ?? "",
      agent: readEnv("AGENT_RUNNER_AGENT") || "claude",
      branch: readEnv("AGENT_RUNNER_BRANCH") || "",
      timeoutMs: Math.min(readNumber("PERSONALISATION_TIMEOUT_MS", 15_000), 50_000),
      pollMs: 1_000,
      fetch: options?.fetch ?? fetch,
    }
    return createAgentPersonaliser(config)
  }
  return createStubPersonaliser({
    mode: stubMode(readEnv("PERSONALISATION_STUB_MODE")),
    delayMs: readNumber("PERSONALISATION_STUB_DELAY_MS", 0),
  })
}

function stubMode(value: string | undefined): StubMode {
  if (value === "fail" || value === "timeout") return value
  return "ok"
}
