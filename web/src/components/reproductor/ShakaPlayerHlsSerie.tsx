'use client'

import { useEffect, useRef, useState } from 'react'
import { usePersistentSeriePlayer } from '@/components/reproductor/serie/PersistentSeriePlayerProvider'

let persistentShakaPlayer: any = null
let persistentShakaManifest = ''

interface ShakaPlayerHlsProps {
  manifestUrl: string
  title?: string
  autoplay?: boolean
  initialTimeSeconds?: number
  onPlaybackReady?: () => void
  persistentId?: string | number
  persistentHref?: string
}

export function ShakaPlayerHls({ manifestUrl, title, autoplay = false, initialTimeSeconds = 0, onPlaybackReady, persistentId, persistentHref }: ShakaPlayerHlsProps) {
  const { videoRef, register, activateSound } = usePersistentSeriePlayer()
  const containerRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<any>(null)
  const uiRef = useRef<any>(null)
  const initializingRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [playerInfo, setPlayerInfo] = useState<string>('')
  const [shakaReady, setShakaReady] = useState(false)
  const [shakaUiReady, setShakaUiReady] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [needsAudioActivation, setNeedsAudioActivation] = useState(false)
  const onPlaybackReadyRef = useRef(onPlaybackReady)
  onPlaybackReadyRef.current = onPlaybackReady

  const isFullPageReload = typeof window !== 'undefined'
    && performance.getEntriesByType('navigation')[0]
    && (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).type === 'reload'

  useEffect(() => {
    if (!persistentId || !persistentHref) return
    register({
      id: persistentId,
      href: persistentHref,
      src: manifestUrl,
      title: title || 'Video HLS',
      subtitle: 'Streaming HLS',
      externalSource: true,
    })
  }, [manifestUrl, persistentHref, persistentId, register, title])

  // Verificar si Shaka Player y UI ya están cargados globalmente
  useEffect(() => {
    const checkShaka = () => {
      const shaka = (window as any).shaka
      if (shaka) {
        console.log('✅ Shaka Player ya disponible globalmente')
        setShakaReady(true)
      } else {
        console.log('⏳ Esperando Shaka Player...')
        setTimeout(checkShaka, 100)
      }
    }
    checkShaka()
  }, [])

  useEffect(() => {
    const checkShakaUi = () => {
      if ((window as any).shaka && (window as any).shaka.ui) {
        console.log('✅ Shaka UI ya disponible globalmente')
        setShakaUiReady(true)
      } else {
        console.log('⏳ Esperando Shaka UI...')
        setTimeout(checkShakaUi, 100)
      }
    }
    checkShakaUi()
  }, [])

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
    if (!shakaReady || !shakaUiReady) return

    let mounted = true

    const initPlayer = async () => {
      console.log('🟢 [INICIO] initPlayer llamado para HLS')
      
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
      console.log('🟢 [CHECK] videoRef.current:', !!videoRef.current)
      console.log('🟢 [CHECK] containerRef.current:', !!containerRef.current)
      console.log('🟢 [CHECK] mounted:', mounted)
      console.log('🟢 [CHECK] window.shaka:', !!(window as any).shaka)
      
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
        console.log('🎬 [PASO 1] Iniciando Shaka Player para HLS...')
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
        const player = persistentShakaPlayer || new shaka.Player()
        if (!persistentShakaPlayer) await player.attach(videoRef.current)
        playerRef.current = player
        persistentShakaPlayer = player
        console.log('✅ [PASO 5] Player creado y attached al video element')

        console.log('🎨 [PASO 6] Creando UI de Shaka Player...')
        
        // Limpiar UI anterior si existe
        if (uiRef.current) {
          console.log('🧹 [PASO 6.1] Limpiando UI anterior...')
          try {
            uiRef.current.destroy()
          } catch (e) {
            console.warn('⚠️ Error limpiando UI anterior:', e)
          }
          uiRef.current = null
        }
        
        // Limpiar cualquier control de Shaka existente en el DOM
        const existingControls = containerRef.current.querySelectorAll('.shaka-controls-container')
        existingControls.forEach(control => {
          console.log('🧹 [PASO 6.2] Removiendo control existente del DOM')
          control.remove()
        })
        
        const ui = new shaka.ui.Overlay(player, containerRef.current, videoRef.current)
        uiRef.current = ui
        console.log('✅ [PASO 6.3] UI de Shaka Player creada')

        console.log('⚙️ [PASO 7] Configurando UI...')
        const uiConfig = {
          controlPanelElements: [
            'play_pause',
            'time_and_duration',
            'spacer',
            'mute',
            'volume',
            'captions',
            'language',
            'quality',
            'playback_rate',
            'fullscreen',
          ],
          addSeekBar: true,
          addBigPlayButton: true,
          enableTooltips: true
        }
        console.log('⚙️ [PASO 7.1] UI Config:', JSON.stringify(uiConfig, null, 2))
        ui.configure(uiConfig)
        console.log('✅ [PASO 7.2] UI configurada para HLS')

        console.log('⚙️ [PASO 8] Configurando player...')
        const config = {
          streaming: {
            bufferingGoal: 30,
            rebufferingGoal: 2,
            bufferBehind: 30,
            useNativeHlsOnSafari: true,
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
            defaultBandwidthEstimate: 3000000
          },
          manifest: {
            retryParameters: {
              timeout: 30000,
              maxAttempts: 3,
              baseDelay: 1000,
              backoffFactor: 2,
              fuzzFactor: 0.5
            },
            hls: {
              ignoreManifestProgramDateTime: false,
              mediaPlaylistFullMimeType: 'application/vnd.apple.mpegurl'
            }
          }
        }
        console.log('⚙️ [PASO 8.1] Config object:', JSON.stringify(config, null, 2))
        player.configure(config)
        console.log('✅ [PASO 8.2] Player configurado para HLS')

        // Filtro de red: interceptar master manifest para extraer y eliminar subtítulos VTT
        // El master.m3u8 referencia archivos .vtt directamente (ej: subs/eng_1.vtt)
        // pero Shaka espera playlists .m3u8 y falla con Error 4015 al parsear.
        // Solución: extraer info de subtítulos, limpiar el manifest, y agregarlos manualmente después.
        console.log('🔧 [PASO 8.3] Registrando filtro de red para subtítulos VTT en HLS...')
        const extractedSubtitles: Array<{name: string, language: string, uri: string, isDefault: boolean}> = []
        const networkingEngine = player.getNetworkingEngine()
        if (networkingEngine) {
          networkingEngine.registerResponseFilter((type: number, response: any) => {
            if (type === shaka.net.NetworkingEngine.RequestType.MANIFEST) {
              const decoder = new TextDecoder()
              const text = decoder.decode(response.data)

              // Procesar TODOS los manifests HLS (master y media playlists)
              if (text.includes('#EXTM3U') || text.includes('cat >')) {
                const lines = text.split('\n')
                
                // Si es el master manifest con subtítulos VTT, extraerlos primero
                if (text.includes('TYPE=SUBTITLES') && text.includes('.vtt')) {
                  console.log('🔄 [FILTER] Master manifest detectado con subtítulos VTT, procesando...')
                  
                  for (const line of lines) {
                    if (line.includes('#EXT-X-MEDIA:TYPE=SUBTITLES') && line.includes('.vtt')) {
                      const nameMatch = line.match(/NAME="([^"]*)"/)
                      const langMatch = line.match(/LANGUAGE="([^"]*)"/)
                      const uriMatch = line.match(/URI="([^"]*)"/)
                      const isDefault = line.includes('DEFAULT=YES')

                      if (nameMatch && langMatch && uriMatch) {
                        extractedSubtitles.push({
                          name: nameMatch[1],
                          language: langMatch[1],
                          uri: uriMatch[1],
                          isDefault
                        })
                      }
                    }
                  }
                  console.log('📝 [FILTER] Subtítulos extraídos:', extractedSubtitles)
                }

                // Limpiar TODOS los manifests: eliminar artefactos shell, subtítulos VTT, etc.
                const cleanedLines = lines
                  .filter(line => {
                    // Eliminar líneas de subtítulos VTT
                    if (line.includes('#EXT-X-MEDIA:TYPE=SUBTITLES') && line.includes('.vtt')) return false
                    // Eliminar líneas del comando shell (cat, EOF)
                    if (line.includes('cat >') || line.includes('<< \'EOF\'') || line.trim() === 'EOF') return false
                    // Eliminar líneas vacías al inicio
                    return true
                  })
                  .map(line => {
                    if (line.includes('#EXT-X-STREAM-INF') && line.includes('SUBTITLES=')) {
                      return line.replace(/,SUBTITLES="[^"]*"/, '')
                    }
                    return line.trim()
                  })
                  .filter(line => line.length > 0) // Eliminar líneas vacías

                const cleanedManifest = cleanedLines.join('\n')
                
                if (text.includes('TYPE=SUBTITLES')) {
                  console.log('✅ [FILTER] Master manifest limpiado')
                  console.log('📄 [FILTER] Primeras líneas:', cleanedManifest.split('\n').slice(0, 30).join('\n'))
                }

                const encoder = new TextEncoder()
                response.data = encoder.encode(cleanedManifest).buffer
              }
            }
          })
          console.log('✅ [PASO 8.3] Filtro de red registrado')
        }

        console.log('🎧 [PASO 9] Registrando event listeners...')
        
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
            
            if (category === 1 || code === 1001 || code === 1002) {
              errorMessage = 'Error de red: No se puede conectar al servidor. Verifica que el servidor esté corriendo.'
            }
            else if (category === 7) {
              if (code === 7000) {
                errorMessage = 'Error HTTP: Respuesta incorrecta del servidor'
              } else if (code === 7001) {
                errorMessage = 'Error HTTP: Respuesta malformada del servidor'
              } else if (code === 7002) {
                errorMessage = 'Error HTTP: No se puede cargar el manifest. Verifica:\n• El servidor está corriendo\n• La URL es correcta\n• CORS está configurado'
              }
            }
            else if (category === 4) {
              errorMessage = 'Error de manifest: El archivo HLS no es válido o está corrupto'
            }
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
        console.log('✅ [PASO 9] Event listeners registrados')

        console.log('📡 [PASO 10] Cargando manifest HLS:', manifestUrl)
        console.log('📡 [PASO 10.1] Llamando player.load()...')
        if (persistentShakaManifest !== manifestUrl) {
          await player.load(manifestUrl)
          persistentShakaManifest = manifestUrl
        }
        if (initialTimeSeconds > 0 && videoRef.current) {
          const videoElement = videoRef.current
          const seekToInitialPosition = () => {
            if (Number.isFinite(videoElement.duration) && initialTimeSeconds < videoElement.duration) {
              videoElement.currentTime = initialTimeSeconds
            }
          }
          if (videoElement.readyState >= HTMLMediaElement.HAVE_METADATA) seekToInitialPosition()
          else videoElement.addEventListener('loadedmetadata', seekToInitialPosition, { once: true })
        }
        onPlaybackReadyRef.current?.()
        console.log('✅ [PASO 10.2] player.load() completado exitosamente')
        console.log('✅ [PASO 10.3] Manifest HLS cargado exitosamente')

        if (mounted) {
          setIsLoading(false)
          const tracks = player.getVariantTracks()
          setPlayerInfo(`Shaka Player HLS - ${tracks.length} calidades`)
          console.log('📊 Calidades disponibles:', tracks)
          
          // Configurar audio japonés por defecto
          const audioTracks = player.getAudioLanguagesAndRoles()
          console.log('🎵 Audio tracks disponibles:', audioTracks)
          
          // Buscar y seleccionar audio japonés
          const japaneseAudio = audioTracks.find((track: any) => 
            track.language === 'jpn' || track.language === 'ja'
          )
          if (japaneseAudio) {
            player.selectAudioLanguage(japaneseAudio.language, japaneseAudio.role)
            console.log('✅ Audio japonés seleccionado:', japaneseAudio)
          }
          
          // Agregar subtítulos VTT extraídos del manifest manualmente
          if (extractedSubtitles.length > 0) {
            console.log('📝 Agregando subtítulos VTT manualmente...')
            const basePath = manifestUrl.substring(0, manifestUrl.lastIndexOf('/') + 1)
            for (const sub of extractedSubtitles) {
              try {
                const fullUri = basePath + sub.uri
                await player.addTextTrackAsync(fullUri, sub.language, 'subtitle', 'text/vtt')
                console.log(`✅ Subtítulo agregado: ${sub.name} (${sub.language}) - ${fullUri}`)
              } catch (subErr) {
                console.warn(`⚠️ Error agregando subtítulo ${sub.name}:`, subErr)
              }
            }
          }

          // Configurar subtítulos español por defecto
          const textTracks = player.getTextLanguagesAndRoles()
          console.log('📝 Subtitle tracks disponibles:', textTracks)
          
          const spanishSubs = textTracks.find((track: any) => 
            track.language === 'spa' || track.language === 'es'
          )
          if (spanishSubs) {
            player.selectTextLanguage(spanishSubs.language, spanishSubs.role)
            player.setTextTrackVisibility(true)
            console.log('✅ Subtítulos español seleccionados y activados:', spanishSubs)
          }
        }

        if (videoRef.current) {
          try {
            videoRef.current.muted = isFullPageReload
            if (isFullPageReload) setNeedsAudioActivation(true)
            await videoRef.current.play()
            if (!isFullPageReload) setNeedsAudioActivation(false)
            console.log('▶️ Reproducción iniciada')
          } catch (err) {
            setNeedsAudioActivation(true)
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
      
      if (uiRef.current) {
        console.log('🧹 [CLEANUP] Destruyendo UI...')
        try {
          uiRef.current.destroy()
        } catch (e) {
          console.warn('⚠️ Error destruyendo UI:', e)
        }
        uiRef.current = null
      }
      
      if (playerRef.current && !persistentId) {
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
  }, [autoplay, isFullPageReload, manifestUrl, shakaReady, shakaUiReady])

  return (
    <>
      <div className="relative w-full">
        <div 
          ref={containerRef}
          className="relative h-full w-full bg-black overflow-hidden"
          data-shaka-player-container
        >
          <div id="persistent-player-slot" className="h-full w-full bg-black" />
          {needsAudioActivation && <button type="button" onClick={() => { void activateSound().then(() => { if (!videoRef.current?.paused) setNeedsAudioActivation(false) }) }} className="absolute inset-0 z-50 flex items-center justify-center bg-black/35 text-center text-sm font-semibold text-white" aria-label="Activar audio y reproducir"><span className="rounded-full bg-black/70 px-4 py-2 shadow-lg">Presionar para activar audio</span></button>}
          
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/80 pointer-events-none" style={{ zIndex: 9999 }}>
              <div className="text-white text-lg">Cargando video HLS...</div>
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

          {title && !isLoading && !error && isFullscreen && (
            <div className="absolute top-4 left-4 bg-black/70 text-white text-base px-4 py-2 rounded shadow-lg pointer-events-none" style={{ zIndex: 10000 }}>
              {title}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
