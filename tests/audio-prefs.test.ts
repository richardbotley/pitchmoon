import assert from "node:assert/strict"
import { describe, it, beforeEach } from "node:test"
import { readAudioPrefs, writeAudioPrefs } from "../src/audio-prefs.ts"

const memory = new Map<string, string>()

beforeEach(() => {
  memory.clear()
  ;(globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null
      },
      setItem(key: string, value: string) {
        memory.set(key, value)
      },
    },
  }
})

describe("audio prefs", () => {
  it("defaults music and wind on with volume 0.7", () => {
    const prefs = readAudioPrefs()
    assert.equal(prefs.musicOn, true)
    assert.equal(prefs.windOn, true)
    assert.equal(prefs.volume, 0.7)
  })

  it("reads and writes separate music and wind flags", () => {
    writeAudioPrefs(false, true, 0.4)
    let prefs = readAudioPrefs()
    assert.equal(prefs.musicOn, false)
    assert.equal(prefs.windOn, true)
    assert.equal(prefs.volume, 0.4)
    assert.equal(memory.get("pitchmoon-music"), "off")
    assert.equal(memory.get("pitchmoon-wind"), "on")
    assert.equal(memory.get("pitchmoon-sound"), "off")

    writeAudioPrefs(true, false, 1)
    prefs = readAudioPrefs()
    assert.equal(prefs.musicOn, true)
    assert.equal(prefs.windOn, false)
    assert.equal(prefs.volume, 1)
  })

  it("honours the legacy pitchmoon-sound key for music", () => {
    memory.set("pitchmoon-sound", "off")
    const prefs = readAudioPrefs()
    assert.equal(prefs.musicOn, false)
    assert.equal(prefs.windOn, true)
  })
})
