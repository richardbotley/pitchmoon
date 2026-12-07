import { useEffect, useRef, useState, type RefObject } from "react"
import { readAudioPrefs, writeAudioPrefs } from "./audio-prefs.ts"
import { useT } from "./i18n.tsx"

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
  const t = useT()
  return (
    <div className="audio-dock" role="group" aria-label={t("audio.group")}>
      <button
        className="audio-icon"
        type="button"
        aria-label={t("audio.music")}
        data-tooltip={t("audio.music")}
        aria-pressed={musicOn}
        onClick={onMusic}
      >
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
      <button
        className="audio-icon"
        type="button"
        aria-label={t("audio.snowstorm")}
        data-tooltip={t("audio.snowstorm")}
        aria-pressed={windOn}
        onClick={onWind}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M12 3.5 V20.5 M5.5 7.5 L18.5 16.5 M18.5 7.5 L5.5 16.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M12 6.2 L10.2 4.8 M12 6.2 L13.8 4.8 M12 17.8 L10.2 19.2 M12 17.8 L13.8 19.2 M7.4 9.2 L5.4 8.6 M7.4 9.2 L6.6 11.2 M16.6 14.8 L18.6 15.4 M16.6 14.8 L17.4 12.8 M16.6 9.2 L18.6 8.6 M16.6 9.2 L17.4 11.2 M7.4 14.8 L5.4 15.4 M7.4 14.8 L6.6 12.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {!windOn ? <path d="M4 4 L20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : null}
        </svg>
      </button>
      <label className="audio-volume">
        <span className="visually-hidden">{t("audio.volume")}</span>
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
