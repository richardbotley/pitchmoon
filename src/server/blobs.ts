import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { getStore } from "@netlify/blobs"
import { readEnv } from "./env.ts"
import { giftsStoreName, isGiftId, isGiftRecord, type GiftRecord, type GiftStore } from "./store.ts"

let warnedAboutLocalStore = false

export function netlifyGiftStore(deployContext?: string | null): GiftStore {
  const context = deployContext || readEnv("CONTEXT") || "dev"
  // Local Vite drops the Blobs context when the dev server reloads. Keep one
  // file store for the whole local run so create and unwrap survive that reload.
  if (readEnv("PITCHMOON_LOCAL_BLOBS") === "1") {
    return fileGiftStore(context)
  }
  try {
    const store = getStore({ name: giftsStoreName(context), consistency: "strong" })
    return {
      async get(id) {
        const value = await store.get(id, { type: "json" })
        if (!isGiftRecord(value)) return null
        return value
      },
      async put(gift) {
        await store.setJSON(gift.id, gift)
      },
    }
  } catch (err) {
    if (!isMissingBlobsEnvironment(err)) throw err
    if (!warnedAboutLocalStore) {
      warnedAboutLocalStore = true
      console.error("Blobs is not configured in this process. This run keeps gifts in .netlify/blobs-local.")
    }
    return fileGiftStore(context)
  }
}

export function fileGiftStore(context: string, directory = join(process.cwd(), ".netlify", "blobs-local")): GiftStore {
  const dir = join(directory, giftsStoreName(context))
  return {
    async get(id) {
      if (!isGiftId(id)) return null
      try {
        const value: unknown = JSON.parse(readFileSync(join(dir, `${id}.json`), "utf8"))
        return isGiftRecord(value) ? value : null
      } catch {
        return null
      }
    },
    async put(gift: GiftRecord) {
      if (!isGiftId(gift.id)) throw new Error("Invalid gift id")
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, `${gift.id}.json`), JSON.stringify(gift))
    },
  }
}

function isMissingBlobsEnvironment(err: unknown): boolean {
  return err instanceof Error && err.name === "MissingBlobsEnvironmentError"
}
