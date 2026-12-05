import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { getStore } from "@netlify/blobs"
import { readEnv } from "./env.ts"
import type { TextCache } from "./rdap.ts"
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

export function netlifyTextCache(name: string, deployContext?: string | null): TextCache {
  const context = deployContext || readEnv("CONTEXT") || "dev"
  const storeName = `${name}-${context}`.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 64)
  if (readEnv("PITCHMOON_LOCAL_BLOBS") === "1") return fileTextCache(storeName)
  try {
    const store = getStore({ name: storeName, consistency: "strong" })
    return {
      async get(key) {
        const value = (await store.get(cacheKey(key), { type: "json" })) as { value?: string; expiresAt?: number } | null
        if (!value || typeof value.expiresAt !== "number" || value.expiresAt <= Date.now()) return null
        return typeof value.value === "string" ? value.value : null
      },
      async set(key, value, ttlMs) {
        await store.setJSON(cacheKey(key), { value, expiresAt: Date.now() + ttlMs })
      },
    }
  } catch (err) {
    if (!isMissingBlobsEnvironment(err)) throw err
    return fileTextCache(storeName)
  }
}

function fileTextCache(storeName: string): TextCache {
  const dir = join(process.cwd(), ".netlify", "blobs-local", storeName)
  return {
    async get(key) {
      try {
        const value = JSON.parse(readFileSync(join(dir, cacheKey(key)), "utf8")) as { value?: string; expiresAt?: number }
        if (typeof value.expiresAt !== "number" || value.expiresAt <= Date.now()) return null
        return typeof value.value === "string" ? value.value : null
      } catch {
        return null
      }
    },
    async set(key, value, ttlMs) {
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, cacheKey(key)), JSON.stringify({ value, expiresAt: Date.now() + ttlMs }))
    },
  }
}

function cacheKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9._-]/g, "_").slice(0, 180)
}

function isMissingBlobsEnvironment(err: unknown): boolean {
  return err instanceof Error && err.name === "MissingBlobsEnvironmentError"
}

export type BinaryAsset = { bytes: Uint8Array; mime: string }

export interface BinaryStore {
  get(key: string): Promise<BinaryAsset | null>
  put(key: string, bytes: Uint8Array, mime: string): Promise<void>
}

export function netlifyAssetStore(deployContext?: string | null): BinaryStore {
  const context = deployContext || readEnv("CONTEXT") || "dev"
  const storeName = `heroes-${context}`.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 64)
  if (readEnv("PITCHMOON_LOCAL_BLOBS") === "1") return fileAssetStore(storeName)
  try {
    const store = getStore({ name: storeName, consistency: "strong" })
    return {
      async get(key) {
        const value = (await store.get(assetKey(key), { type: "json" })) as { mime?: string; data?: string } | null
        if (!value?.data || !value.mime) return null
        return { bytes: Buffer.from(value.data, "base64"), mime: value.mime }
      },
      async put(key, bytes, mime) {
        await store.setJSON(assetKey(key), { mime, data: Buffer.from(bytes).toString("base64") })
      },
    }
  } catch (err) {
    if (!isMissingBlobsEnvironment(err)) throw err
    return fileAssetStore(storeName)
  }
}

function fileAssetStore(storeName: string): BinaryStore {
  const dir = join(process.cwd(), ".netlify", "blobs-local", storeName)
  return {
    async get(key) {
      try {
        const value = JSON.parse(readFileSync(join(dir, assetKey(key)), "utf8")) as { mime?: string; data?: string }
        if (!value.data || !value.mime) return null
        return { bytes: Buffer.from(value.data, "base64"), mime: value.mime }
      } catch {
        return null
      }
    },
    async put(key, bytes, mime) {
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, assetKey(key)), JSON.stringify({ mime, data: Buffer.from(bytes).toString("base64") }))
    },
  }
}

function assetKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9._-]/g, "_").slice(0, 180)
}
