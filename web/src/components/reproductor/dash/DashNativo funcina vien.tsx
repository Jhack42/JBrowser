'use client'

import { useEffect, useRef, useState } from 'react'

interface DashNativoProps {
  manifestUrl: string
  title?: string
  autoplay?: boolean
}

export function DashNativo({ manifestUrl, title, autoplay = false }: DashNativoProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const playerRef = useRef<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [playerInfo, setPlayerInfo] = useState<string>('')
  const [qualities, setQualities] = useState<any[]>([])
  const [currentQuality, setCurrentQuality] = useState<number>(-1)

  useEffect(() => {
    let mounted = true

    const initPlayer = async () => {
      if (!videoRef.current || !mounted) return

      try {
        setIsLoading(true)
        setError(null)
        console.log('🎬 Iniciando dash.js Player...')

        const { MediaPlayer } = await import('dashjs')
        console.log('✅ dash.js importado:', MediaPlayer)

        const player = MediaPlayer().create()
        playerRef.current = player
        console.log('✅ Instancia de dash.js creada')

        const videoElement = videoRef.current
        
        // Event listener del video para loading state
        videoElement.addEventListener('loadedmetadata', () => {
          console.log('� Video: loadedmetadata')
          if (mounted) {
            setIsLoading(false)
          }
        })

        videoElement.addEventListener('canplay', () => {
          console.log('📡 Video: canplay')
          if (mounted) {
            setIsLoading(false)
          }
        })

        // Event listeners de dash.js para detectar cuando el manifest está listo
        player.on('streamInitialized', () => {
          console.log('📡 [DASH EVENT] streamInitialized - Stream listo')
          
          try {
            const bitrateList = (player as any).getBitrateInfoListFor('video')
            console.log('📊 Calidades disponibles:', bitrateList)
            
            if (bitrateList && bitrateList.length > 0) {
              const qualityOptions = bitrateList.map((bitrate: any, index: number) => ({
                id: index,
                bitrate: bitrate.bitrate,
                width: bitrate.width,
                height: bitrate.height,
                label: `${bitrate.height}p (${Math.round(bitrate.bitrate / 1000000)}Mbps)`
              })).sort((a: any, b: any) => b.height - a.height)
              
              if (mounted) {
                setQualities(qualityOptions)
                setPlayerInfo(`dash.js - ${qualityOptions.length} calidades`)
                setCurrentQuality(-1)
                console.log('✅ Selector de calidad configurado con', qualityOptions.length, 'calidades')
              }
            }
          } catch (err) {
            console.warn('⚠️ Error obteniendo calidades:', err)
            if (mounted) {
              setPlayerInfo('dash.js - Activo')
            }
          }
        })

        player.on('error', (e: any) => {
          console.error('❌ [DASH ERROR]', e)
          if (mounted) {
            setError(e.error?.message || 'Error en dash.js')
            setIsLoading(false)
          }
        })

        player.initialize(videoElement, manifestUrl, autoplay)
        console.log('✅ dash.js Player inicializado con manifest:', manifestUrl)

        console.log('✅ dash.js Player listo')

      } catch (err: any) {
        console.error('❌ Error inicializando dash.js:', err)
        if (mounted) {
          setError(err.message || 'Error al cargar el video')
          setIsLoading(false)
        }
      }
    }

    initPlayer()

    return () => {
      mounted = false
      if (playerRef.current) {
        console.log('🧹 Destruyendo dash.js player...')
        playerRef.current.reset()
      }
    }
  }, [manifestUrl, autoplay])

  const changeQuality = (qualityIndex: number) => {
    if (playerRef.current) {
      try {
        if (qualityIndex === -1) {
          playerRef.current.updateSettings({
            streaming: {
              abr: {
                autoSwitchBitrate: {
                  video: true
                }
              }
            }
          })
          console.log('🔄 Modo automático activado')
        } else {
          playerRef.current.updateSettings({
            streaming: {
              abr: {
                autoSwitchBitrate: {
                  video: false
                }
              }
            }
          })
          playerRef.current.setQualityFor('video', qualityIndex)
          console.log('🔄 Calidad cambiada a índice:', qualityIndex)
        }
        setCurrentQuality(qualityIndex)
      } catch (err) {
        console.error('❌ Error cambiando calidad:', err)
      }
    }
  }

  return (
    <div className="relative w-full">
      {title && (
        <h2 className="text-2xl font-bold mb-4">{title}</h2>
      )}
      
      <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
        <video
          ref={videoRef}
          className="w-full h-full"
          controls
          playsInline
        />
        
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 pointer-events-none" style={{ zIndex: 9999 }}>
            <div className="text-white text-lg">Cargando video...</div>
          </div>
        )}
        
        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/90" style={{ zIndex: 9999 }}>
            <div className="text-red-500 text-center p-4">
              <p className="font-bold mb-2">Error</p>
              <p className="text-sm">{error}</p>
            </div>
          </div>
        )}

        {playerInfo && !isLoading && !error && (
          <div className="absolute top-2 left-2 bg-orange-600 text-white text-xs px-3 py-1 rounded-full shadow-lg" style={{ zIndex: 100 }}>
            ✓ {playerInfo}
          </div>
        )}
      </div>

      {qualities.length > 0 && !error && (
        <div className="mt-4 p-4 bg-orange-50 dark:bg-orange-900/20 border-2 border-orange-300 dark:border-orange-700 rounded-lg">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-2xl">⚙️</span>
            <h3 className="font-bold text-lg">Seleccionar calidad de video</h3>
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
            Haz clic en un botón para cambiar la calidad manualmente, o usa "Auto" para calidad adaptativa.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => changeQuality(-1)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                currentQuality === -1
                  ? 'bg-orange-600 text-white shadow-lg'
                  : 'bg-white text-gray-700 hover:bg-orange-100 dark:bg-gray-700 dark:text-gray-300 border border-gray-300'
              }`}
            >
              🔄 Auto (Recomendado)
            </button>
            {qualities.map((quality, index) => (
              <button
                key={index}
                onClick={() => changeQuality(index)}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  currentQuality === index
                    ? 'bg-orange-600 text-white shadow-lg'
                    : 'bg-white text-gray-700 hover:bg-orange-100 dark:bg-gray-700 dark:text-gray-300 border border-gray-300'
                }`}
              >
                📺 {quality.height}p ({Math.round(quality.bitrate / 1000)}kbps)
              </button>
            ))}
          </div>
        </div>
      )}
      
      {qualities.length === 0 && !error && !isLoading && (
        <div className="mt-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-300 dark:border-yellow-700 rounded-lg">
          <p className="text-sm text-yellow-800 dark:text-yellow-200">
            ⏳ Cargando información de calidades... Si no aparecen, revisa la consola del navegador (F12).
          </p>
        </div>
      )}
    </div>
  )
}
