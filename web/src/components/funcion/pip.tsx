'use client'

import { useCallback, useEffect, useState, type RefObject } from 'react'

let activePiPVideoElement: HTMLVideoElement | null = null

export type PiPVideoItem = {
  id: string
  title: string
  file: string
  src: string
}

type UsePictureInPictureOptions = {
  initialStatus?: string
  onStatusChange?: (status: string) => void
  onPiPStateChange?: (isPiP: boolean) => void
}

type UsePictureInPictureResult = {
  pipSupported: boolean
  isPiP: boolean
  status: string
  setStatus: (status: string) => void
  togglePictureInPicture: () => Promise<void>
}

function waitForVideoReady(video: HTMLVideoElement) {
  return new Promise<void>((resolve, reject) => {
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
}

function getPictureInPictureSupport(video: HTMLVideoElement | null) {
  return Boolean(
    typeof document !== 'undefined'
      && 'pictureInPictureEnabled' in document
      && document.pictureInPictureEnabled
      && video
      && typeof video.requestPictureInPicture === 'function'
      && !video.disablePictureInPicture,
  )
}

export function getActivePiPVideoElement() {
  return activePiPVideoElement
}

export function usePictureInPicture(
  videoRef: RefObject<HTMLVideoElement | null>,
  options: UsePictureInPictureOptions = {},
): UsePictureInPictureResult {
  const [pipSupported, setPipSupported] = useState(false)
  const [isPiP, setIsPiP] = useState(false)
  const [status, setStatusState] = useState(options.initialStatus ?? 'Listo para usar Picture-in-Picture')

  const updateStatus = useCallback((nextStatus: string) => {
    setStatusState(nextStatus)
    options.onStatusChange?.(nextStatus)
  }, [options.onStatusChange])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    setPipSupported(getPictureInPictureSupport(video))

    const onEnterPiP = () => {
      activePiPVideoElement = video
      setIsPiP(true)
      updateStatus('Picture-in-Picture activo')
      options.onPiPStateChange?.(true)
    }

    const onLeavePiP = () => {
      if (activePiPVideoElement === video) {
        activePiPVideoElement = null
      }
      setIsPiP(false)
      updateStatus('Picture-in-Picture inactivo')
      options.onPiPStateChange?.(false)
    }

    video.addEventListener('enterpictureinpicture', onEnterPiP)
    video.addEventListener('leavepictureinpicture', onLeavePiP)

    return () => {
      video.removeEventListener('enterpictureinpicture', onEnterPiP)
      video.removeEventListener('leavepictureinpicture', onLeavePiP)
    }
  }, [options.onPiPStateChange, updateStatus, videoRef])

  const playVideo = useCallback(async (video: HTMLVideoElement) => {
    try {
      await video.play()
    } catch (error) {
      console.warn('[PiP] No se pudo reproducir automáticamente', error)
      updateStatus('Video cargado. El navegador bloqueo la reproduccion automatica.')
    }
  }, [updateStatus])

  const togglePictureInPicture = useCallback(async () => {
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

        activePiPVideoElement = video
        await video.requestPictureInPicture()
      }
    } catch (error) {
      if (activePiPVideoElement === video) {
        activePiPVideoElement = null
      }
      console.error('[PiP] Error al alternar Picture-in-Picture', error)
      updateStatus('Error al alternar Picture-in-Picture')
    }
  }, [pipSupported, playVideo, updateStatus, videoRef])

  return {
    pipSupported,
    isPiP,
    status,
    setStatus: updateStatus,
    togglePictureInPicture,
  }
}

export default function PictureInPicturePlayer() {
  return null
}
