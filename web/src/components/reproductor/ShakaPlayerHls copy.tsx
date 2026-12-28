'use client'

import { useEffect, useRef, useState } from 'react'
import Script from 'next/script'

interface ShakaPlayerHlsProps {
  manifestUrl: string
  title?: string
  autoplay?: boolean
}

export function ShakaPlayerHls({ manifestUrl, title, autoplay = false }: ShakaPlayerHlsProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<any>(null)
  const uiRef = useRef<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [playerInfo, setPlayerInfo] = useState<string>('')
  const [shakaReady, setShakaReady] = useState(false)
  const [shakaUiReady, setShakaUiReady] = useState(false)

  useEffect(() => {
    if (!shakaReady || !shakaUiReady) return

    let mounted = true

    const initPlayer = async () => {
      console.log('🟢 [INICIO] initPlayer llamado para HLS')
      console.log('🟢 [CHECK] videoRef.current:', !!videoRef.current)
      console.log('🟢 [CHECK] containerRef.current:', !!containerRef.current)
      console.log('🟢 [CHECK] mounted:', mounted)
      console.log('🟢 [CHECK] window.shaka:', !!(window as any).shaka)
      
      if (!videoRef.current || !containerRef.current || !mounted) {
        console.log('❌ [ABORT] Condiciones iniciales no cumplidas')
        return
      }
      if (!(window as any).shaka) {
        console.log('❌ [ABORT] Shaka no disponible en window')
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
        const player = new shaka.Player()
        await player.attach(videoRef.current)
        playerRef.current = player
        console.log('✅ [PASO 5] Player creado y attached al video element')

        console.log('🎨 [PASO 6] Creando UI de Shaka Player...')
        const ui = new shaka.ui.Overlay(player, containerRef.current, videoRef.current)
        uiRef.current = ui
        console.log('✅ [PASO 6] UI de Shaka Player creada')

        console.log('⚙️ [PASO 7] Configurando UI...')
        const uiConfig = {
          controlPanelElements: [
            'play_pause',
            'time_and_duration',
            'spacer',
            'mute',
            'volume',
            'quality',
            'playback_rate',
            'fullscreen',
          ]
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

        console.log('🎧 [PASO 9] Registrando event listeners...')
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
        await player.load(manifestUrl)
        console.log('✅ [PASO 10.2] player.load() completado exitosamente')
        console.log('✅ [PASO 10.3] Manifest HLS cargado exitosamente')

        if (mounted) {
          setIsLoading(false)
          const tracks = player.getVariantTracks()
          setPlayerInfo(`Shaka Player HLS - ${tracks.length} calidades`)
          console.log('📊 Calidades disponibles:', tracks)
        }

        if (autoplay && videoRef.current) {
          try {
            await videoRef.current.play()
            console.log('▶️ Reproducción iniciada')
          } catch (err) {
            console.warn('⚠️ Autoplay bloqueado:', err)
          }
        }

      } catch (err: any) {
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
      if (uiRef.current) {
        console.log('🧹 Destruyendo UI...')
        uiRef.current.destroy()
        uiRef.current = null
      }
      if (playerRef.current) {
        console.log('🧹 Destruyendo player...')
        playerRef.current.destroy()
        playerRef.current = null
      }
    }
  }, [manifestUrl, autoplay, shakaReady, shakaUiReady])

  return (
    <>
      <Script
        src="https://cdn.jsdelivr.net/npm/shaka-player@4.16.16/dist/shaka-player.compiled.js"
        onLoad={() => {
          console.log('✅ Script de Shaka Player cargado')
          setShakaReady(true)
        }}
        onError={(e) => {
          console.error('❌ Error cargando Shaka Player:', e)
          setError('Error cargando el reproductor')
        }}
      />
      <Script
        src="https://cdn.jsdelivr.net/npm/shaka-player@4.16.16/dist/shaka-player.ui.js"
        onLoad={() => {
          console.log('✅ Script de Shaka Player UI cargado')
          setShakaUiReady(true)
        }}
        onError={(e) => {
          console.error('❌ Error cargando Shaka Player UI:', e)
          setError('Error cargando la interfaz del reproductor')
        }}
      />

      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/npm/shaka-player@4.16.16/dist/controls.css"
      />

      <div className="relative w-full">
        {title && (
          <h2 className="text-2xl font-bold mb-4">{title}</h2>
        )}
        
        <div 
          ref={containerRef}
          className="relative aspect-video bg-black rounded-lg overflow-hidden"
          data-shaka-player-container
        >
          <video
            ref={videoRef}
            className="w-full h-full"
            playsInline
            controls={false}
          />
          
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

          {playerInfo && !isLoading && !error && (
            <div className="absolute top-2 left-2 bg-green-600 text-white text-xs px-3 py-1 rounded-full shadow-lg pointer-events-none" style={{ zIndex: 10 }}>
              ✓ {playerInfo}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
