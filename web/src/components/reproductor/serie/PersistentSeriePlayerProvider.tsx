'use client'

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Maximize2, Pause, Play, X } from 'lucide-react'

interface SeriePlayerRegistration {
  id: string | number
  href: string
  src: string
  title: string
  subtitle: string
  externalSource?: boolean
  layout?: 'landscape' | 'portrait'
  poster?: string
  loop?: boolean
  autoplay?: boolean
}

interface SeriePlayerSnapshot extends SeriePlayerRegistration {
  currentTime: number
  duration: number
  playing: boolean
  muted: boolean
  ownerId?: string
  ownerAt?: number
}

type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se'
type MiniPosition = { left: number; top: number }
type PendingPlayerHandoff = {
  previous: HTMLVideoElement
  incoming: HTMLVideoElement
  incomingVolume: number
  animationFrame: number | null
  onPlaying: () => void
}
type StandbyPlayer = {
  video: HTMLVideoElement
  player: SeriePlayerSnapshot
}

const MINI_LAYOUT_STORAGE_KEY = 'youtube:serie-mini-player-layout'
const TAB_ID_STORAGE_KEY = 'youtube-persistent-player-tab-id'
const AUDIO_UNLOCK_STORAGE_KEY = 'youtube:serie-audio-unlocked'
const AUDIO_COORDINATION_STORAGE_KEY = 'youtube:audio-coordination'
const AUDIO_COORDINATION_EVENT = 'youtube:audio-coordination-change'

type AudioCoordinationState = {
  floating: { video: boolean; audio: boolean }
  cards: Record<string, { video: boolean; audio: boolean }>
}

function describePersistentVideo(video: HTMLVideoElement | null) {
  if (!video) return null
  const bounds = video.getBoundingClientRect()
  return {
    src: video.src,
    currentSrc: video.currentSrc,
    persistentSource: video.dataset.persistentSource,
    adopted: video.dataset.persistentAdopted === 'true',
    readyState: video.readyState,
    networkState: video.networkState,
    currentTime: video.currentTime,
    duration: Number.isFinite(video.duration) ? video.duration : String(video.duration),
    paused: video.paused,
    ended: video.ended,
    muted: video.muted,
    videoWidth: video.videoWidth,
    videoHeight: video.videoHeight,
    connected: video.isConnected,
    parent: video.parentElement
      ? { tag: video.parentElement.tagName, id: video.parentElement.id, className: video.parentElement.className }
      : null,
    bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
  }
}

function describePersistentGeometry(video: HTMLVideoElement, target: HTMLElement | null) {
  const describeElement = (element: HTMLElement | null) => {
    if (!element) return null
    const bounds = element.getBoundingClientRect()
    const computed = window.getComputedStyle(element)
    return {
      id: element.id || null,
      className: typeof element.className === 'string' ? element.className : null,
      bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
      inline: {
        position: element.style.position,
        left: element.style.left,
        top: element.style.top,
        width: element.style.width,
        height: element.style.height,
        aspectRatio: element.style.aspectRatio,
        objectFit: element.style.objectFit,
        viewTransitionName: element.style.viewTransitionName,
      },
      computed: {
        display: computed.display,
        position: computed.position,
        width: computed.width,
        height: computed.height,
        aspectRatio: computed.aspectRatio,
        objectFit: computed.objectFit,
        visibility: computed.visibility,
        opacity: computed.opacity,
        transform: computed.transform,
      },
    }
  }

  return {
    video: describeElement(video),
    target: describeElement(target),
  }
}

function videoHasSource(video: HTMLVideoElement, source: string) {
  if (!video.src || typeof document === 'undefined') return false
  try {
    return new URL(video.src, document.baseURI).href === new URL(source, document.baseURI).href
  } catch {
    return video.src === source
  }
}

function findPersistentWatchSlot(videoId?: string | number | null) {
  const slots = Array.from(document.querySelectorAll<HTMLElement>('#persistent-player-slot'))
  if (videoId == null) return slots[0] ?? null

  const getSlotVideoId = (slot: HTMLElement) => (
    slot.dataset.watchVideoId
    ?? slot.closest<HTMLElement>('[data-watch-video-id]')?.dataset.watchVideoId
  )
  const matchingSlot = slots.find((slot) => getSlotVideoId(slot) === String(videoId))
  return matchingSlot ?? slots.find((slot) => getSlotVideoId(slot) == null) ?? null
}

const videoFrameOverlays = new WeakMap<HTMLVideoElement, HTMLCanvasElement>()

function preserveVideoFrameDuringMove(video: HTMLVideoElement, target: HTMLElement) {
  const existingOverlay = videoFrameOverlays.get(video)
  if (existingOverlay) {
    if (existingOverlay.parentElement !== target) {
      target.appendChild(existingOverlay)
      const isHandoffHost = target.hasAttribute('data-persistent-handoff-host')
      const sourceBounds = video.getBoundingClientRect()
      Object.assign(existingOverlay.style, {
        inset: isHandoffHost ? 'auto' : '0',
        left: isHandoffHost ? `${sourceBounds.left}px` : '0',
        top: isHandoffHost ? `${sourceBounds.top}px` : '0',
        width: isHandoffHost ? `${sourceBounds.width}px` : '100%',
        height: isHandoffHost ? `${sourceBounds.height}px` : '100%',
        objectFit: isHandoffHost ? 'cover' : 'contain',
      })
    }
    return
  }
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) return

  const scale = Math.min(1, 1920 / video.videoWidth, 1080 / video.videoHeight)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) return

  try {
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
  } catch {
    return
  }

  const isHandoffHost = target.hasAttribute('data-persistent-handoff-host')
  const sourceBounds = video.getBoundingClientRect()
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: isHandoffHost ? 'auto' : '0',
    left: isHandoffHost ? `${sourceBounds.left}px` : '0',
    top: isHandoffHost ? `${sourceBounds.top}px` : '0',
    width: isHandoffHost ? `${sourceBounds.width}px` : '100%',
    height: isHandoffHost ? `${sourceBounds.height}px` : '100%',
    objectFit: isHandoffHost ? 'cover' : 'contain',
    backgroundColor: '#000',
    pointerEvents: 'none',
    zIndex: '1',
  })
  canvas.setAttribute('aria-hidden', 'true')

  let cleanupTimeout: number | null = null
  let cleanedUp = false
  const overlayCreatedAt = performance.now()
  const cleanup = (reason: string) => {
    if (cleanedUp) return
    cleanedUp = true
    if (cleanupTimeout !== null) window.clearTimeout(cleanupTimeout)
    if (process.env.NODE_ENV !== 'production') {
      logPersistentPlayer('frame-overlay:removed', {
        reason,
        elapsedMs: Math.round(performance.now() - overlayCreatedAt),
        geometry: describePersistentGeometry(video, target),
        overlayBounds: (() => {
          const bounds = canvas.getBoundingClientRect()
          return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }
        })(),
      })
    }
    canvas.remove()
    if (videoFrameOverlays.get(video) === canvas) videoFrameOverlays.delete(video)
  }

  videoFrameOverlays.set(video, canvas)
  target.appendChild(canvas)
  logPersistentGeometryNextFrame('frame-overlay:created', video, target, {
    videoWidth: video.videoWidth,
    videoHeight: video.videoHeight,
    canvasWidth: canvas.width,
    canvasHeight: canvas.height,
  })
  cleanupTimeout = window.setTimeout(() => cleanup('timeout'), 1_500)

  if (!video.paused && typeof video.requestVideoFrameCallback === 'function') {
    video.requestVideoFrameCallback(() => cleanup('next-video-frame'))
  } else {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => cleanup('double-animation-frame')))
  }
}

function logPersistentPlayer(phase: string, details: Record<string, unknown>) {
  if (process.env.NODE_ENV !== 'production') {
    console.log('[persistent-player][provider]', phase, details)
  }
}

function logPersistentGeometry(
  phase: string,
  video: HTMLVideoElement,
  target: HTMLElement | null,
  details: Record<string, unknown> = {},
) {
  if (process.env.NODE_ENV === 'production') return
  logPersistentPlayer(phase, { ...details, geometry: describePersistentGeometry(video, target) })
}

function logPersistentGeometryNextFrame(
  phase: string,
  video: HTMLVideoElement,
  target: HTMLElement | null,
  details: Record<string, unknown> = {},
) {
  if (process.env.NODE_ENV === 'production') return
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      logPersistentGeometry(phase, video, target, { ...details, sample: 'after-next-paint' })
    })
  })
}

function readAudioCoordination(): AudioCoordinationState {
  if (typeof window === 'undefined') return { floating: { video: false, audio: false }, cards: {} }
  try {
    const saved = JSON.parse(localStorage.getItem(AUDIO_COORDINATION_STORAGE_KEY) || 'null')
    return {
      floating: { video: saved?.floating?.video === true, audio: saved?.floating?.audio === true },
      cards: saved?.cards && typeof saved.cards === 'object' ? saved.cards : {},
    }
  } catch {
    return { floating: { video: false, audio: false }, cards: {} }
  }
}

function writeAudioCoordination(update: Partial<AudioCoordinationState>) {
  if (typeof window === 'undefined') return
  const current = readAudioCoordination()
  const next = { ...current, ...update }
  localStorage.setItem(AUDIO_COORDINATION_STORAGE_KEY, JSON.stringify(next))
  window.dispatchEvent(new CustomEvent(AUDIO_COORDINATION_EVENT, { detail: next }))
}

function formatTime(totalSeconds: number) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00'
  const seconds = Math.floor(totalSeconds)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

interface PersistentSeriePlayerContextValue {
  register: (registration: SeriePlayerRegistration) => void
  adoptVideoElement: (video: HTMLVideoElement, registration: SeriePlayerRegistration) => void
  report: (snapshot: Pick<SeriePlayerSnapshot, 'currentTime' | 'duration' | 'playing' | 'muted'>) => void
  videoRef: RefObject<HTMLVideoElement | null>
  activateSound: () => Promise<void>
  playerElementVersion: number
}

const PersistentSeriePlayerContext = createContext<PersistentSeriePlayerContextValue | null>(null)

export function usePersistentSeriePlayer() {
  const context = useContext(PersistentSeriePlayerContext)
  if (!context) throw new Error('usePersistentSeriePlayer debe usarse dentro de PersistentSeriePlayerProvider')
  return context
}

export default function PersistentSeriePlayerProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const isWatchRoute = pathname === '/watch' || pathname.startsWith('/watch/')
  const isPlayerRoute = isWatchRoute || pathname.startsWith('/shorts/')
  const onPlayerRoute = isPlayerRoute
  const router = useRouter()
  const [tabId] = useState(() => {
    if (typeof window === 'undefined') return 'server'
    const existing = sessionStorage.getItem(TAB_ID_STORAGE_KEY)
    if (existing) return existing
    const created = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    sessionStorage.setItem(TAB_ID_STORAGE_KEY, created)
    return created
  })
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const standbyPlayerRef = useRef<StandbyPlayer | null>(null)
  const pendingHandoffRef = useRef<PendingPlayerHandoff | null>(null)
  const handoffHostRef = useRef<HTMLDivElement>(null)
  const standbyHostRef = useRef<HTMLDivElement>(null)
  const miniHostRef = useRef<HTMLDivElement>(null)
  const miniContainerRef = useRef<HTMLDivElement>(null)
  const dragOffsetRef = useRef({ x: 0, y: 0 })
  const resizeStartRef = useRef({ x: 0, width: 0, height: 0, left: 0, top: 0, corner: 'se' as ResizeCorner })
  const previousPathRef = useRef(pathname)
  const initialNavigationWasReloadRef = useRef(
    typeof window !== 'undefined'
      && (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload'
  )
  const hasNavigatedWithinTabRef = useRef(false)
  const [activePlayer, setActivePlayer] = useState<SeriePlayerSnapshot | null>(null)
  const [playerElementVersion, setPlayerElementVersion] = useState(0)
  const [handoffVisible, setHandoffVisible] = useState(false)
  const [miniVisible, setMiniVisible] = useState(false)
  const [miniTransitionName, setMiniTransitionName] = useState<string | null>(null)
  const [miniPlaying, setMiniPlaying] = useState(false)
  const [miniMuted, setMiniMuted] = useState(true)
  const [needsAudioActivation, setNeedsAudioActivation] = useState(false)
  const floatingMutedByCardRef = useRef(false)
  const floatingAudioBeforeCardRef = useRef(false)
  const [miniPosition, setMiniPosition] = useState<MiniPosition | null>(() => {
    if (typeof window === 'undefined') return null
    try {
      const saved = JSON.parse(localStorage.getItem(MINI_LAYOUT_STORAGE_KEY) || 'null')
      return Number.isFinite(saved?.left) && Number.isFinite(saved?.top) ? { left: saved.left, top: saved.top } : null
    } catch {
      return null
    }
  })
  const [isDragging, setIsDragging] = useState(false)
  const [miniWidth, setMiniWidth] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null
    const saved = Number(localStorage.getItem(`${MINI_LAYOUT_STORAGE_KEY}:width`))
    return Number.isFinite(saved) && saved >= 220 ? saved : null
  })
  const [isResizing, setIsResizing] = useState(false)
  const activePlayerRef = useRef<SeriePlayerSnapshot | null>(null)
  activePlayerRef.current = activePlayer

  const clearStandbyPlayer = useCallback(() => {
    const standby = standbyPlayerRef.current
    if (!standby) return
    standby.video.pause()
    standby.video.removeAttribute('src')
    standby.video.load()
    standby.video.remove()
    standbyPlayerRef.current = null
  }, [])

  const parkPlayer = useCallback((video: HTMLVideoElement, player: SeriePlayerSnapshot) => {
    clearStandbyPlayer()
    if (standbyHostRef.current && video.parentElement !== standbyHostRef.current) {
      standbyHostRef.current.appendChild(video)
    }
    video.dataset.persistentMutedBeforeStandby = String(video.muted)
    video.dataset.persistentVolumeBeforeStandby = String(video.volume)
    video.muted = true
    video.pause()
    standbyPlayerRef.current = {
      video,
      player: {
        ...player,
        currentTime: video.currentTime || 0,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        playing: !video.paused && !video.ended,
        muted: video.dataset.persistentMutedBeforeStandby === 'true',
      },
    }
  }, [clearStandbyPlayer])

  const finishPendingHandoff = useCallback(() => {
    const handoff = pendingHandoffRef.current
    if (!handoff) return
    if (handoff.animationFrame !== null) cancelAnimationFrame(handoff.animationFrame)
    handoff.incoming.removeEventListener('playing', handoff.onPlaying)
    handoff.incoming.volume = handoff.incomingVolume
    handoff.previous.volume = 0
    handoff.previous.muted = true
    pendingHandoffRef.current = null
  }, [])

  const register = useCallback((registration: SeriePlayerRegistration) => {
    let video = videoRef.current
    const currentPlayer = activePlayerRef.current
    const standby = standbyPlayerRef.current
    const activeIsSamePlayer = currentPlayer?.href === registration.href
    const standbyIsSamePlayer = standby?.player.href === registration.href
    logPersistentPlayer('register:start', {
      registration,
      activePlayer: currentPlayer ? { id: currentPlayer.id, href: currentPlayer.href, src: currentPlayer.src } : null,
      activeIsSamePlayer,
      standbyPlayer: standby ? { id: standby.player.id, href: standby.player.href, src: standby.player.src } : null,
      video: describePersistentVideo(video),
    })

    if (!activeIsSamePlayer
      && standby
      && (standbyIsSamePlayer || standby.player.src === registration.src)
      && standby.video !== video) {
      finishPendingHandoff()
      standbyPlayerRef.current = null
      if (video && currentPlayer) parkPlayer(video, currentPlayer)

      video = standby.video
      videoRef.current = video
      video.muted = video.dataset.persistentMutedBeforeStandby === 'true'
      const savedVolume = Number(video.dataset.persistentVolumeBeforeStandby)
      video.volume = Number.isFinite(savedVolume) ? savedVolume : 1
      delete video.dataset.persistentMutedBeforeStandby
      delete video.dataset.persistentVolumeBeforeStandby
      video.dataset.persistentSource = registration.src
      video.dataset.persistentReturnHref = registration.href
      setPlayerElementVersion((version) => version + 1)
    } else if (video && currentPlayer && !activeIsSamePlayer
      && currentPlayer.src !== registration.src && (video.currentSrc || video.src)) {
      finishPendingHandoff()
      parkPlayer(video, currentPlayer)
      const nextVideo = document.createElement('video')
      nextVideo.playsInline = true
      nextVideo.preload = 'auto'
      nextVideo.crossOrigin = 'anonymous'
      nextVideo.className = 'h-full w-full bg-black object-contain'
      video = nextVideo
      videoRef.current = video
      setPlayerElementVersion((version) => version + 1)
    }

    const ownerAt = Date.now()
    const savedReturnTime = Number(video?.dataset.persistentReturnTime)
    const shouldRestoreReturnTime = video?.dataset.persistentReturnHref === registration.href
      && Number.isFinite(savedReturnTime)
      && savedReturnTime > (video.currentTime || 0) + 1
    const nextPlayer: SeriePlayerSnapshot = {
      ...registration,
      currentTime: shouldRestoreReturnTime ? savedReturnTime : video?.currentTime || 0,
      duration: video && Number.isFinite(video.duration) ? video.duration : 0,
      playing: registration.autoplay ?? Boolean(video && !video.paused && !video.ended),
      muted: video?.muted ?? false,
      ownerId: tabId,
      ownerAt,
    }
    activePlayerRef.current = nextPlayer
    setActivePlayer(nextPlayer)
    setMiniVisible(false)
    logPersistentPlayer('register:complete', {
      registration,
      selectedVideo: describePersistentVideo(video),
      activePlayer: { id: nextPlayer.id, href: nextPlayer.href, src: nextPlayer.src, playing: nextPlayer.playing },
    })
  }, [finishPendingHandoff, parkPlayer, tabId])

  const adoptVideoElement = useCallback((video: HTMLVideoElement, registration: SeriePlayerRegistration) => {
    const sourceMatches = videoHasSource(video, registration.src)
    logPersistentPlayer('adopt:start', {
      registration,
      sourceMatches,
      timeAtAdopt: video.currentTime,
      durationAtAdopt: Number.isFinite(video.duration) ? video.duration : null,
      pausedAtAdopt: video.paused,
      mutedAtAdopt: video.muted,
      volumeAtAdopt: video.volume,
      srcAtAdopt: video.src,
      currentSrcAtAdopt: video.currentSrc,
      incomingVideo: describePersistentVideo(video),
      currentVideo: describePersistentVideo(videoRef.current),
    })
    video.dataset.persistentAdopted = 'true'
    delete video.dataset.persistentAdoptionPending
    delete video.dataset.persistentHandoffReloaded
    video.dataset.persistentElementVersionPending = 'true'
    video.dataset.persistentSource = registration.src
    video.dataset.persistentReturnTime = String(video.currentTime || 0)
    video.dataset.persistentReturnHref = registration.href
    const restoreAdoptedPosition = () => {
      if (video.dataset.persistentReturnHref !== registration.href) return
      const savedReturnTime = Number(video.dataset.persistentReturnTime)
      if (!Number.isFinite(savedReturnTime) || savedReturnTime <= video.currentTime + 1) return

      const targetTime = Number.isFinite(video.duration) && video.duration > 0
        ? Math.min(savedReturnTime, video.duration - 1)
        : savedReturnTime
      video.currentTime = targetTime
      logPersistentPlayer('adopt:position-restored', {
        savedReturnTime,
        restoredTime: targetTime,
        video: describePersistentVideo(video),
      })
    }
    video.addEventListener('loadedmetadata', restoreAdoptedPosition, { once: true })
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) restoreAdoptedPosition()
    finishPendingHandoff()
    if (handoffHostRef.current && video.parentElement !== handoffHostRef.current) {
      preserveVideoFrameDuringMove(video, handoffHostRef.current)
      handoffHostRef.current.appendChild(video)
    }

    const previousVideo = videoRef.current
    const previousPlayer = activePlayerRef.current
    if (previousVideo && previousVideo !== video && previousPlayer) {
      parkPlayer(previousVideo, previousPlayer)
      const handoff: PendingPlayerHandoff = {
        previous: previousVideo,
        incoming: video,
        incomingVolume: video.volume,
        animationFrame: null,
        onPlaying: () => {},
      }
      const beginHandoff = () => {
        if (pendingHandoffRef.current !== handoff) return
        video.removeEventListener('playing', handoff.onPlaying)

        if (previousVideo.paused || previousVideo.ended || previousVideo.muted || video.muted) {
          finishPendingHandoff()
          return
        }

        const previousVolume = previousVideo.volume
        const startedAt = performance.now()
        const fadeDuration = 280
        const fade = (now: number) => {
          if (pendingHandoffRef.current !== handoff) return
          const progress = Math.min(1, (now - startedAt) / fadeDuration)
          previousVideo.volume = previousVolume * (1 - progress)
          video.volume = handoff.incomingVolume * progress
          if (progress === 1) {
            finishPendingHandoff()
          } else {
            handoff.animationFrame = requestAnimationFrame(fade)
          }
        }
        handoff.animationFrame = requestAnimationFrame(fade)
      }
      handoff.onPlaying = beginHandoff
      pendingHandoffRef.current = handoff
      if (video.paused || video.ended) {
        video.addEventListener('playing', handoff.onPlaying, { once: true })
      } else {
        beginHandoff()
      }
    }

    video.className = 'absolute inset-0 h-full w-full bg-black object-contain'
    videoRef.current = video
    const nextPlayer: SeriePlayerSnapshot = {
      ...registration,
      currentTime: video.currentTime || 0,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      playing: !video.paused && !video.ended,
      muted: video.muted,
      ownerId: tabId,
      ownerAt: Date.now(),
    }
    activePlayerRef.current = nextPlayer
    setActivePlayer(nextPlayer)
    setHandoffVisible(true)
    setMiniVisible(false)
    logPersistentPlayer('adopt:complete', {
      registration,
      timeAfterAdopt: video.currentTime,
      pausedAfterAdopt: video.paused,
      mutedAfterAdopt: video.muted,
      srcAfterAdopt: video.src,
      currentSrcAfterAdopt: video.currentSrc,
      incomingVideo: describePersistentVideo(video),
      previousVideo: describePersistentVideo(previousVideo),
    })
  }, [finishPendingHandoff, parkPlayer, tabId])

  const report = useCallback((snapshot: Pick<SeriePlayerSnapshot, 'currentTime' | 'duration' | 'playing' | 'muted'>) => {
    setActivePlayer((current) => {
      if (!current || (current as SeriePlayerSnapshot & { ownerId?: string }).ownerId !== tabId) return current
      const progressUnchanged = Math.floor(current.currentTime) === Math.floor(snapshot.currentTime)
      const playbackStateUnchanged = current.duration === snapshot.duration
        && current.playing === snapshot.playing
        && current.muted === snapshot.muted
      if (progressUnchanged && playbackStateUnchanged) return current
      return { ...current, ...snapshot, ownerAt: Date.now() } as SeriePlayerSnapshot
    })
  }, [tabId])

  const activateSound = useCallback(async () => {
    const video = videoRef.current
    if (!video) return
    video.muted = false
    try {
      await video.play()
      localStorage.setItem(AUDIO_UNLOCK_STORAGE_KEY, 'true')
      writeAudioCoordination({ floating: { video: true, audio: true } })
      setNeedsAudioActivation(false)
      setMiniPlaying(true)
    } catch {
      // La reproducción con sonido requiere una interacción del usuario en algunos navegadores.
    }
  }, [])

  const playMini = useCallback(async (mutedOnReload = false) => {
    const video = videoRef.current
    if (!video) return false
    video.muted = mutedOnReload
    if (video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
      await new Promise<void>((resolve) => {
        const resolveWhenReady = () => {
          video.removeEventListener('canplay', resolveWhenReady)
          video.removeEventListener('error', resolveWhenReady)
          resolve()
        }
        video.addEventListener('canplay', resolveWhenReady, { once: true })
        video.addEventListener('error', resolveWhenReady, { once: true })
      })
    }
    try {
      await video.play()
      writeAudioCoordination({ floating: { video: true, audio: !video.muted } })
      setNeedsAudioActivation(mutedOnReload)
      setMiniPlaying(true)
      return true
    } catch {
      setNeedsAudioActivation(mutedOnReload || !video.muted)
      setMiniPlaying(false)
      return false
    }
  }, [])

  useEffect(() => {
    let video = videoRef.current
    if (!video) {
      video = document.createElement('video')
      video.playsInline = true
      video.preload = 'auto'
      video.crossOrigin = 'anonymous'
      video.className = 'h-full w-full bg-black object-contain'
      videoRef.current = video
    }

    const syncFloatingState = () => {
      writeAudioCoordination({ floating: { video: !video.paused && !video.ended, audio: !video.muted } })
    }
    const handleCardCoordination = (event: Event) => {
      const detail = (event as CustomEvent<{ cards?: AudioCoordinationState['cards'] }>).detail
      const activeCard = Object.values(detail?.cards || {}).find((card) => card.video && card.audio)
      if (activeCard && !floatingMutedByCardRef.current) {
        floatingMutedByCardRef.current = true
        floatingAudioBeforeCardRef.current = !video.muted
        if (!video.muted) video.muted = true
        syncFloatingState()
      } else if (!activeCard && floatingMutedByCardRef.current) {
        floatingMutedByCardRef.current = false
        if (floatingAudioBeforeCardRef.current) video.muted = false
        syncFloatingState()
      }
    }

    video.addEventListener('play', syncFloatingState)
    video.addEventListener('pause', syncFloatingState)
    video.addEventListener('volumechange', syncFloatingState)
    window.addEventListener(AUDIO_COORDINATION_EVENT, handleCardCoordination)
    return () => {
      video.removeEventListener('play', syncFloatingState)
      video.removeEventListener('pause', syncFloatingState)
      video.removeEventListener('volumechange', syncFloatingState)
      window.removeEventListener(AUDIO_COORDINATION_EVENT, handleCardCoordination)
    }
  }, [playerElementVersion])

  useEffect(() => {
    if (!activePlayer || isPlayerRoute) return
    setActivePlayer((current) => current ? { ...current, ownerId: tabId, ownerAt: Date.now() } : current)
  }, [])

  useLayoutEffect(() => {
    if (!onPlayerRoute) return

    let observer: MutationObserver | null = null
    let waitingForSlotLogged = false
    const movePlayerIntoWatchSlot = () => {
      const slot = findPersistentWatchSlot(activePlayerRef.current?.id)
      const video = videoRef.current
      if (!slot || !video) {
        if (!waitingForSlotLogged) {
          logPersistentPlayer('watch-slot:waiting', { slotFound: Boolean(slot), video: describePersistentVideo(video) })
          waitingForSlotLogged = true
        }
        return
      }
      const isPlaceholderSlot = slot.hasAttribute('data-watch-player-placeholder')
      if (
        isPlaceholderSlot
        && video.parentElement === slot
        && video.dataset.persistentTransitionPending !== 'true'
      ) {
        return
      }
      if (
        video.dataset.persistentAdopted === 'true'
        && (video.parentElement !== slot || video.dataset.persistentTransitionPending === 'true')
      ) {
        preserveVideoFrameDuringMove(video, slot)
      }
      if (video.parentElement !== slot) {
        logPersistentGeometry('watch-slot:move-before', video, slot, {
          from: video.parentElement ? { id: video.parentElement.id, className: video.parentElement.className } : null,
          persistentTransitionPending: video.dataset.persistentTransitionPending === 'true',
        })
        slot.appendChild(video)
        logPersistentGeometryNextFrame('watch-slot:move-after-append', video, slot, {
          persistentTransitionPending: video.dataset.persistentTransitionPending === 'true',
        })
      }
      if (video.dataset.persistentTransitionPending === 'true') {
        delete video.dataset.persistentTransitionPending
        delete video.dataset.persistentTransitionLeft
        delete video.dataset.persistentTransitionTop
        delete video.dataset.persistentTransitionWidth
        delete video.dataset.persistentTransitionHeight
        const transitionName = video.style.viewTransitionName
        logPersistentGeometry('watch-slot:style-reset-before', video, slot, {
          transitionName,
        })
        video.style.cssText = ''
        if (transitionName) video.style.viewTransitionName = transitionName
        logPersistentGeometryNextFrame('watch-slot:style-reset-after', video, slot, {
          transitionName,
        })
        const videoId = String(activePlayerRef.current?.id ?? '')
        if (sessionStorage.getItem('youtube:pending-video-transition') === videoId) {
          sessionStorage.removeItem('youtube:pending-video-transition')
        }
        window.dispatchEvent(new CustomEvent('youtube:watch-view-ready', { detail: { videoId } }))
      }
      setHandoffVisible(false)
      if (video.dataset.persistentElementVersionPending === 'true') {
        delete video.dataset.persistentElementVersionPending
        setPlayerElementVersion((version) => version + 1)
        logPersistentPlayer('watch-slot:player-version-updated', {
          reason: 'adopted-video-attached',
          video: describePersistentVideo(video),
        })
      }
      const needsAdoptedMediaRecovery = video.dataset.persistentAdopted === 'true'
        && video.dataset.persistentHandoffReloaded !== 'true'
        && video.readyState === HTMLMediaElement.HAVE_NOTHING
        && video.paused
        && Boolean(video.src)
        && !video.currentSrc
      logPersistentPlayer('watch-slot:media-recovery-check', {
        adopted: video.dataset.persistentAdopted === 'true',
        alreadyReloaded: video.dataset.persistentHandoffReloaded === 'true',
        needsRecovery: needsAdoptedMediaRecovery,
        hasSrcAttribute: Boolean(video.getAttribute('src')),
        src: video.src,
        currentSrc: video.currentSrc,
        currentTime: video.currentTime,
        savedReturnTime: video.dataset.persistentReturnTime ?? null,
        readyState: video.readyState,
        networkState: video.networkState,
        paused: video.paused,
        muted: video.muted,
        parentId: video.parentElement?.id ?? null,
      })
      if (needsAdoptedMediaRecovery) {
        video.dataset.persistentHandoffReloaded = 'true'
        logPersistentPlayer('watch-slot:recovering-adopted-media', {
          video: describePersistentVideo(video),
          savedReturnTime: video.dataset.persistentReturnTime,
        })
        video.load()
      }
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        const bounds = slot.getBoundingClientRect()
        logPersistentPlayer('watch-slot:attached', {
          slot: { id: slot.id, className: slot.className, bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height } },
          videoTime: video.currentTime,
          videoDuration: Number.isFinite(video.duration) ? video.duration : null,
          videoPaused: video.paused,
          videoMuted: video.muted,
          videoReadyState: video.readyState,
          videoNetworkState: video.networkState,
          videoCurrentSrc: video.currentSrc,
          video: describePersistentVideo(video),
        })
        logPersistentGeometry('watch-slot:geometry-settled', video, slot, {
          transitionPending: video.dataset.persistentTransitionPending === 'true',
          viewTransitionName: video.style.viewTransitionName,
        })
      }))
      if (!isPlaceholderSlot) observer?.disconnect()
    }

    observer = new MutationObserver(movePlayerIntoWatchSlot)
    observer.observe(document.body, { childList: true, subtree: true })
    movePlayerIntoWatchSlot()

    return () => observer?.disconnect()
  }, [activePlayer?.id, onPlayerRoute, playerElementVersion])

  const contextValue = useMemo(
    () => ({ register, adoptVideoElement, report, videoRef, activateSound, playerElementVersion }),
    [register, adoptVideoElement, report, videoRef, activateSound, playerElementVersion],
  )

  useLayoutEffect(() => {
    const previousPath = previousPathRef.current
    const wasOnWatchRoute = previousPath === '/watch'
    const wasOnPlayerRoute = previousPath === '/watch' || previousPath.startsWith('/watch/') || previousPath.startsWith('/shorts/')
    if (previousPathRef.current !== pathname) hasNavigatedWithinTabRef.current = true
    if (!wasOnPlayerRoute && onPlayerRoute && videoRef.current) {
      videoRef.current.dataset.persistentReturnTime = String(videoRef.current.currentTime || 0)
      videoRef.current.dataset.persistentReturnHref = activePlayerRef.current?.href || ''
    }
    previousPathRef.current = pathname
    if (wasOnPlayerRoute && !onPlayerRoute && activePlayerRef.current) {
      setMiniVisible(true)
      if (wasOnWatchRoute && typeof document.startViewTransition === 'function') {
        setMiniTransitionName('watch-video-player')

        let timeout: number | null = null
        const finishTransition = () => {
          if (timeout !== null) window.clearTimeout(timeout)
          document.removeEventListener('animationend', handleAnimationEnd, true)
          setMiniTransitionName(null)
        }
        const handleAnimationEnd = (event: AnimationEvent) => {
          if (event.pseudoElement.includes('view-transition-group(watch-video-player)')) {
            finishTransition()
          }
        }

        document.addEventListener('animationend', handleAnimationEnd, true)
        timeout = window.setTimeout(finishTransition, 750)
        return () => {
          if (timeout !== null) window.clearTimeout(timeout)
          document.removeEventListener('animationend', handleAnimationEnd, true)
        }
      }
      setMiniTransitionName(null)
    } else {
      setMiniTransitionName(null)
    }
    if (onPlayerRoute) setMiniVisible(false)
  }, [pathname, onPlayerRoute])

  useLayoutEffect(() => {
    const video = videoRef.current
    if (!video) return

    const target = onPlayerRoute
      ? findPersistentWatchSlot(activePlayerRef.current?.id)
      : miniVisible
        ? miniHostRef.current
        : handoffHostRef.current

    if (!target || video.parentElement === target) return
    if (onPlayerRoute && video.dataset.persistentAdopted === 'true') {
      preserveVideoFrameDuringMove(video, target)
    }
    target.appendChild(video)
    logPersistentGeometryNextFrame('reconcile:layout-move', video, target, { onPlayerRoute, miniVisible })
  }, [onPlayerRoute, miniVisible, playerElementVersion])

  useEffect(() => {
    if (!videoRef.current) {
      const video = document.createElement('video')
      video.playsInline = true
      video.preload = 'auto'
      video.crossOrigin = 'anonymous'
      video.className = 'h-full w-full bg-black object-contain'
      videoRef.current = video
    }

    const video = videoRef.current
    const target = onPlayerRoute
      ? findPersistentWatchSlot(activePlayer?.id)
      : miniVisible
        ? miniHostRef.current
        : handoffHostRef.current

    const moved = Boolean(target && video.parentElement !== target)
    if (target && moved) {
      logPersistentGeometry('reconcile:move-before', video, target, {
        onPlayerRoute,
        from: video.parentElement ? { id: video.parentElement.id, className: video.parentElement.className } : null,
      })
      if (onPlayerRoute && video.dataset.persistentAdopted === 'true') {
        preserveVideoFrameDuringMove(video, target)
      }
      if (video.currentSrc || video.src) {
        const duration = Number.isFinite(video.duration) ? video.duration : 0
        report({
          currentTime: video.currentTime || 0,
          duration,
          playing: !video.paused && !video.ended,
          muted: video.muted,
        })
      }
      target.appendChild(video)
      logPersistentGeometryNextFrame('reconcile:move-after-append', video, target, {
        onPlayerRoute,
      })
    }
    if (activePlayer) {
      video.poster = activePlayer.poster || ''
      video.loop = activePlayer.loop === true
    }
    const sourceChanged = activePlayer ? video.dataset.persistentSource !== activePlayer.src : false
    logPersistentPlayer('reconcile', {
      onPlayerRoute,
      miniVisible,
      target: target ? { id: target.id, className: target.className } : null,
      moved,
      sourceChanged,
      activePlayer: activePlayer ? { id: activePlayer.id, href: activePlayer.href, src: activePlayer.src, playing: activePlayer.playing } : null,
      video: describePersistentVideo(video),
    })
    if (activePlayer && sourceChanged) {
      video.dataset.persistentSource = activePlayer.src
      if (!activePlayer.externalSource) {
        video.src = activePlayer.src
        video.load()
        logPersistentPlayer('source:assigned', { src: activePlayer.src, video: describePersistentVideo(video) })
      }
      const restorePosition = () => {
        const savedReturnTime = Number(video.dataset.persistentReturnTime)
        const hasSavedReturn = video.dataset.persistentReturnHref === activePlayer.href
          && Number.isFinite(savedReturnTime)
          && savedReturnTime > activePlayer.currentTime + 1
        const savedTime = hasSavedReturn ? savedReturnTime : activePlayer.currentTime
        const targetTime = Math.min(savedTime, video.duration || savedTime)
        video.currentTime = targetTime
        logPersistentPlayer('source:position-restored', {
          targetTime,
          activePlayerTime: activePlayer.currentTime,
          savedReturnTime: hasSavedReturn ? savedReturnTime : null,
          video: describePersistentVideo(video),
        })
        if (activePlayer.playing && !activePlayer.externalSource) {
          void playMini(initialNavigationWasReloadRef.current && !hasNavigatedWithinTabRef.current && !onPlayerRoute)
        }
      }
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA) restorePosition()
      else video.addEventListener('loadedmetadata', restorePosition, { once: true })
    }
  }, [activePlayer, miniVisible, onPlayerRoute, playMini, report, playerElementVersion])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const sync = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      report({ currentTime: video.currentTime || 0, duration, playing: !video.paused && !video.ended, muted: video.muted })
      setMiniPlaying(!video.paused && !video.ended)
      setMiniMuted(video.muted)
    }
    const events = ['timeupdate', 'durationchange', 'play', 'pause', 'volumechange'] as const
    events.forEach((eventName) => video.addEventListener(eventName, sync))
    const diagnosticEvents = ['loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'playing', 'pause', 'waiting', 'stalled', 'error', 'emptied', 'resize'] as const
    const logMediaEvent = (event: Event) => {
      logPersistentPlayer(`media:${event.type}`, {
        currentTime: video.currentTime,
        savedReturnTime: video.dataset.persistentReturnTime ?? null,
        src: video.src,
        currentSrc: video.currentSrc,
        readyState: video.readyState,
        networkState: video.networkState,
        paused: video.paused,
        ended: video.ended,
        muted: video.muted,
        volume: video.volume,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        parentId: video.parentElement?.id ?? null,
        video: describePersistentVideo(video),
        mediaError: video.error ? { code: video.error.code, message: video.error.message } : null,
      })
    }
    diagnosticEvents.forEach((eventName) => video.addEventListener(eventName, logMediaEvent))
    return () => {
      events.forEach((eventName) => video.removeEventListener(eventName, sync))
      diagnosticEvents.forEach((eventName) => video.removeEventListener(eventName, logMediaEvent))
    }
  }, [report, activePlayer?.src, playerElementVersion])

  useEffect(() => {
    if (miniPosition) localStorage.setItem(MINI_LAYOUT_STORAGE_KEY, JSON.stringify(miniPosition))
    if (miniWidth) localStorage.setItem(`${MINI_LAYOUT_STORAGE_KEY}:width`, String(miniWidth))
  }, [miniPosition, miniWidth])

  useEffect(() => {
    const keepInsideViewport = () => {
      const bounds = miniContainerRef.current?.getBoundingClientRect()
      if (!bounds || !miniPosition) return
      setMiniPosition({
        left: Math.max(8, Math.min(miniPosition.left, window.innerWidth - bounds.width - 8)),
        top: Math.max(8, Math.min(miniPosition.top, window.innerHeight - bounds.height - 8)),
      })
    }
    window.addEventListener('resize', keepInsideViewport)
    return () => window.removeEventListener('resize', keepInsideViewport)
  }, [miniPosition])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !miniVisible || !activePlayer || !video.paused || !activePlayer.playing) return
    void playMini(initialNavigationWasReloadRef.current && !hasNavigatedWithinTabRef.current)
  }, [miniVisible, activePlayer?.id, activePlayer?.playing, playMini])

  const toggleMiniPlayback = async () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      await video.play()
      setMiniPlaying(true)
    } else {
      video.pause()
      setMiniPlaying(false)
    }
  }

  const handleMiniVideoClick = async () => {
    await toggleMiniPlayback()
  }

  const handleMiniSeek = (value: string) => {
    const video = videoRef.current
    if (!video) return
    video.currentTime = Number(value)
    report({ currentTime: video.currentTime, duration: Number.isFinite(video.duration) ? video.duration : 0, playing: !video.paused && !video.ended, muted: video.muted })
  }

  const closeMiniPlayer = () => {
    videoRef.current?.pause()
    clearStandbyPlayer()
    setMiniPlaying(false)
    setMiniVisible(false)
    setActivePlayer(null)
  }

  const handleDragStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.pointerType === 'mouse' && event.button !== 0) || !miniContainerRef.current) return
    const bounds = miniContainerRef.current.getBoundingClientRect()
    dragOffsetRef.current = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    setIsDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }

  const handleResizeStart = (event: React.PointerEvent<HTMLButtonElement>, corner: ResizeCorner) => {
    if ((event.pointerType === 'mouse' && event.button !== 0) || !miniContainerRef.current) return
    const bounds = miniContainerRef.current.getBoundingClientRect()
    resizeStartRef.current = {
      x: event.clientX,
      width: bounds.width,
      height: bounds.height,
      left: bounds.left,
      top: bounds.top,
      corner,
    }
    setMiniPosition((current) => current || { left: bounds.left, top: bounds.top })
    setIsResizing(true)
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
    event.stopPropagation()
  }

  useEffect(() => {
    if (!isDragging) return

    const handlePointerMove = (event: PointerEvent) => {
      const bounds = miniContainerRef.current?.getBoundingClientRect()
      if (!bounds) return
      const left = Math.max(8, Math.min(event.clientX - dragOffsetRef.current.x, window.innerWidth - bounds.width - 8))
      const top = Math.max(8, Math.min(event.clientY - dragOffsetRef.current.y, window.innerHeight - bounds.height - 8))
      setMiniPosition({ left, top })
    }
    const handlePointerUp = () => setIsDragging(false)

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [isDragging])

  useEffect(() => {
    if (!isResizing) return

    const handlePointerMove = (event: PointerEvent) => {
      const container = miniContainerRef.current
      if (!container) return
      const bounds = container.getBoundingClientRect()
      const isLeftCorner = resizeStartRef.current.corner.endsWith('w')
      const isTopCorner = resizeStartRef.current.corner.startsWith('n')
      const delta = isLeftCorner
        ? resizeStartRef.current.x - event.clientX
        : event.clientX - resizeStartRef.current.x
      const nextWidth = resizeStartRef.current.width + delta
      const maxWidth = Math.min(
        isLeftCorner
          ? resizeStartRef.current.left + resizeStartRef.current.width - 8
          : window.innerWidth - resizeStartRef.current.left - 8,
        640,
      )
      const safeMaxWidth = Math.max(220, maxWidth)
      const width = Math.max(220, Math.min(nextWidth, safeMaxWidth))
      const height = resizeStartRef.current.height * (width / resizeStartRef.current.width)
      setMiniWidth(width)
      setMiniPosition((current) => current ? {
        left: isLeftCorner ? resizeStartRef.current.left + resizeStartRef.current.width - width : current.left,
        top: isTopCorner ? resizeStartRef.current.top + resizeStartRef.current.height - height : current.top,
      } : current)
    }
    const handlePointerUp = () => setIsResizing(false)

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [isResizing])

  return (
    <PersistentSeriePlayerContext.Provider value={contextValue}>
      {children}
      <div
        ref={handoffHostRef}
        aria-hidden="true"
        data-persistent-handoff-host
        className={handoffVisible
          ? videoRef.current?.dataset.persistentTransitionPending === 'true'
            ? 'pointer-events-none fixed inset-0 z-[90] overflow-hidden bg-transparent'
            : 'pointer-events-none fixed inset-0 z-[90] overflow-hidden bg-black opacity-0'
          : 'pointer-events-none fixed left-0 top-0 h-px w-px overflow-hidden opacity-0'}
      />
      <div
        ref={standbyHostRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 h-px w-px overflow-hidden opacity-0"
      />
      {activePlayer && (
        <div
          ref={miniContainerRef}
          className={`${miniVisible && !onPlayerRoute ? 'fixed' : 'hidden'} z-[100] max-w-[calc(100vw-1rem)] select-none overflow-hidden rounded-xl border border-white/15 bg-zinc-950 shadow-2xl ring-1 ring-black/40 [touch-action:manipulation]`}
          style={{
            ...(miniPosition ? { left: miniPosition.left, top: miniPosition.top } : { right: 16, bottom: 16 }),
            ...(miniWidth ? { width: miniWidth } : { width: activePlayer.layout === 'portrait' ? 'min(220px,calc(100vw - 2rem))' : 'min(360px,calc(100vw - 2rem))' }),
            viewTransitionName: miniVisible && !onPlayerRoute
              ? miniTransitionName ?? 'floating-video-player'
              : 'none',
          }}
        >
          <div onPointerDown={handleDragStart} className={`pointer-events-auto absolute inset-x-0 top-0 z-30 h-10 cursor-grab touch-none bg-transparent ${isDragging ? 'cursor-grabbing' : ''}`} title="Arrastrar mini reproductor" aria-label="Arrastrar mini reproductor" />
          <div className="relative w-full" style={{ aspectRatio: activePlayer.layout === 'portrait' ? '9 / 16' : '16 / 9' }}>
            <div ref={miniHostRef} className="h-full w-full" onClick={() => void handleMiniVideoClick()} />
            {needsAudioActivation && miniVisible && !onPlayerRoute && <button type="button" onClick={() => void activateSound()} className="absolute inset-0 z-50 flex items-center justify-center bg-black/35 text-center text-xs font-semibold text-white" aria-label="Activar audio y reproducir"><span className="rounded-full bg-black/70 px-3 py-2 shadow-lg">Presionar para activar audio</span></button>}
            <button type="button" onClick={() => router.push(activePlayer.href)} className="absolute inset-x-0 bottom-0 z-30 h-9 cursor-pointer bg-transparent" title="Volver al episodio" aria-label="Volver al episodio" />
            <input aria-label="Posición del video" type="range" min={0} max={activePlayer.duration || 0} step={0.1} value={Math.min(activePlayer.currentTime, activePlayer.duration || 0)} onChange={(event) => handleMiniSeek(event.target.value)} className="absolute inset-x-3 bottom-1 z-40 h-5 cursor-pointer touch-none accent-red-500" />
          </div>
          <div className="flex items-center gap-2 px-3 py-2 text-white">
            <button type="button" onClick={() => void toggleMiniPlayback()} aria-label={miniPlaying ? 'Pausar' : 'Reproducir'} className="flex h-10 w-10 shrink-0 touch-manipulation items-center justify-center rounded-full bg-white/10 hover:bg-white/20">{miniPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
            <button type="button" onClick={() => router.push(activePlayer.href)} className="min-h-10 min-w-0 flex-1 touch-manipulation text-left" title="Volver al episodio"><span className="block truncate text-xs font-semibold">{activePlayer.title}</span><span className="block truncate text-[11px] text-white/60">{activePlayer.subtitle}</span></button>
            <button type="button" onClick={() => router.push(activePlayer.href)} aria-label="Abrir reproductor" title="Abrir reproductor" className="flex h-10 w-10 shrink-0 touch-manipulation items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><Maximize2 className="h-4 w-4" /></button>
            <button type="button" onClick={closeMiniPlayer} aria-label="Cerrar mini reproductor" title="Cerrar mini reproductor" className="flex h-10 w-10 shrink-0 touch-manipulation items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-4 w-4" /></button>
          </div>
          {(['nw', 'ne', 'sw', 'se'] as ResizeCorner[]).map((corner) => <button key={corner} type="button" onPointerDown={(event) => handleResizeStart(event, corner)} aria-label="Cambiar tamaño del mini reproductor" title="Cambiar tamaño" className={`absolute z-30 h-6 w-6 touch-none bg-transparent ${corner === 'nw' ? 'left-0 top-0 cursor-nwse-resize' : ''} ${corner === 'ne' ? 'right-0 top-0 cursor-nesw-resize' : ''} ${corner === 'sw' ? 'bottom-0 left-0 cursor-nesw-resize' : ''} ${corner === 'se' ? 'bottom-0 right-0 cursor-nwse-resize' : ''} ${isResizing ? 'opacity-100' : 'opacity-0 hover:opacity-100'}`} />)}
        </div>
      )}
    </PersistentSeriePlayerContext.Provider>
  )
}
