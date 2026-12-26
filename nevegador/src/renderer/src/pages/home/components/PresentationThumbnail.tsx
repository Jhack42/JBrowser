import { useEffect, useRef, useState } from 'react'

interface PresentationThumbnailProps {
  source: 'folder' | 'collection'
  imageId: string
  collectionId?: string
  alt: string
  onError: (message: string) => void
}

function PresentationThumbnail({
  source,
  imageId,
  collectionId,
  alt,
  onError
}: PresentationThumbnailProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const [visibility, setVisibility] = useState({ visible: false, generation: 0 })
  const [thumbnail, setThumbnail] = useState<{ key: string; url: string } | null>(null)
  const requestKey = JSON.stringify([source, collectionId, imageId, visibility.generation])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisibility((current) => {
          if (current.visible === entry.isIntersecting) return current
          return {
            visible: entry.isIntersecting,
            generation: current.generation + (entry.isIntersecting ? 1 : 0)
          }
        })
      },
      { rootMargin: '120px' }
    )
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visibility.visible) return
    let active = true
    let objectUrl = ''
    const imageElement = imageRef.current
    void window.browserHome
      .getPresentationImage(source, imageId, collectionId, true)
      .then((image) => {
        if (!active) return
        objectUrl = URL.createObjectURL(
          new Blob([Uint8Array.from(image.bytes)], { type: image.mimeType })
        )
        setThumbnail({ key: requestKey, url: objectUrl })
      })
      .catch((cause: unknown) => {
        if (active) {
          onError(
            cause instanceof Error
              ? cause.message
              : 'No se pudo cargar una miniatura de la colección.'
          )
        }
      })
    return () => {
      active = false
      imageElement?.removeAttribute('src')
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [collectionId, imageId, onError, requestKey, source, visibility.visible])

  return (
    <div className="presentation-thumbnail" ref={containerRef}>
      {visibility.visible && thumbnail?.key === requestKey && (
        <img
          alt={alt}
          loading="lazy"
          onError={() => onError('No se pudo mostrar una miniatura de la colección.')}
          ref={imageRef}
          src={thumbnail.url}
        />
      )}
    </div>
  )
}

export default PresentationThumbnail
