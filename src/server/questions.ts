import type { TemplateId } from "../types.ts"
import { askForQuestions, type AgentRunnerConfig } from "./agent-runner.ts"
import { readEnv, readNumber } from "./env.ts"
import { cleanText, isBlocked, stripLinks } from "./sanitize.ts"

export function cleanIdea(value: unknown): string {
  return stripLinks(cleanText(value, { maxChars: 600 }))
}

export function ideaRejected(idea: string): boolean {
  return Boolean(idea) && isBlocked(idea)
}

/** Flip to true after the contest to spend Runner credits on questions again. */
export const QUESTIONS_USE_RUNNER = false

export function questionBank(templateId: TemplateId, idea: string): string[] {
  const text = idea.toLowerCase()
  const specific = idea.trim().length > 180

  if (templateId === "portfolio") {
    return trimCount(
      [
        "Who should find this page?",
        "What kind of work is this?",
        "Name one project or piece to show first.",
        "Should the look feel quiet, warm, or bold?",
        "Anything that should stay off the public page?",
      ],
      specific,
    )
  }

  if (templateId === "business") {
    return trimCount(
      [
        "Who is this business for?",
        "What do they offer first?",
        "Is there a neighbourhood or place to name?",
        "Should the look feel quiet, warm, or bold?",
        "Anything that should stay off the public page?",
      ],
      specific,
    )
  }

  if (templateId === "blog") {
    return trimCount(
      [
        "Who is it written for?",
        "What topics belong on the page?",
        "What is the first piece or theme to lead with?",
        "Should the writing feel quiet, warm, or bold?",
        "Anything that should stay off the public page?",
      ],
      specific,
    )
  }

  const signature = /\b(bakery|bread|loaf|cafe|coffee)\b/.test(text)
    ? "Which loaf or drink should the page lead with?"
    : /\b(plant|florist|flower|garden|pot)\b/.test(text)
      ? "Which plant or pot should the page lead with?"
      : "What should people buy or book first?"

  return trimCount(
    [
      "Who are the first customers?",
      signature,
      "Is there a neighbourhood or place to name?",
      "Should the look feel quiet, warm, or bold?",
      "Anything that should stay off the public page?",
    ],
    specific,
  )
}

function trimCount(questions: string[], specific: boolean): string[] {
  return specific ? questions.slice(0, 3) : questions.slice(0, questions.length >= 5 ? 5 : 4)
}

export async function questionsFor(templateId: TemplateId, idea: string, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  const bank = questionBank(templateId, idea)
  if (!QUESTIONS_USE_RUNNER) return bank
  if (readEnv("AGENT_RUNNERS_ENABLED") !== "true") return bank
  const token = readEnv("NETLIFY_AUTH_TOKEN") ?? ""
  const siteId = readEnv("AGENT_RUNNER_SITE_ID") ?? ""
  if (!token || !siteId) return bank
  const config: AgentRunnerConfig = {
    token,
    siteId,
    agent: readEnv("AGENT_RUNNER_AGENT") || "claude",
    branch: readEnv("AGENT_RUNNER_BRANCH") || "",
    timeoutMs: Math.min(readNumber("PERSONALISATION_TIMEOUT_MS", 8_000), 8_000),
    pollMs: 1_000,
    fetch: fetchImpl,
  }
  const asked = await askForQuestions(config, { businessIdea: idea, templateId })
  return asked ?? bank
}
