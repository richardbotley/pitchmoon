import { useEffect, useRef, useState, type RefObject } from "react"
import { readAudioPrefs, writeAudioPrefs } from "./audio-prefs.ts"

export { readAudioPrefs, writeAudioPrefs } from "./audio-prefs.ts"
export type { AudioPrefs } from "./audio-prefs.ts"

type AudioDockProps = {
  musicOn: boolean
  windOn: boolean
  volume: number
  onMusic: () => void
  onWind: () => void
  onVolume: (value: number) => void
}

export function AudioDock({ musicOn, windOn, volume, onMusic, onWind, onVolume }: AudioDockProps) {
  return (
    <div className="audio-dock" role="group" aria-label="Sound">
      <button className="audio-icon" type="button" aria-label="Music" aria-pressed={musicOn} onClick={onMusic}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M9 18V6l10-2v12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="7" cy="18" r="2.2" fill="currentColor" />
          <circle cx="17" cy="16" r="2.2" fill="currentColor" />
          {!musicOn ? <path d="M4 4 L20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : null}
        </svg>
      </button>
      <button className="audio-icon" type="button" aria-label="Snowstorm sound" aria-pressed={windOn} onClick={onWind}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M4 8 C8 5 12 5 16 8 C18 9.5 20 9.5 22 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M3 12 C8 9 13 9 18 12 C19.5 13 21 13 22 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M4 16 C9 13 14 13 19 16 C20.2 16.8 21.2 16.8 22 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          {!windOn ? <path d="M4 4 L20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : null}
        </svg>
      </button>
      <label className="audio-volume">
        <span className="visually-hidden">Volume</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          onChange={(event) => onVolume(Number(event.target.value) / 100)}
        />
      </label>
    </div>
  )
}

type AmbientOptions = {
  /** When false, both loops pause (e.g. opened gift page). */
  enabled?: boolean
}

export function useAmbientAudio({ enabled = true }: AmbientOptions = {}) {
  const [musicOn, setMusicOn] = useState(true)
  const [windOn, setWindOn] = useState(true)
  const [volume, setVolume] = useState(0.7)
  const musicRef = useRef<HTMLAudioElement | null>(null)
  const windRef = useRef<HTMLAudioElement | null>(null)
  const unlockBound = useRef(false)

  useEffect(() => {
    const prefs = readAudioPrefs()
    setMusicOn(prefs.musicOn)
    setWindOn(prefs.windOn)
    setVolume(prefs.volume)
  }, [])

  useEffect(() => {
    writeAudioPrefs(musicOn, windOn, volume)
  }, [musicOn, windOn, volume])

  useEffect(() => {
    return bindLoop(musicRef, {
      on: musicOn && enabled,
      volume: 0.32 * volume,
      unlockBound,
    })
  }, [musicOn, volume, enabled])

  useEffect(() => {
    return bindLoop(windRef, {
      on: windOn && enabled,
      volume: 0.4 * volume,
      unlockBound,
    })
  }, [windOn, volume, enabled])

  return {
    musicOn,
    windOn,
    volume,
    setMusicOn,
    setWindOn,
    setVolume,
    musicRef,
    windRef,
    dock: {
      musicOn,
      windOn,
      volume,
      onMusic: () => setMusicOn((value) => !value),
      onWind: () => setWindOn((value) => !value),
      onVolume: setVolume,
    },
  }
}

function bindLoop(
  ref: RefObject<HTMLAudioElement | null>,
  options: { on: boolean; volume: number; unlockBound: RefObject<boolean> },
) {
  const audio = ref.current
  if (!audio) return
  audio.loop = true
  audio.volume = options.volume
  if (!options.on) {
    audio.pause()
    return
  }

  let cancelled = false
  const play = () => {
    if (cancelled) return
    void audio
      .play()
      .then(() => {
        options.unlockBound.current = true
      })
      .catch(() => undefined)
  }
  const unlock = () => {
    play()
    window.removeEventListener("pointerdown", unlock)
    window.removeEventListener("keydown", unlock)
  }

  play()
  if (!options.unlockBound.current) {
    window.addEventListener("pointerdown", unlock)
    window.addEventListener("keydown", unlock)
  }

  return () => {
    cancelled = true
    window.removeEventListener("pointerdown", unlock)
    window.removeEventListener("keydown", unlock)
    audio.pause()
  }
}
