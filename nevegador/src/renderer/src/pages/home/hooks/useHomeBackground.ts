import { useCallback, useEffect, useRef, useState } from 'react'
import type { BrowserHomeBackground } from '../../../../../preload/types'
import { getBackground } from '../services/home-service'
import {
  deleteBackgroundMedia,
  getBackgroundMedia,
  saveBackgroundMedia
} from '../backgrounds/background-store'
import type {
  HomeBackgroundFit,
  HomeBackgroundMedia,
  HomeBackgroundSelection,
  PresetBackgroundId
} from '../backgrounds/background-types'

const SELECTION_KEY = 'navegador.home.background.v2'
const FIT_KEY = 'navegador.home.background.fit'
const MAX_IMAGE_SIZE = 25 * 1024 * 1024
const MAX_VIDEO_SIZE = 150 * 1024 * 1024
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
const VIDEO_TYPES = new Set(['video/mp4', 'video/webm'])
const DEFAULT_SELECTION: HomeBackgroundSelection = { kind: 'preset', id: 'aurora' }

function isPresetId(value: unknown): value is PresetBackgroundId {
  return value === 'aurora' || value === 'nebula' || value === 'sunset' || value === 'ocean'
}

function isSelection(value: unknown): value is HomeBackgroundSelection {
  if (!value || typeof value !== 'object') return false
  const candidate = value as { kind?: unknown; id?: unknown }
  return (
    (candidate.kind === 'preset' && isPresetId(candidate.id)) ||
    (candidate.kind === 'media' && typeof candidate.id === 'string')
  )
}

function readSelection(): {
  selection: HomeBackgroundSelection
  error: string
  hasSavedSelection: boolean
} {
  try {
    const stored = localStorage.getItem(SELECTION_KEY)
    if (!stored) return { selection: DEFAULT_SELECTION, error: '', hasSavedSelection: false }
    const parsed: unknown = JSON.parse(stored)
    if (isSelection(parsed)) {
      return { selection: parsed, error: '', hasSavedSelection: true }
    }
    return {
      selection: DEFAULT_SELECTION,
      error: 'La configuración del fondo no es válida; se usó el fondo predeterminado.',
      hasSavedSelection: true
    }
  } catch (cause) {
    return {
      selection: DEFAULT_SELECTION,
      error: cause instanceof Error ? cause.message : 'No se pudo leer la configuración del fondo.',
      hasSavedSelection: false
    }
  }
}

function readBackgroundFit(): HomeBackgroundFit {
  return localStorage.getItem(FIT_KEY) === 'contain' ? 'contain' : 'cover'
}

function legacyPreset(background: BrowserHomeBackground): PresetBackgroundId {
  if (background === 'violet') return 'nebula'
  if (background === 'green') return 'ocean'
  return 'aurora'
}

function getMediaFileType(file: File): HomeBackgroundMedia['type'] {
  if (IMAGE_TYPES.has(file.type)) return 'image'
  if (VIDEO_TYPES.has(file.type)) return 'video'
  throw new Error('Elige una imagen JPG, PNG, WebP o AVIF, o un video MP4 o WebM.')
}

function isHomeBackgroundMedia(value: unknown): value is HomeBackgroundMedia {
  if (!value || typeof value !== 'object') return false
  const media = value as {
    id?: unknown
    name?: unknown
    type?: unknown
    mimeType?: unknown
    createdAt?: unknown
    blob?: unknown
  }
  return (
    typeof media.id === 'string' &&
    typeof media.name === 'string' &&
    (media.type === 'image' || media.type === 'video') &&
    typeof media.mimeType === 'string' &&
    typeof media.createdAt === 'number' &&
    media.blob instanceof Blob
  )
}

export function useHomeBackground(): {
  selection: HomeBackgroundSelection
  media: HomeBackgroundMedia[]
  activeMedia: HomeBackgroundMedia | undefined
  fit: HomeBackgroundFit
  error: string
  videoRef: React.RefObject<HTMLVideoElement | null>
  selectPreset: (id: PresetBackgroundId) => void
  selectMedia: (id: string) => void
  setFit: (fit: HomeBackgroundFit) => void
  addMedia: (file: File) => Promise<void>
  removeMedia: (id: string) => Promise<void>
  clearError: () => void
  reportError: (message: string) => void
} {
  const [initial] = useState(readSelection)
  const [selection, setSelection] = useState(initial.selection)
  const selectionRef = useRef(selection)
  const [media, setMedia] = useState<HomeBackgroundMedia[]>([])
  const [fit, setFitState] = useState<HomeBackgroundFit>(readBackgroundFit)
  const [error, setError] = useState(initial.error)
  const videoRef = useRef<HTMLVideoElement>(null)

  const persistSelection = useCallback((next: HomeBackgroundSelection): void => {
    try {
      localStorage.setItem(SELECTION_KEY, JSON.stringify(next))
      selectionRef.current = next
      setSelection(next)
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'No se pudo guardar la preferencia del fondo.'
      )
    }
  }, [])

  useEffect(() => {
    let active = true
    void getBackgroundMedia()
      .then((savedMedia) => {
        if (!savedMedia.every(isHomeBackgroundMedia)) {
          throw new Error('Hay un archivo de fondo guardado que no se puede leer.')
        }
        if (active) {
          setMedia(savedMedia)
          const currentSelection = selectionRef.current
          if (
            currentSelection.kind === 'media' &&
            !savedMedia.some((item) => item.id === currentSelection.id)
          ) {
            persistSelection(DEFAULT_SELECTION)
          }
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los fondos.')
        }
      })
    return () => {
      active = false
    }
  }, [persistSelection])

  useEffect(() => {
    if (initial.hasSavedSelection) return
    void getBackground()
      .then((background) => {
        const migrated = { kind: 'preset', id: legacyPreset(background) } as const
        setSelection(migrated)
        localStorage.setItem(SELECTION_KEY, JSON.stringify(migrated))
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo restaurar el fondo anterior.')
      })
  }, [initial.hasSavedSelection])

  const selectPreset = useCallback(
    (id: PresetBackgroundId): void => {
      persistSelection({ kind: 'preset', id })
    },
    [persistSelection]
  )

  const selectMedia = useCallback(
    (id: string): void => {
      if (media.some((item) => item.id === id)) persistSelection({ kind: 'media', id })
    },
    [media, persistSelection]
  )

  const setFit = useCallback((nextFit: HomeBackgroundFit): void => {
    try {
      localStorage.setItem(FIT_KEY, nextFit)
      setFitState(nextFit)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el modo de encuadre.')
    }
  }, [])

  const addMedia = useCallback(
    async (file: File): Promise<void> => {
      const type = getMediaFileType(file)
      const maxSize = type === 'image' ? MAX_IMAGE_SIZE : MAX_VIDEO_SIZE
      if (file.size === 0 || file.size > maxSize) {
        throw new Error(
          type === 'image'
            ? 'La imagen debe pesar menos de 25 MB.'
            : 'El video debe pesar menos de 150 MB.'
        )
      }

      const saved: HomeBackgroundMedia = {
        id: crypto.randomUUID(),
        name: file.name,
        type,
        mimeType: file.type,
        createdAt: Date.now(),
        blob: file
      }
      await saveBackgroundMedia(saved)
      setMedia((current) => [saved, ...current])
      persistSelection({ kind: 'media', id: saved.id })
    },
    [persistSelection]
  )

  const removeMedia = useCallback(
    async (id: string): Promise<void> => {
      await deleteBackgroundMedia(id)
      setMedia((current) => current.filter((item) => item.id !== id))
      if (selection.kind === 'media' && selection.id === id) {
        persistSelection(DEFAULT_SELECTION)
      }
    },
    [selection, persistSelection]
  )

  const activeMedia =
    selection.kind === 'media' ? media.find((item) => item.id === selection.id) : undefined

  return {
    selection,
    media,
    activeMedia,
    fit,
    error,
    videoRef,
    selectPreset,
    selectMedia,
    setFit,
    addMedia,
    removeMedia,
    clearError: useCallback(() => setError(''), []),
    reportError: setError
  }
}
