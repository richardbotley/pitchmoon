type AudioDockProps = {
  musicOn: boolean
  volume: number
  onMusic: () => void
  onVolume: (value: number) => void
}

export function AudioDock({ musicOn, volume, onMusic, onVolume }: AudioDockProps) {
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
  const volume = Number(window.localStorage.getItem("pitchmoon-volume"))
  const legacy = window.localStorage.getItem("pitchmoon-sound")
  return {
    musicOn: music === "off" ? false : music === "on" ? true : legacy !== "off",
    volume: Number.isFinite(volume) && volume >= 0 && volume <= 1 ? volume : 0.7,
  }
}

export function writeAudioPrefs(musicOn: boolean, volume: number) {
  window.localStorage.setItem("pitchmoon-music", musicOn ? "on" : "off")
  window.localStorage.setItem("pitchmoon-volume", String(volume))
  window.localStorage.setItem("pitchmoon-sound", musicOn ? "on" : "off")
}
