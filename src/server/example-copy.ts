import type { TemplateId } from "../types.ts"

export type ExamplePiece = {
  title: string
  body: string
}

export type ExampleCopy = {
  pieces: [ExamplePiece, ExamplePiece, ExamplePiece]
}

type ExampleInput = {
  businessIdea: string
  templateId: TemplateId
  answers?: string[]
  businessName?: string
}

const TIMEOUT_MS = 6_000

export async function loadExampleCopy(input: ExampleInput): Promise<ExampleCopy | null> {
  if (!gatewayReady()) return null
  try {
    const { GoogleGenAI } = await import("@google/genai")
    const client = new GoogleGenAI({})
    const prompt = buildPrompt(input)
    const result = await Promise.race([
      client.models.generateContent({
        model: "gemini-2.5-flash-lite",
        contents: prompt,
      }),
      delay(TIMEOUT_MS).then(() => null),
    ])
    if (!result) return null
    const text = String(result.text ?? "").trim()
    return parseExampleCopy(text)
  } catch (err) {
    console.error("Example copy failed.", err instanceof Error ? err.message : "error")
    return null
  }
}

function gatewayReady(): boolean {
  return Boolean(
    process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_GEMINI_BASE_URL ||
      process.env.NETLIFY_AI_GATEWAY_URL ||
      process.env.NETLIFY_AI_GATEWAY_KEY,
  )
}

export function buildPrompt(input: ExampleInput): string {
  const kind =
    input.templateId === "shop"
      ? "three shop items with short descriptions"
      : input.templateId === "blog"
        ? "three short blog pieces with headlines and paragraphs"
        : input.templateId === "portfolio"
          ? "three recent work pieces with short descriptions"
          : "three launch notes with short descriptions"
  return [
    `Write ${kind} for a one-page starter website.`,
    "Reply with a single JSON object and no other text.",
    "Use plain sentences.",
    "Do not use emoji.",
    "Do not use an em dash.",
    "Do not write a sentence that says something is not one thing but another.",
    "Do not mention a host, a registrar, or a bill.",
    "",
    `Business idea: ${input.businessIdea}`,
    input.businessName ? `Business name: ${input.businessName}` : "",
    `Template: ${input.templateId}`,
    answersBlock(input.answers),
    "",
    'JSON shape: {"pieces":[{"title":"","body":""},{"title":"","body":""},{"title":"","body":""}]}',
  ]
    .filter(Boolean)
    .join("\n")
}

export function parseExampleCopy(result: string): ExampleCopy | null {
  const start = result.indexOf("{")
  const end = result.lastIndexOf("}")
  if (start < 0 || end <= start) return null
  let value: unknown
  try {
    value = JSON.parse(result.slice(start, end + 1))
  } catch {
    return null
  }
  if (!value || typeof value !== "object") return null
  const pieces = (value as { pieces?: unknown }).pieces
  if (!Array.isArray(pieces) || pieces.length < 3) return null
  const cleaned: ExamplePiece[] = []
  for (const piece of pieces.slice(0, 3)) {
    if (!piece || typeof piece !== "object") return null
    const title = clip(String((piece as { title?: unknown }).title ?? ""), 80)
    const body = clip(String((piece as { body?: unknown }).body ?? ""), 280)
    if (!title || !body) return null
    cleaned.push({ title, body })
  }
  if (cleaned.length !== 3) return null
  return { pieces: [cleaned[0], cleaned[1], cleaned[2]] }
}

function answersBlock(answers: string[] | undefined): string {
  const clean = (answers ?? []).map((answer) => answer.replace(/\s+/g, " ").trim()).filter(Boolean)
  if (!clean.length) return "Answers: none"
  return `Answers:\n${clean.map((answer, index) => `${index + 1}. ${answer}`).join("\n")}`
}

function clip(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 1).trimEnd()}.`
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
