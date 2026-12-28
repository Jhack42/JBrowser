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
  const [showQualityMenu, setShowQualityMenu] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Detectar cambios de fullscreen
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isCurrentlyFullscreen = !!(document.fullscreenElement || 
        (document as any).webkitFullscreenElement || 
        (document as any).mozFullScreenElement || 
        (document as any).msFullscreenElement)
      setIsFullscreen(isCurrentlyFullscreen)
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
    document.addEventListener('mozfullscreenchange', handleFullscreenChange)
    document.addEventListener('MSFullscreenChange', handleFullscreenChange)

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange)
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange)
    }
  }, [])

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
        setShowQualityMenu(false)
      } catch (err) {
        console.error('❌ Error cambiando calidad:', err)
      }
    }
  }

  return (
    <div className="relative w-full">
      <div className="relative bg-black overflow-hidden">
        <video
          ref={videoRef}
          className="w-full h-auto"
          controls
          playsInline
        />
        
        {title && !isLoading && !error && isFullscreen && (
          <div className="absolute top-4 left-4 bg-black/70 text-white text-base px-4 py-2 rounded shadow-lg pointer-events-none" style={{ zIndex: 10000 }}>
            {title}
          </div>
        )}
        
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

        {!isLoading && !error && qualities.length > 0 && (
          <div className="absolute top-4 right-4" style={{ zIndex: 20 }}>
            {showQualityMenu && (
              <div className="mb-2 bg-black/90 rounded-lg overflow-hidden shadow-xl min-w-[180px]">
                <div className="py-2">
                  <button
                    onClick={() => changeQuality(-1)}
                    className={`w-full px-4 py-2 text-left text-white hover:bg-white/20 transition-colors ${
                      currentQuality === -1 ? 'bg-orange-600' : ''
                    }`}
                  >
                    🔄 Auto
                  </button>
                  {qualities.map((quality, index) => (
                    <button
                      key={index}
                      onClick={() => changeQuality(index)}
                      className={`w-full px-4 py-2 text-left text-white hover:bg-white/20 transition-colors ${
                        currentQuality === index ? 'bg-orange-600' : ''
                      }`}
                    >
                      📺 {quality.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button
              onClick={() => setShowQualityMenu(!showQualityMenu)}
              className="bg-orange-600/90 hover:bg-orange-600 text-white px-3 py-2 rounded-lg transition-colors flex items-center gap-2 shadow-lg"
              title="Seleccionar calidad"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3"/>
                <path d="M12 1v6m0 6v6"/>
                <path d="m4.93 4.93 4.24 4.24m5.66 5.66 4.24 4.24"/>
                <path d="m1 12 6 0m6 0 6 0"/>
                <path d="m4.93 19.07 4.24-4.24m5.66-5.66 4.24-4.24"/>
              </svg>
              <span className="text-sm font-semibold">
                {currentQuality === -1 ? 'Auto' : qualities.find((q, idx) => idx === currentQuality)?.label || 'Calidad'}
              </span>
            </button>
          </div>
        )}
      </div>

    </div>
  )
}
