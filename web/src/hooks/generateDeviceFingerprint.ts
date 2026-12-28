/**
 * Función para generar una huella digital del dispositivo
 * Combina información de navegador, IP y ubicación para crear un identificador único
 */

import { BrowserInfo } from './useDeviceDetection'
import { IPInfo } from './useIPDetection'
import { LocationInfo } from './useLocationDetection'

export interface DeviceFingerprint {
  fingerprint: string
  deviceInfo: {
    deviceName: string
    deviceType: string
    osName: string
    osVersion?: string
    browserName: string
    browserVersion: string
    userAgent: string
    timezone: string
    screenResolution: string
    language: string
    country?: string
    city?: string
    latitude?: number
    longitude?: number
  }
}

/**
 * Genera un hash simple a partir de una cadena
 */
const simpleHash = (str: string): string => {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash
  }
  return Math.abs(hash).toString(36)
}

/**
 * Genera una huella digital del dispositivo
 */
export const generateDeviceFingerprint = (
  browserInfo: BrowserInfo,
  ipInfo: IPInfo | null = null,
  locationInfo: LocationInfo | null = null
): DeviceFingerprint => {
  const components: string[] = []

  // Información del navegador
  components.push(browserInfo.name)
  components.push(browserInfo.version.split('.')[0])
  components.push(browserInfo.os)
  components.push(browserInfo.platform)
  components.push(browserInfo.language)
  components.push(browserInfo.screenWidth.toString())
  components.push(browserInfo.screenHeight.toString())
  components.push(browserInfo.screenColorDepth.toString())
  components.push(browserInfo.timezone)

  // Hardware
  if (browserInfo.hardwareConcurrency) {
    components.push(browserInfo.hardwareConcurrency.toString())
  }
  if (browserInfo.deviceMemory) {
    components.push(browserInfo.deviceMemory.toString())
  }

  // Canvas fingerprint
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.textBaseline = 'top'
      ctx.font = '14px Arial'
      ctx.fillText('Device fingerprint', 2, 2)
      const canvasData = canvas.toDataURL()
      components.push(simpleHash(canvasData))
    }
  } catch {
    components.push('canvas-blocked')
  }

  const fingerprintString = components.join('|')
  const fingerprint = `fp_${simpleHash(fingerprintString)}_${Date.now()}`

  // Determinar tipo de dispositivo
  let deviceType = 'Desktop'
  if (browserInfo.isMobile) deviceType = 'Mobile'
  else if (browserInfo.isTablet) deviceType = 'Tablet'

  const deviceName = `${browserInfo.name} on ${browserInfo.os}`

  const deviceInfo = {
    deviceName,
    deviceType,
    osName: browserInfo.os,
    osVersion: browserInfo.osVersion,
    browserName: browserInfo.name,
    browserVersion: browserInfo.version,
    userAgent: browserInfo.userAgent,
    timezone: browserInfo.timezone,
    screenResolution: `${browserInfo.screenWidth}x${browserInfo.screenHeight}`,
    language: browserInfo.language,
    country: locationInfo?.country || ipInfo?.country,
    city: locationInfo?.city || ipInfo?.city,
    latitude: locationInfo?.latitude || ipInfo?.lat,
    longitude: locationInfo?.longitude || ipInfo?.lon,
  }

  return {
    fingerprint,
    deviceInfo
  }
}

/**
 * Obtiene toda la información del dispositivo de forma asíncrona
 */
export const getDeviceFingerprintAsync = async (
  browserInfo: BrowserInfo,
  externalIpInfo?: IPInfo | null,
  externalLocationInfo?: LocationInfo | null
): Promise<DeviceFingerprint> => {
  console.log('[FINGERPRINT] Generando huella digital...')
  
  let ipInfo: IPInfo | null = externalIpInfo || null

  if (!ipInfo) {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 2000)

      const response = await fetch('https://ipv4.icanhazip.com', {
        signal: controller.signal
      })

      clearTimeout(timeoutId)

      if (response.ok) {
        const ip = await response.text()
        ipInfo = { ip: ip.trim() }
      }
    } catch (error) {
      console.warn('[FINGERPRINT] No se pudo obtener IP:', error)
    }
  }

  const result = generateDeviceFingerprint(browserInfo, ipInfo, externalLocationInfo || null)
  console.log('[FINGERPRINT] Fingerprint generado:', result.fingerprint)

  return result
}
