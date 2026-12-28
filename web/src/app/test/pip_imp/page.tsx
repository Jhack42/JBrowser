'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { usePictureInPicture, type PiPVideoItem } from '@/components/funcion/pip'

const videos: PiPVideoItem[] = [
  {
    id: 'iluminacion-cinematografica',
    title: 'Iluminación cinematográfica',
    file: 'video_test_Iluminacion_cinematografica.mp4',
    src: '/videos/video_test_Iluminacion_cinematografica.mp4',
  },
  {
    id: 'video-2',
    title: 'Video 2',
    file: 'video2.mp4',
    src: '/videos/video2.mp4',
  },
]

function getVideoIndex(videosList: PiPVideoItem[], videoId: string | null) {
  const index = videosList.findIndex(video => video.id === videoId)
  return index >= 0 ? index : 0
}

function PiPImportPageContent() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const videoRef = useRef<HTMLVideoElement>(null)
  const activeIndexRef = useRef(0)
  const loadRequestRef = useRef(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [isSwitching, setIsSwitching] = useState(false)
  const { pipSupported, isPiP, status, setStatus, togglePictureInPicture } = usePictureInPicture(videoRef)
  const videoId = searchParams.get('v')
  const requestedIndex = useMemo(() => getVideoIndex(videos, videoId), [videoId])
  const activeVideo = videos[activeIndex] ?? videos[0]

  const waitForVideoReady = (video: HTMLVideoElement) => new Promise<void>((resolve, reject) => {
    let finished = false

    const cleanup = () => {
      video.removeEventListener('loadedmetadata', onReady)
      video.removeEventListener('canplay', onReady)
      video.removeEventListener('error', onError)
    }

    const done = () => {
      if (finished) return
      finished = true
      cleanup()
      resolve()
    }

    const onReady = () => done()
    const onError = () => {
      if (finished) return
      finished = true
      cleanup()
      reject(new Error('No se pudo cargar el video'))
    }

    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      resolve()
      return
    }

    video.addEventListener('loadedmetadata', onReady, { once: true })
    video.addEventListener('canplay', onReady, { once: true })
    video.addEventListener('error', onError, { once: true })
  })

  const playVideo = async (video: HTMLVideoElement) => {
    try {
      await video.play()
    } catch (error) {
      console.warn('[PiP Test] No se pudo reproducir automáticamente', error)
      setStatus('Video cargado. El navegador bloqueo la reproduccion automatica.')
    }
  }

  const loadVideoAt = async (nextIndex: number, forcePlay = true) => {
    const video = videoRef.current
    const nextVideo = videos[nextIndex]
    if (!video || !nextVideo) return

    const requestId = loadRequestRef.current + 1
    loadRequestRef.current = requestId
    setIsSwitching(true)
    const wasPiP = document.pictureInPictureElement === video
    const shouldPlay = forcePlay || (!video.paused && !video.ended) || wasPiP

    try {
      setStatus(wasPiP ? 'Cambiando video dentro de Picture-in-Picture...' : 'Cambiando video...')

      video.pause()
      video.src = nextVideo.src
      video.load()
      await waitForVideoReady(video)

      if (loadRequestRef.current !== requestId) return

      activeIndexRef.current = nextIndex
      setActiveIndex(nextIndex)
      document.title = `${nextVideo.title} - Prueba PiP`

      if (shouldPlay) {
        await playVideo(video)
      }

      setStatus(wasPiP ? 'PiP actualizado y reproduciendo el nuevo video' : 'Video actualizado')
    } catch (error) {
      console.error('[PiP Test] Error cambiando video', error)
      setStatus('Error al cambiar el video')
    } finally {
      if (loadRequestRef.current === requestId) {
        setIsSwitching(false)
      }
    }
  }

  useEffect(() => {
    const video = videoRef.current
    const nextVideo = videos[requestedIndex]
    if (!video || !nextVideo) return

    const currentSrc = video.currentSrc || video.src

    if (currentSrc.endsWith(nextVideo.src)) {
      activeIndexRef.current = requestedIndex
      setActiveIndex(requestedIndex)
      document.title = `${nextVideo.title} - Prueba PiP`
      return
    }

    void loadVideoAt(requestedIndex, false)
  }, [requestedIndex])

  const pushVideoUrl = (nextIndex: number) => {
    const nextVideo = videos[nextIndex]
    if (!nextVideo) return

    router.push(`${pathname}?v=${encodeURIComponent(nextVideo.id)}`, { scroll: false })
  }

  const switchVideo = () => {
    const nextIndex = activeIndexRef.current === videos.length - 1 ? 0 : activeIndexRef.current + 1
    pushVideoUrl(nextIndex)
  }

  const playNextVideo = () => {
    const nextIndex = activeIndexRef.current === videos.length - 1 ? 0 : activeIndexRef.current + 1
    pushVideoUrl(nextIndex)
  }

  return (
    <main style={{ minHeight: '100vh', padding: 24, background: '#0f172a', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: 900, margin: '0 auto', display: 'grid', gap: 20 }}>
        <div>
          <h1 style={{ fontSize: 28, marginBottom: 12 }}>Reproductor nativo con PiP reutilizable</h1>
          <p style={{ margin: '0 0 8px', color: '#cbd5e1' }}>
            La página controla el reproductor y cambia el video mediante la URL. La lógica de PiP se importa desde el módulo reutilizable.
          </p>
          <p style={{ margin: 0, color: '#94a3b8' }}>Video actual: {activeVideo.title}</p>
          <p style={{ margin: 0, color: '#94a3b8' }}>{status}</p>
        </div>

        <video
          ref={videoRef}
          controls
          playsInline
          autoPlay
          muted
          preload="metadata"
          onEnded={playNextVideo}
          onPlay={() => setStatus(isPiP ? 'Reproduciendo en Picture-in-Picture' : 'Reproduciendo')}
          onPause={() => {
            if (!isSwitching) setStatus(isPiP ? 'Pausado en Picture-in-Picture' : 'Pausado')
          }}
          style={{ width: '100%', maxHeight: 520, borderRadius: 16, background: '#000' }}
        >
          Tu navegador no soporta el elemento de video.
        </video>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <button
            type="button"
            onClick={togglePictureInPicture}
            disabled={!pipSupported}
            style={{ padding: '12px 16px', borderRadius: 12, border: 'none', cursor: pipSupported ? 'pointer' : 'not-allowed', background: pipSupported ? '#2563eb' : '#475569', color: '#f8fafc', fontWeight: 700 }}
          >
            {isPiP ? 'Salir de PiP' : 'Activar PiP'}
          </button>
          <button
            type="button"
            onClick={switchVideo}
            disabled={isSwitching}
            style={{ padding: '12px 16px', borderRadius: 12, border: 'none', cursor: isSwitching ? 'wait' : 'pointer', background: '#14b8a6', color: '#0f172a', fontWeight: 700 }}
          >
            Cambiar video
          </button>
        </div>
      </div>
    </main>
  )
}

export default function PiPImportPage() {
  return (
    <Suspense fallback={null}>
      <PiPImportPageContent />
    </Suspense>
  )
}
