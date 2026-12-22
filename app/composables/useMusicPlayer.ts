import {computed, type Ref} from 'vue'
import type {Track} from '../lib/content'

/*
 * The music player's state, shared by every page. One audio element plays for the whole site, so a track keeps
 * playing as the visitor moves between pages. The element is made in the browser only, the first time a player
 * mounts. The player starts on its own when the first page loads. Browsers allow sound only after the visitor has
 * interacted with the page, so when the start is blocked, it begins at the visitor's next press, click or tap.
 */

export interface MusicState {
  tracks: Track[]
  index: number
  playing: boolean
  error: boolean
  /** The opening sequence is on its hold scene: the track is loaded, and nothing plays until the visitor chooses. */
  holding: boolean
  /** The visitor's choice on the hold scene. Null when there was none, so the player starts on its own as before. */
  choice: 'on' | 'off' | null
}

const initialState = (): MusicState => ({tracks: [], index: 0, playing: false, error: false, holding: false, choice: null})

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

// Starts the element. When the browser blocks sound before any interaction, the start waits for the visitor.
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

function toggle(state: Ref<MusicState>) {
  if (!audio) return
  if (audio.paused) resume(state)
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
    // On the hold scene the track is loaded and waits for the visitor's choice.
    if (s.holding) {
      if (!loadedId) loadTrack(state, s.index, false)
    } else {
      started = true
      if (!loadedId) loadTrack(state, s.index, s.choice !== 'off')
    }
  }
}

/** The opening sequence has reached its hold: the music waits for the visitor. */
function hold(state: Ref<MusicState>) {
  state.value.holding = true
}

/** The visitor chose on the hold scene: on starts the track, off leaves it paused until the cover is pressed. */
function decide(state: Ref<MusicState>, on: boolean) {
  const s = state.value
  s.holding = false
  s.choice = on ? 'on' : 'off'
  if (!s.tracks.length) return
  started = true
  if (on) resume(state)
}

/** The opening sequence did not play, or stopped before the choice: the music starts as it did before the hold. */
function release(state: Ref<MusicState>) {
  const s = state.value
  s.holding = false
  if (!started && s.tracks.length) {
    started = true
    if (!loadedId) loadTrack(state, s.index, s.choice !== 'off')
  }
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
    hold: () => hold(state),
    decide: (on: boolean) => decide(state, on),
    release: () => release(state),
  }
}
