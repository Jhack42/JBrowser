'use client'

import { useEffect, useRef, useState } from 'react'

interface ShakaPlayerDashProps {
  manifestUrl: string
  title?: string
  autoplay?: boolean
}

export function ShakaPlayerDash({ manifestUrl, title, autoplay = false }: ShakaPlayerDashProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<any>(null)
  const initializingRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [playerInfo, setPlayerInfo] = useState<string>('')
  const [shakaReady, setShakaReady] = useState(false)

  // Verificar si Shaka Player ya está cargado globalmente
  useEffect(() => {
    const checkShaka = () => {
      if ((window as any).shaka) {
        console.log('✅ Shaka Player ya disponible globalmente')
        setShakaReady(true)
      } else {
        console.log('⏳ Esperando Shaka Player...')
        setTimeout(checkShaka, 100)
      }
    }
    checkShaka()
  }, [])
  const [qualities, setQualities] = useState<any[]>([])
  const [selectedQuality, setSelectedQuality] = useState<number>(-1)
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
    if (!shakaReady) return

    let mounted = true

    const initPlayer = async () => {
      console.log('🔵 [INICIO] initPlayer llamado')
      
      // Prevenir doble inicialización (React Strict Mode)
      if (initializingRef.current) {
        console.log('⚠️ [SKIP] Ya hay una inicialización en progreso')
        return
      }
      
      if (playerRef.current) {
        console.log('⚠️ [SKIP] Player ya existe')
        return
      }
      
      initializingRef.current = true
      console.log('🔵 [CHECK] videoRef.current:', !!videoRef.current)
      console.log('🔵 [CHECK] containerRef.current:', !!containerRef.current)
      console.log('🔵 [CHECK] mounted:', mounted)
      console.log('🔵 [CHECK] window.shaka:', !!(window as any).shaka)
      
      if (!videoRef.current || !containerRef.current || !mounted) {
        console.log('❌ [ABORT] Condiciones iniciales no cumplidas')
        initializingRef.current = false
        return
      }
      if (!(window as any).shaka) {
        console.log('❌ [ABORT] Shaka no disponible en window')
        initializingRef.current = false
        return
      }

      try {
        setIsLoading(true)
        setError(null)
        console.log('🎬 [PASO 1] Iniciando Shaka Player para DASH...')
        console.log('🎬 [PASO 1] Manifest URL:', manifestUrl)

        const shaka = (window as any).shaka
        console.log('🎬 [PASO 2] Referencia a shaka obtenida')

        shaka.polyfill.installAll()
        console.log('✅ [PASO 3] Polyfills instalados')

        if (!shaka.Player.isBrowserSupported()) {
          console.error('❌ [PASO 4] Navegador no soportado')
          if (mounted) {
            setError('Tu navegador no soporta streaming adaptativo')
            setIsLoading(false)
          }
          return
        }
        console.log('✅ [PASO 4] Navegador soportado')

        console.log('🎮 [PASO 5] Creando Shaka Player...')
        const player = new shaka.Player(videoRef.current)
        playerRef.current = player
        console.log('✅ [PASO 5] Player creado y attached al video element')

        // Configuración específica para DASH
        console.log('⚙️ [PASO 6] Configurando player...')
        const config = {
          streaming: {
            bufferingGoal: 30,
            rebufferingGoal: 2,
            bufferBehind: 30,
            retryParameters: {
              timeout: 30000,
              maxAttempts: 3,
              baseDelay: 1000,
              backoffFactor: 2,
              fuzzFactor: 0.5
            }
          },
          abr: {
            enabled: true,
            defaultBandwidthEstimate: 5000000
          },
          manifest: {
            retryParameters: {
              timeout: 30000,
              maxAttempts: 3,
              baseDelay: 1000,
              backoffFactor: 2,
              fuzzFactor: 0.5
            },
            dash: {
              ignoreMinBufferTime: false
            }
          }
        }
        console.log('⚙️ [PASO 6.1] Config object:', JSON.stringify(config, null, 2))
        player.configure(config)
        console.log('✅ [PASO 6.2] Player configurado para DASH')
        
        // Configurar request filter para CORS
        console.log('🌐 [PASO 7] Configurando request filter para CORS...')
        player.getNetworkingEngine().registerRequestFilter((type: any, request: any) => {
          console.log('🌐 [REQUEST FILTER] Type:', type, 'URL:', request.uris[0])
          // No enviar credenciales para evitar problemas de CORS
          request.allowCrossSiteCredentials = false
          // Agregar headers necesarios
          request.headers = request.headers || {}
        })
        
        // Configurar response filter para debugging
        player.getNetworkingEngine().registerResponseFilter((type: any, response: any) => {
          console.log('🌐 [RESPONSE FILTER] Type:', type, 'Status:', response.status)
          console.log('🌐 [RESPONSE FILTER] Headers:', response.headers)
        })
        console.log('✅ [PASO 7] Request/Response filters configurados')

        console.log('🎧 [PASO 8] Registrando event listeners...')
        
        // Event listeners del video element
        const videoElement = videoRef.current
        const handleCanPlay = () => {
          console.log('📺 [VIDEO] canplay - Video listo para reproducir')
          if (mounted) {
            setIsLoading(false)
          }
        }
        
        const handleLoadedMetadata = () => {
          console.log('📺 [VIDEO] loadedmetadata - Metadata cargada')
        }
        
        const handleLoadedData = () => {
          console.log('📺 [VIDEO] loadeddata - Datos cargados')
          if (mounted) {
            setIsLoading(false)
          }
        }
        
        videoElement.addEventListener('canplay', handleCanPlay)
        videoElement.addEventListener('loadedmetadata', handleLoadedMetadata)
        videoElement.addEventListener('loadeddata', handleLoadedData)
        
        player.addEventListener('error', (event: any) => {
          const detail = event.detail
          console.error('❌ [ERROR EVENT] Shaka Player error:', detail)
          console.error('❌ [ERROR EVENT] Code:', detail?.code)
          console.error('❌ [ERROR EVENT] Category:', detail?.category)
          console.error('❌ [ERROR EVENT] Severity:', detail?.severity)
          console.error('❌ [ERROR EVENT] Message:', detail?.message)
          console.error('❌ [ERROR EVENT] Data:', detail?.data)
          console.error('❌ [ERROR EVENT] Stack:', detail?.stack)
          
          let errorMessage = 'Error desconocido'
          
          if (detail) {
            const code = detail.code
            const category = detail.category
            
            // Errores de red (categoría 1)
            if (category === 1 || code === 1001 || code === 1002) {
              errorMessage = 'Error de red: No se puede conectar al servidor. Verifica que el servidor esté corriendo.'
            }
            // Errores HTTP (categoría 7)
            else if (category === 7) {
              if (code === 7000) {
                errorMessage = 'Error HTTP: Respuesta incorrecta del servidor'
              } else if (code === 7001) {
                errorMessage = 'Error HTTP: Respuesta malformada del servidor'
              } else if (code === 7002) {
                errorMessage = 'Error HTTP: No se puede cargar el manifest. Verifica:\n• El servidor está corriendo\n• La URL es correcta\n• CORS está configurado'
              }
            }
            // Errores de manifest (categoría 4)
            else if (category === 4) {
              errorMessage = 'Error de manifest: El archivo DASH no es válido o está corrupto'
            }
            // Otros errores
            else {
              errorMessage = detail.message || `Error ${code} (categoría ${category})`
            }
          }
          
          if (mounted) {
            setError(errorMessage)
            setIsLoading(false)
          }
        })

        player.addEventListener('buffering', (event: any) => {
          console.log('📦 [BUFFERING] Estado:', event.buffering)
        })
        console.log('✅ [PASO 8] Event listeners registrados')

        console.log('📡 [PASO 9] Cargando manifest DASH:', manifestUrl)
        console.log('📡 [PASO 9.1] Llamando player.load()...')
        await player.load(manifestUrl)
        console.log('✅ [PASO 9.2] player.load() completado exitosamente')
        console.log('✅ [PASO 9.3] Manifest DASH cargado exitosamente')

        if (mounted) {
          setIsLoading(false)
          const tracks = player.getVariantTracks()
          setPlayerInfo(`Shaka Player DASH - ${tracks.length} calidades`)
          console.log('📊 Calidades disponibles:', tracks)
          
          // Configurar calidades disponibles
          const qualityOptions = tracks
            .filter((track: any) => track.type === 'variant')
            .map((track: any) => ({
              id: track.id,
              height: track.height,
              width: track.width,
              bandwidth: track.bandwidth,
              label: `${track.height}p (${Math.round(track.bandwidth / 1000000)}Mbps)`
            }))
            .sort((a: any, b: any) => b.height - a.height)
          
          setQualities(qualityOptions)
          console.log('📊 Opciones de calidad:', qualityOptions)
        }

        if (autoplay && videoRef.current) {
          try {
            await videoRef.current.play()
            console.log('▶️ Reproducción iniciada')
          } catch (err) {
            console.warn('⚠️ Autoplay bloqueado:', err)
          }
        }
        
        initializingRef.current = false
        console.log('✅ [COMPLETO] Inicialización finalizada exitosamente')

      } catch (err: any) {
        initializingRef.current = false
        console.error('❌ [CATCH BLOCK] Error inicializando Shaka Player:', err)
        console.error('❌ [CATCH BLOCK] Error type:', typeof err)
        console.error('❌ [CATCH BLOCK] Error name:', err?.name)
        console.error('❌ [CATCH BLOCK] Error message:', err?.message)
        console.error('❌ [CATCH BLOCK] Error code:', err?.code)
        console.error('❌ [CATCH BLOCK] Error category:', err?.category)
        console.error('❌ [CATCH BLOCK] Error severity:', err?.severity)
        console.error('❌ [CATCH BLOCK] Error stack:', err?.stack)
        console.error('❌ [CATCH BLOCK] Error completo:', JSON.stringify(err, null, 2))
        
        if (mounted) {
          setError(err.message || 'Error al cargar el video')
          setIsLoading(false)
        }
      }
    }

    initPlayer()

    return () => {
      mounted = false
      console.log('🧹 [CLEANUP] Iniciando limpieza...')
      
      // Limpiar event listeners del video
      if (videoRef.current) {
        const videoElement = videoRef.current
        videoElement.removeEventListener('canplay', () => {})
        videoElement.removeEventListener('loadedmetadata', () => {})
        videoElement.removeEventListener('loadeddata', () => {})
      }
      
      if (playerRef.current) {
        console.log('🧹 [CLEANUP] Destruyendo player...')
        try {
          playerRef.current.destroy()
        } catch (e) {
          console.warn('⚠️ Error destruyendo player:', e)
        }
        playerRef.current = null
      }
      
      initializingRef.current = false
      console.log('✅ [CLEANUP] Limpieza completada')
    }
  }, [manifestUrl, autoplay, shakaReady])

  const handleQualityChange = (trackId: number) => {
    if (!playerRef.current) return
    
    if (trackId === -1) {
      playerRef.current.configure({ abr: { enabled: true } })
      setSelectedQuality(-1)
      console.log('🔄 Modo automático activado')
    } else {
      playerRef.current.configure({ abr: { enabled: false } })
      const tracks = playerRef.current.getVariantTracks()
      const selectedTrack = tracks.find((track: any) => track.id === trackId)
      if (selectedTrack) {
        playerRef.current.selectVariantTrack(selectedTrack, true)
        setSelectedQuality(trackId)
        console.log('📺 Calidad seleccionada:', selectedTrack)
      }
    }
    setShowQualityMenu(false)
  }

  return (
    <>
      <div className="relative w-full">
        <div 
          ref={containerRef}
          className="relative bg-black overflow-hidden"
          data-shaka-player-container
        >
          <video
            ref={videoRef}
            className="w-full h-auto"
            playsInline
            controls
          />
          
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/80 pointer-events-none" style={{ zIndex: 9999 }}>
              <div className="text-white text-lg">Cargando video DASH...</div>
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
            <div className="absolute bottom-16 right-4" style={{ zIndex: 20 }}>
              {showQualityMenu && (
                <div className="mb-2 bg-black/90 rounded-lg overflow-hidden shadow-xl">
                  <div className="py-2">
                    <button
                      onClick={() => handleQualityChange(-1)}
                      className={`w-full px-4 py-2 text-left text-white hover:bg-white/20 transition-colors ${
                        selectedQuality === -1 ? 'bg-blue-600' : ''
                      }`}
                    >
                      Auto
                    </button>
                    {qualities.map((quality) => (
                      <button
                        key={quality.id}
                        onClick={() => handleQualityChange(quality.id)}
                        className={`w-full px-4 py-2 text-left text-white hover:bg-white/20 transition-colors ${
                          selectedQuality === quality.id ? 'bg-blue-600' : ''
                        }`}
                      >
                        {quality.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button
                onClick={() => setShowQualityMenu(!showQualityMenu)}
                className="bg-black/70 hover:bg-black/90 text-white px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
                title="Seleccionar calidad"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3"/>
                  <path d="M12 1v6m0 6v6"/>
                  <path d="m4.93 4.93 4.24 4.24m5.66 5.66 4.24 4.24"/>
                  <path d="m1 12 6 0m6 0 6 0"/>
                  <path d="m4.93 19.07 4.24-4.24m5.66-5.66 4.24-4.24"/>
                </svg>
                <span className="text-sm font-medium">
                  {selectedQuality === -1 ? 'Auto' : qualities.find(q => q.id === selectedQuality)?.label || 'Calidad'}
                </span>
              </button>
            </div>
          )}
        </div>
        
        {title && !isLoading && !error && isFullscreen && (
          <div className="absolute top-4 left-4 bg-black/70 text-white text-base px-4 py-2 rounded shadow-lg pointer-events-none" style={{ zIndex: 10000 }}>
            {title}
          </div>
        )}
      </div>
    </>
  )
}
