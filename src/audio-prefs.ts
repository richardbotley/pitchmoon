export type AudioPrefs = {
  musicOn: boolean
  windOn: boolean
  volume: number
}

export function readAudioPrefs(): AudioPrefs {
  const music = window.localStorage.getItem("pitchmoon-music")
  const wind = window.localStorage.getItem("pitchmoon-wind")
  const rawVolume = window.localStorage.getItem("pitchmoon-volume")
  const volume = rawVolume == null ? NaN : Number(rawVolume)
  const legacy = window.localStorage.getItem("pitchmoon-sound")
  return {
    musicOn: music === "off" ? false : music === "on" ? true : legacy !== "off",
    windOn: wind === "off" ? false : true,
    volume: Number.isFinite(volume) && volume >= 0 && volume <= 1 ? volume : 0.7,
  }
}

export function writeAudioPrefs(musicOn: boolean, windOn: boolean, volume: number) {
  window.localStorage.setItem("pitchmoon-music", musicOn ? "on" : "off")
  window.localStorage.setItem("pitchmoon-wind", windOn ? "on" : "off")
  window.localStorage.setItem("pitchmoon-volume", String(volume))
  window.localStorage.setItem("pitchmoon-sound", musicOn ? "on" : "off")
}
