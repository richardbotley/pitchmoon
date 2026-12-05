import type { TemplateId } from "../types.ts"
import { askForQuestions, type AgentRunnerConfig } from "./agent-runner.ts"
import { readEnv, readNumber } from "./env.ts"

export function questionBank(templateId: TemplateId, idea: string): string[] {
  const text = idea.toLowerCase()
  const specific = idea.trim().length > 180
  if (templateId === "portfolio") {
    return trimCount(
      [
        "What kind of work is this? Design, photos, writing, or something else?",
        "Name one recent project to show first.",
        "Who should find this page?",
        "Is there a colour or material to repeat?",
      ],
      specific,
    )
  }
  if (templateId === "waitlist") {
    return ["When should this open?", "What is the one promise on the page?", "Who is the list for?"]
  }
  if (templateId === "blog") {
    return ["What kind of writing is this? Diary, tips, or stories?", "What is the first topic?", "Who is it written for?"]
  }
  const signature = /\b(bakery|bread|loaf|cafe|coffee)\b/.test(text)
    ? "Which loaf or drink should the page lead with?"
    : /\b(plant|florist|flower|garden|pot)\b/.test(text)
      ? "Which plant or pot should the page lead with?"
      : "What is the one thing people should notice first?"
  return trimCount(
    [
      "Who are the first customers?",
      signature,
      "Is there a neighbourhood or place to name?",
      "Should the page feel quiet, festive, or bold?",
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
