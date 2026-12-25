import {computed, type Ref} from 'vue'
import type {Track} from '../lib/content'

/*
 * The music player's state, shared by every page. One audio element plays for the whole site, so a track keeps
 * playing as the visitor moves between pages. The element is made in the browser only, the first time a player
 * mounts. The player starts on its own when the first page loads, muted: the song runs silently until the visitor asks
 * to hear it, with "With Music" on the opening sequence or by pressing the player. Where a browser blocks even a muted
 * start, it begins at the visitor's next press, click or tap.
 */

export interface MusicState {
  tracks: Track[]
  index: number
  playing: boolean
  error: boolean
  /** The site loads muted, and stays muted until the visitor asks for sound. */
  muted: boolean
}

const initialState = (): MusicState => ({tracks: [], index: 0, playing: false, error: false, muted: true})

let audio: HTMLAudioElement | null = null
// The track id the audio element holds, so a toggle knows whether to load a track or resume the current one.
let loadedId: string | null = null
// Autoplay is tried once per page load, when the first player mounts.
let started = false
// A start is waiting for the visitor's first gesture.
let waiting = false

const gestures = ['pointerdown', 'keydown', 'touchend'] as const

function currentTrack(state: Ref<MusicState>): Track | undefined {
  return state.value.tracks[state.value.index]
}

// Starts the element. When the browser blocks the start before any interaction, it waits for the visitor.
function playAudio(state: Ref<MusicState>) {
  if (!audio) return
  audio.play().catch((error: unknown) => {
    state.value.playing = false
    if (error instanceof DOMException && error.name === 'NotAllowedError') waitForGesture(state)
  })
}

// Presses on the cover are left to its click, which toggles playback, so the two do not cancel out.
function waitForGesture(state: Ref<MusicState>) {
  if (waiting) return
  waiting = true
  const start = (event: Event) => {
    const target = event.target
    if (target instanceof Element && target.closest('.player-cover')) return
    waiting = false
    for (const type of gestures) document.removeEventListener(type, start, true)
    resume(state)
  }
  for (const type of gestures) document.addEventListener(type, start, true)
}

function loadTrack(state: Ref<MusicState>, index: number, autoplay: boolean) {
  const track = state.value.tracks[index]
  if (!audio || !track) return
  state.value.index = index
  state.value.error = false
  loadedId = track.id
  audio.src = track.audioUrl
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({title: track.title, artist: track.artist})
  }
  if (autoplay) playAudio(state)
}

// Loads the current track if none is loaded, otherwise plays the loaded one.
function resume(state: Ref<MusicState>) {
  const track = currentTrack(state)
  if (!audio || !track) return
  if (loadedId !== track.id) loadTrack(state, state.value.index, true)
  else if (audio.paused) playAudio(state)
}

// Moves through the list, wrapping at either end, and plays the track it lands on.
function go(state: Ref<MusicState>, delta: number) {
  const count = state.value.tracks.length
  if (!count) return
  loadTrack(state, (state.value.index + delta + count) % count, true)
}

// Within the first three seconds this goes to the previous track; after that it restarts the current one.
function previous(state: Ref<MusicState>) {
  if (!audio) return
  if (loadedId === currentTrack(state)?.id && audio.currentTime > 3) {
    audio.currentTime = 0
    return
  }
  go(state, -1)
}

function createAudio(state: Ref<MusicState>): HTMLAudioElement {
  const el = new Audio()
  el.preload = 'auto'
  el.muted = state.value.muted
  el.addEventListener('play', () => (state.value.playing = true))
  el.addEventListener('pause', () => (state.value.playing = false))
  el.addEventListener('ended', () => go(state, 1))
  el.addEventListener('error', () => {
    state.value.error = true
    state.value.playing = false
  })
  if ('mediaSession' in navigator) {
    const session = navigator.mediaSession
    session.setActionHandler('play', () => resume(state))
    session.setActionHandler('pause', () => el.pause())
    session.setActionHandler('previoustrack', () => previous(state))
    session.setActionHandler('nexttrack', () => go(state, 1))
  }
  return el
}

function setMuted(state: Ref<MusicState>, muted: boolean) {
  state.value.muted = muted
  if (audio) audio.muted = muted
}

// A press on the player while it is muted turns the sound on. After that it plays and pauses.
function toggle(state: Ref<MusicState>) {
  if (!audio) return
  if (state.value.muted) {
    setMuted(state, false)
    resume(state)
  } else if (audio.paused) resume(state)
  else audio.pause()
}

/**
 * Sets the list from Sanity. The track that is playing keeps playing when it is still in the list, at its new
 * place. If it has gone, playback stops and the list starts again at its first track. The first list that has
 * a track starts playback.
 */
function setTracks(state: Ref<MusicState>, tracks: Track[]) {
  const s = state.value
  const same = tracks.length === s.tracks.length && tracks.every((t, i) => {
    const prev = s.tracks[i]
    return prev !== undefined && prev.id === t.id && prev.audioUrl === t.audioUrl
  })
  if (!same) {
    const playingId = currentTrack(state)?.id
    s.tracks = tracks
    const kept = tracks.findIndex((t) => t.id === playingId)
    if (kept >= 0) {
      s.index = kept
    } else {
      if (audio && loadedId) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      }
      loadedId = null
      s.index = 0
      s.playing = false
      s.error = false
    }
  }
  if (!started && s.tracks.length) {
    started = true
    if (!loadedId) loadTrack(state, s.index, true)
  }
}

/** The visitor chose on the opening sequence: With Music turns the sound on, No Music leaves the song muted. */
function decide(state: Ref<MusicState>, on: boolean) {
  setMuted(state, !on)
  if (on) resume(state)
}

export function useMusicPlayer() {
  const state = useState<MusicState>('music-player', initialState)
  if (import.meta.client && !audio) audio = createAudio(state)

  const track = computed(() => currentTrack(state) ?? null)

  return {
    state,
    track,
    toggle: () => toggle(state),
    next: () => go(state, 1),
    setTracks: (tracks: Track[]) => setTracks(state, tracks),
    decide: (on: boolean) => decide(state, on),
  }
}
