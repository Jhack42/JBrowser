import { useEffect, useRef, type RefObject } from 'react'
import type {
  HomeBackgroundFit,
  HomeBackgroundMedia,
  HomeBackgroundSelection
} from './background-types'
import './backgrounds.css'

interface BackgroundLayerProps {
  selection: HomeBackgroundSelection
  media: HomeBackgroundMedia | undefined
  fit: HomeBackgroundFit
  videoRef: RefObject<HTMLVideoElement | null>
  onMediaError: () => void
}

function BackgroundLayer({
  selection,
  media,
  fit,
  videoRef,
  onMediaError
}: BackgroundLayerProps): React.JSX.Element {
  const imageRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    if (!media) return
    const url = URL.createObjectURL(media.blob)
    const element = media.type === 'image' ? imageRef.current : videoRef.current
    if (element) element.src = url
    return () => {
      if (element) {
        element.removeAttribute('src')
        if (element instanceof HTMLVideoElement) element.load()
      }
      URL.revokeObjectURL(url)
    }
  }, [media, videoRef])

  useEffect(() => {
    const video = videoRef.current
    if (!video || media?.type !== 'video') return

    const syncPlayback = (): void => {
      if (document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        video.pause()
      } else {
        void video.play().catch(onMediaError)
      }
    }

    document.addEventListener('visibilitychange', syncPlayback)
    syncPlayback()
    return () => document.removeEventListener('visibilitychange', syncPlayback)
  }, [media?.type, onMediaError, videoRef])

  return (
    <div
      aria-hidden="true"
      className={`home-background${selection.kind === 'preset' ? ` preset-${selection.id}` : ` media-${media?.type ?? 'image'} media-fit-${fit}`}`}
    >
      {media?.type === 'image' && (
        <img ref={imageRef} className="home-background-image" alt="" onError={onMediaError} />
      )}
      {media?.type === 'video' && (
        <video
          ref={videoRef}
          autoPlay
          className="home-background-video"
          loop
          muted
          onError={onMediaError}
          playsInline
        />
      )}
      <div className="home-background-orb orb-one" />
      <div className="home-background-orb orb-two" />
      <div className="home-background-shade" />
    </div>
  )
}

export default BackgroundLayer
