import { readEnv } from "./env.ts"

/**
 * Optional illustration path. Stays off unless AI_IMAGES_ENABLED=true.
 * Tests and local dev leave the flag unset, so this never calls the gateway.
 *
 * When enabled on a deployed site, one image uses Gemini
 * gemini-3.1-flash-lite-image. Netlify's published image-output rate for that
 * model is $30 per 1M tokens. A 1K image is about 1120 tokens, about $0.034,
 * about 6 credits, plus a short text prompt. $1 USD is 180 credits.
 */
export async function maybeAiImage(idea: string): Promise<string | null> {
  if (readEnv("AI_IMAGES_ENABLED") !== "true") return null
  try {
    return await generateGeminiImage(idea)
  } catch (err) {
    console.error("Image generation failed.", err instanceof Error ? err.message : "error")
    return null
  }
}

async function generateGeminiImage(idea: string): Promise<string | null> {
  const { GoogleGenAI } = await import("@google/genai")
  const client = new GoogleGenAI({})
  const response = await client.models.generateContent({
    model: "gemini-3.1-flash-lite-image",
    contents: `A quiet Christmas illustration of a balloon rising toward a crescent moon, inspired by this idea: ${idea.slice(0, 180)}. Flat shapes, deep green, cream, berry, and gold. No text, no letters, no logos.`,
  })
  const parts = response.candidates?.[0]?.content?.parts ?? []
  for (const part of parts) {
    const data = part.inlineData?.data
    const mime = part.inlineData?.mimeType || "image/png"
    if (data) return `data:${mime};base64,${data}`
  }
  return null
}
