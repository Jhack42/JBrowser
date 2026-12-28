'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

const VIDEO_LIST = [
  {
    id: 'jFuLi8XoNco',
    title: 'Iluminacion cinematografica',
    file: 'video_test_Iluminacion_cinematografica.mp4',
    src: '/videos/video_test_Iluminacion_cinematografica.mp4',
  },
  {
    id: 'ksjdfblabr',
    title: 'Video 2',
    file: 'video2.mp4',
    src: '/videos/video2.mp4',
  },
]

function getVideoIndex(videoId: string | null) {
  const index = VIDEO_LIST.findIndex(video => video.id === videoId)

  return index >= 0 ? index : 0
}

function PiPTestContent() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const videoRef = useRef<HTMLVideoElement>(null)
  const activeIndexRef = useRef(0)
  const loadRequestRef = useRef(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [isSwitching, setIsSwitching] = useState(false)
  const [pipSupported, setPipSupported] = useState(false)
  const [isPiP, setIsPiP] = useState(false)
  const [status, setStatus] = useState('Listo para probar Picture-in-Picture')
  const videoId = searchParams.get('v')
  const requestedIndex = useMemo(() => getVideoIndex(videoId), [videoId])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const supported = typeof document !== 'undefined'
      && 'pictureInPictureEnabled' in document
      && document.pictureInPictureEnabled
      && !video.disablePictureInPicture

    setPipSupported(Boolean(supported))

    const onEnterPiP = () => {
      setIsPiP(true)
      setStatus('Picture-in-Picture activo')
      console.log('[PiP] enterPictureInPicture')
    }

    const onLeavePiP = () => {
      setIsPiP(false)
      setStatus('Picture-in-Picture inactivo')
      console.log('[PiP] leavePictureInPicture')
    }

    video.addEventListener('enterpictureinpicture', onEnterPiP)
    video.addEventListener('leavepictureinpicture', onLeavePiP)

    return () => {
      video.removeEventListener('enterpictureinpicture', onEnterPiP)
      video.removeEventListener('leavepictureinpicture', onLeavePiP)
    }
  }, [])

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
      console.warn('[PiP Test] No se pudo reproducir automaticamente', error)
      setStatus('Video cargado. El navegador bloqueo la reproduccion automatica.')
    }
  }

  const loadVideoAt = async (nextIndex: number, forcePlay = true) => {
    const video = videoRef.current
    if (!video) return

    const requestId = loadRequestRef.current + 1
    loadRequestRef.current = requestId
    setIsSwitching(true)
    const nextVideo = VIDEO_LIST[nextIndex]
    const wasPiP = document.pictureInPictureElement === video
    const shouldPlay = forcePlay || (!video.paused && !video.ended) || wasPiP

    try {
      setStatus(wasPiP ? 'Cambiando video dentro de Picture-in-Picture...' : 'Cambiando video...')
      console.log('[PiP Test] Cambiando video a:', nextVideo.src, 'PiP activo:', wasPiP)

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
    if (!video) return

    const nextVideo = VIDEO_LIST[requestedIndex]
    const currentSrc = video.currentSrc || video.src

    if (currentSrc.endsWith(nextVideo.src)) {
      activeIndexRef.current = requestedIndex
      setActiveIndex(requestedIndex)
      document.title = `${nextVideo.title} - Prueba PiP`

      return
    }

    void loadVideoAt(requestedIndex, false)
  }, [requestedIndex])

  const togglePictureInPicture = async () => {
    const video = videoRef.current
    if (!video || !pipSupported) return

    try {
      if (document.pictureInPictureElement === video) {
        await document.exitPictureInPicture()
      } else {
        if (video.readyState < HTMLMediaElement.HAVE_METADATA) {
          await waitForVideoReady(video)
        }
        if (video.paused) {
          await playVideo(video)
        }
        await video.requestPictureInPicture()
      }
    } catch (error) {
      console.error('[PiP Test] togglePictureInPicture error', error)
      setStatus('Error al alternar Picture-in-Picture')
    }
  }

  const switchVideo = () => {
    const nextIndex = activeIndexRef.current === 0 ? 1 : 0
    const nextVideo = VIDEO_LIST[nextIndex]

    router.push(`${pathname}?v=${encodeURIComponent(nextVideo.id)}`, { scroll: false })
  }

  const playNextVideo = () => {
    const nextIndex = activeIndexRef.current === 0 ? 1 : 0
    const nextVideo = VIDEO_LIST[nextIndex]

    router.push(`${pathname}?v=${encodeURIComponent(nextVideo.id)}`, { scroll: false })
  }

  return (
    <main style={{ minHeight: '100vh', padding: '24px', background: '#0f172a', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: 900, margin: '0 auto', display: 'grid', gap: 20 }}>
        <div>
          <h1 style={{ fontSize: 28, marginBottom: 12 }}>Prueba Picture-in-Picture</h1>
          <p style={{ margin: '0 0 8px', color: '#cbd5e1' }}>
            Usa el boton de PiP y luego cambia el video. La URL cambia como /test/pip?v={VIDEO_LIST[activeIndex].id}, pero el mismo reproductor sigue vivo.
          </p>
          <p style={{ margin: 0, color: '#94a3b8' }}>Video actual: {VIDEO_LIST[activeIndex].file}</p>
          <p style={{ margin: 0, color: '#94a3b8' }}>ID actual: {VIDEO_LIST[activeIndex].id}</p>
          <p style={{ margin: 0, color: '#94a3b8' }}>{status}</p>
        </div>

        <div>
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
        </div>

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

        <div style={{ padding: 16, borderRadius: 16, background: '#020617', color: '#cbd5e1' }}>
          <p style={{ margin: '0 0 8px', fontWeight: 700 }}>Instrucciones</p>
          <ol style={{ paddingLeft: 20, margin: 0, color: '#cbd5e1' }}>
            <li>Haz clic en <strong>Activar PiP</strong>.</li>
            <li>Cambia a otra pestana o minimiza el navegador.</li>
            <li>Haz clic en <strong>Cambiar video</strong>.</li>
            <li>La URL debe cambiar de <strong>?v=jFuLi8XoNco</strong> a <strong>?v=ksjdfblabr</strong> sin recargar la pagina.</li>
          </ol>
        </div>
      </div>
    </main>
  )
}


export default function PiPTestPage() {
  return (
    <Suspense fallback={null}>
      <PiPTestContent />
    </Suspense>
  )
}
