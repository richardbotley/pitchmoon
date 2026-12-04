import type { SiteCopy } from "../types.ts"
import { stubCopy, type CopyInput } from "./copy.ts"
import type { PersonaliseResult, Personaliser } from "./personalise.ts"

export type StubMode = "ok" | "fail" | "timeout"

export function createStubPersonaliser(options?: { mode?: StubMode; delayMs?: number }): Personaliser {
  const mode = options?.mode ?? "ok"
  const delayMs = options?.delayMs ?? 0
  return {
    async personalise(input): Promise<PersonaliseResult> {
      if (delayMs > 0) await delay(delayMs)
      if (mode === "fail") {
        return { ok: false, reason: "error", message: "Stub personalisation failed." }
      }
      if (mode === "timeout") {
        return { ok: false, reason: "timeout", message: "Stub personalisation timed out." }
      }
      const copy: SiteCopy = stubCopy(input)
      return { ok: true, source: "stub", copy }
    },
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export type { CopyInput }
