type AudioDockProps = {
  musicOn: boolean
  effectsOn: boolean
  volume: number
  onMusic: () => void
  onEffects: () => void
  onVolume: (value: number) => void
}

export function AudioDock({ musicOn, effectsOn, volume, onMusic, onEffects, onVolume }: AudioDockProps) {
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
      <button className="audio-icon" type="button" aria-label="Effects" aria-pressed={effectsOn} onClick={onEffects}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M4 12 C7 8 10 8 12 12 C14 16 17 16 20 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M6 16 C8 14 10 14 12 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          {!effectsOn ? <path d="M4 4 L20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : null}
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

export function readAudioPrefs() {
  const music = window.localStorage.getItem("pitchmoon-music")
  const effects = window.localStorage.getItem("pitchmoon-effects")
  const volume = Number(window.localStorage.getItem("pitchmoon-volume"))
  return {
    musicOn: music !== "off",
    effectsOn: effects !== "off",
    volume: Number.isFinite(volume) && volume >= 0 && volume <= 1 ? volume : 0.7,
  }
}

export function writeAudioPrefs(musicOn: boolean, effectsOn: boolean, volume: number) {
  window.localStorage.setItem("pitchmoon-music", musicOn ? "on" : "off")
  window.localStorage.setItem("pitchmoon-effects", effectsOn ? "on" : "off")
  window.localStorage.setItem("pitchmoon-volume", String(volume))
  // Keep the old key in sync for older pages.
  window.localStorage.setItem("pitchmoon-sound", musicOn || effectsOn ? "on" : "off")
}
