import gsap from 'gsap'
import Lenis from 'lenis'
import {initIntro, type IntroHooks} from './intro'
import {initMagnetic} from './magnetic'
import {initScene} from './scene'
import {initTileHover} from './tile-hover'
import {initTrack} from './track'

/**
 * Starts the home page motion. Call once, after mount, on the client only. Returns a function
 * that stops the smooth scroll loop when the page unmounts. The music hooks take the visitor's choice on the opening
 * sequence's hold scene, and the release when the sequence does not play.
 */
export function initSite(music: Pick<IntroHooks, 'onMusic' | 'onRelease'> = {}): () => void {
  const cleanups: Array<() => void> = []
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let lenis: Lenis | undefined

  if (!reduceMotion) {
    // Smooth scroll, driven by GSAP's ticker so both share one animation frame. On narrow screens touch
    // scrolls through Lenis too (syncTouch), so the mobile stack eases like the wheel does on desktop.
    const smooth = new Lenis({duration: 1.1, smoothWheel: true, syncTouch: window.matchMedia('(max-width: 899px)').matches})
    lenis = smooth
    const tick = (time: number) => smooth.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    cleanups.push(() => {
      gsap.ticker.remove(tick)
      smooth.destroy()
    })

    // Entrance animation for everything marked data-animate.
    // Arriving through the page transition, the header is already on screen above the glass, so it holds still.
    const arcing = document.documentElement.classList.contains('is-arcing')
    gsap.from(arcing ? '[data-animate]:not(.site-header)' : '[data-animate]', {
      opacity: 0,
      y: 16,
      duration: 0.8,
      ease: 'power2.out',
      stagger: 0.06,
      clearProps: 'opacity,transform',
    })

    // Magnetic pull on the project "+" and other marked elements. It is motion, so it waits for reduced motion.
    initMagnetic()
  }

  // The track is plain DOM and runs in every mode. It switches itself off below 900 px.
  cleanups.push(initTrack())
  initTileHover()

  // The opening sequence pauses the smooth scroll while it plays, then the page is free.
  cleanups.push(initIntro({onStart: () => lenis?.stop(), onEnd: () => lenis?.start(), ...music}))

  if (document.documentElement.dataset.mode === 'gl') {
    initScene()
  }

  return () => cleanups.forEach((stop) => stop())
}
