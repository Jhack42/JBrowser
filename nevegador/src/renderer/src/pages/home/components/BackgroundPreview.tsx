import { Play, Trash2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { HomeBackgroundMedia } from '../backgrounds/background-types'

interface BackgroundPreviewProps {
  media: HomeBackgroundMedia
  active: boolean
  onSelect: () => void
  onRemove: () => void
}

function BackgroundPreview({
  media,
  active,
  onSelect,
  onRemove
}: BackgroundPreviewProps): React.JSX.Element {
  const imageRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    if (media.type !== 'image') return
    const objectUrl = URL.createObjectURL(media.blob)
    const image = imageRef.current
    if (image) image.src = objectUrl
    return () => {
      if (image) image.removeAttribute('src')
      URL.revokeObjectURL(objectUrl)
    }
  }, [media])

  return (
    <div className={`saved-background${active ? ' selected' : ''}`}>
      <button
        aria-pressed={active}
        className="saved-background-preview"
        onClick={onSelect}
        title={`Usar ${media.name}`}
        type="button"
      >
        {media.type === 'image' ? (
          <img ref={imageRef} alt="" />
        ) : (
          <span className="saved-video-preview">
            <Play size={19} fill="currentColor" />
          </span>
        )}
      </button>
      <div className="saved-background-meta">
        <span title={media.name}>{media.name}</span>
        <button
          aria-label={`Eliminar ${media.name}`}
          className="background-delete"
          onClick={onRemove}
          type="button"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  )
}

export default BackgroundPreview
