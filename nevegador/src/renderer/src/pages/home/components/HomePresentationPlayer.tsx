import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { HomePresentationState } from '../../../../../preload/types'
import { getPresentationImages } from '../hooks/useHomePresentations'

interface HomePresentationPlayerProps {
  state: HomePresentationState | null
  onError: (message: string) => void
}

function HomePresentationPlayer({
  state,
  onError
}: HomePresentationPlayerProps): React.JSX.Element | null {
  const presentation = useMemo(() => getPresentationImages(state), [state])
  const images = presentation?.images ?? []
  const settings = state?.settings
  const imageKey = JSON.stringify([
    presentation?.source,
    presentation?.collectionId,
    ...images.map((image) => image.id)
  ])
  const [cursor, setCursor] = useState({ key: imageKey, index: 0 })
  const index = cursor.key === imageKey && cursor.index < images.length ? cursor.index : 0
  const [playback, setPlayback] = useState({
    autoplay: settings?.autoplay ?? false,
    playing: settings?.autoplay ?? false
  })
  const playing =
    playback.autoplay === settings?.autoplay ? playback.playing : (settings?.autoplay ?? false)
  const [loadedImage, setLoadedImage] = useState<{ key: string; url: string } | null>(null)
  const history = useRef<{ key: string; items: number[]; position: number }>({
    key: imageKey,
    items: [0],
    position: 0
  })
  const visibleRef = useRef(!document.hidden)

  useEffect(() => {
    const updateVisibility = (): void => {
      visibleRef.current = !document.hidden
    }
    document.addEventListener('visibilitychange', updateVisibility)
    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  const setCurrentIndex = useCallback(
    (nextIndex: number): void => {
      setCursor({ key: imageKey, index: nextIndex })
    },
    [imageKey]
  )

  const next = useCallback((): void => {
    if (images.length < 2) return
    const current = index
    let nextIndex =
      settings?.order === 'random'
        ? Math.floor(Math.random() * images.length)
        : (current + 1) % images.length
    if (settings?.order === 'random' && nextIndex === current) {
      nextIndex = (current + 1) % images.length
    }
    if (history.current.key !== imageKey) {
      history.current = { key: imageKey, items: [current], position: 0 }
    }
    const items = history.current.items.slice(0, history.current.position + 1)
    items.push(nextIndex)
    history.current = { key: imageKey, items, position: items.length - 1 }
    setCurrentIndex(nextIndex)
  }, [imageKey, images.length, index, settings?.order, setCurrentIndex])

  const previous = useCallback((): void => {
    if (images.length < 2) return
    if (history.current.key !== imageKey) {
      history.current = { key: imageKey, items: [index], position: 0 }
    }
    if (history.current.position > 0) {
      const position = history.current.position - 1
      const previousIndex = history.current.items[position]
      history.current = { ...history.current, position }
      setCurrentIndex(previousIndex)
      return
    }
    setCurrentIndex((index - 1 + images.length) % images.length)
  }, [imageKey, images.length, index, setCurrentIndex])

  useEffect(() => {
    if (!playing || !settings?.autoplay || !settings.intervalSeconds || images.length < 2) {
      return
    }
    const timer = window.setInterval(() => {
      if (visibleRef.current) next()
    }, settings.intervalSeconds * 1000)
    return () => window.clearInterval(timer)
  }, [images.length, next, playing, settings?.autoplay, settings?.intervalSeconds])

  const currentImage = images[index]
  useEffect(() => {
    if (!currentImage || !presentation || !settings || settings.source === 'none') return
    let active = true
    let objectUrl = ''
    const key = JSON.stringify([presentation.source, presentation.collectionId, currentImage.id])
    void window.browserHome
      .getPresentationImage(presentation.source, currentImage.id, presentation.collectionId, false)
      .then((image) => {
        if (!active) return
        objectUrl = URL.createObjectURL(
          new Blob([Uint8Array.from(image.bytes)], { type: image.mimeType })
        )
        setLoadedImage({ key, url: objectUrl })
      })
      .catch((cause: unknown) => {
        if (active) {
          onError(
            cause instanceof Error ? cause.message : 'No se pudo cargar la imagen de presentación.'
          )
        }
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [currentImage, onError, presentation, settings])

  if (!presentation || !settings || images.length === 0 || !currentImage) return null
  const currentImageKey = JSON.stringify([
    presentation.source,
    presentation.collectionId,
    currentImage.id
  ])

  return (
    <div aria-label="Reproductor de presentaciones" className="home-presentation-player">
      {loadedImage?.key === currentImageKey && (
        <img
          alt=""
          className={`presentation-slide fit-${settings.fit}${settings.transition === 'ken-burns' && settings.fit === 'cover' ? ' ken-burns' : ''}`}
          key={`${currentImage.id}-${index}`}
          onError={() => onError('No se pudo mostrar la imagen de presentación.')}
          src={loadedImage.url}
        />
      )}
      <div className="presentation-dim" style={{ opacity: settings.dim / 100 }} />
      <div
        aria-label="Controles de la presentación"
        className="presentation-player-controls"
        role="group"
      >
        <button aria-label="Imagen anterior" onClick={previous} type="button">
          <SkipBack size={16} />
        </button>
        <button
          aria-label={playing ? 'Pausar presentación' : 'Reanudar presentación'}
          disabled={!settings.autoplay}
          onClick={() => setPlayback({ autoplay: settings.autoplay, playing: !playing })}
          type="button"
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button aria-label="Imagen siguiente" onClick={next} type="button">
          <SkipForward size={16} />
        </button>
        <span aria-live="polite">
          {index + 1} / {images.length}
        </span>
      </div>
    </div>
  )
}

export default HomePresentationPlayer
