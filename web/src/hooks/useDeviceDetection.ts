/**
 * Hook para detectar información del navegador y dispositivo
 */

export interface BrowserInfo {
  name: string
  version: string
  os: string
  osVersion?: string
  engine: string
  isMobile: boolean
  isTablet: boolean
  isDesktop: boolean
  platform: string
  language: string
  cookieEnabled: boolean
  doNotTrack: string | null
  hardwareConcurrency?: number
  deviceMemory?: number
  screenWidth: number
  screenHeight: number
  screenColorDepth: number
  timezone: string
  timezoneOffset: number
  userAgent: string
}

export const useDeviceDetection = (): BrowserInfo => {
  if (typeof window === 'undefined') {
    return {
      name: 'Unknown',
      version: 'N/A',
      os: 'Unknown',
      engine: 'Unknown',
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      platform: 'Unknown',
      language: 'en-US',
      cookieEnabled: false,
      doNotTrack: null,
      screenWidth: 0,
      screenHeight: 0,
      screenColorDepth: 0,
      timezone: 'UTC',
      timezoneOffset: 0,
      userAgent: ''
    }
  }

  const userAgent = navigator.userAgent
  let name = 'Unknown'
  let version = 'N/A'
  let os = 'Unknown'
  let osVersion = undefined
  let engine = 'Unknown'

  // Detectar Sistema Operativo y Versión
  if (userAgent.indexOf('Win') !== -1) {
    os = 'Windows'
    const winMatch = userAgent.match(/Windows NT (\d+\.\d+)/)
    if (winMatch) osVersion = winMatch[1]
  } else if (userAgent.indexOf('Mac') !== -1) {
    os = 'macOS'
    const macMatch = userAgent.match(/Mac OS X (\d+[._]\d+)/)
    if (macMatch) osVersion = macMatch[1].replace('_', '.')
  } else if (userAgent.indexOf('Linux') !== -1) {
    os = 'Linux'
  } else if (userAgent.indexOf('Android') !== -1) {
    os = 'Android'
    const androidMatch = userAgent.match(/Android (\d+\.\d+)/)
    if (androidMatch) osVersion = androidMatch[1]
  } else if (userAgent.indexOf('iOS') !== -1 || userAgent.indexOf('iPhone') !== -1 || userAgent.indexOf('iPad') !== -1) {
    os = 'iOS'
    const iosMatch = userAgent.match(/OS (\d+[._]\d+)/)
    if (iosMatch) osVersion = iosMatch[1].replace('_', '.')
  }

  // Detectar Motor de Renderizado
  if (userAgent.indexOf('Gecko') !== -1) engine = 'Gecko'
  if (userAgent.indexOf('WebKit') !== -1) engine = 'WebKit'
  if (userAgent.indexOf('Blink') !== -1) engine = 'Blink'
  if (userAgent.indexOf('Trident') !== -1) engine = 'Trident'

  // Detectar Navegador y Versión
  if (userAgent.indexOf('Edg') !== -1) {
    name = 'Microsoft Edge'
    const match = userAgent.match(/Edg\/(\d+\.\d+)/)
    version = match ? match[1] : 'N/A'
    engine = 'Blink'
  } else if (userAgent.indexOf('Chrome') !== -1 && userAgent.indexOf('Edg') === -1) {
    name = 'Chrome'
    const match = userAgent.match(/Chrome\/(\d+\.\d+)/)
    version = match ? match[1] : 'N/A'
    engine = 'Blink'
  } else if (userAgent.indexOf('Safari') !== -1 && userAgent.indexOf('Chrome') === -1) {
    name = 'Safari'
    const match = userAgent.match(/Version\/(\d+\.\d+)/)
    version = match ? match[1] : 'N/A'
    engine = 'WebKit'
  } else if (userAgent.indexOf('Firefox') !== -1) {
    name = 'Firefox'
    const match = userAgent.match(/Firefox\/(\d+\.\d+)/)
    version = match ? match[1] : 'N/A'
    engine = 'Gecko'
  } else if (userAgent.indexOf('Opera') !== -1 || userAgent.indexOf('OPR') !== -1) {
    name = 'Opera'
    const match = userAgent.match(/(?:Opera|OPR)\/(\d+\.\d+)/)
    version = match ? match[1] : 'N/A'
    engine = 'Blink'
  }

  // Detectar tipo de dispositivo
  const isMobile = /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent)
  const isTablet = /iPad|Android(?!.*Mobile)/i.test(userAgent)
  const isDesktop = !isMobile && !isTablet

  // Información adicional del navegador
  const platform = navigator.platform
  const language = navigator.language
  const cookieEnabled = navigator.cookieEnabled
  const doNotTrack = (navigator as any).doNotTrack || null
  const hardwareConcurrency = navigator.hardwareConcurrency
  const deviceMemory = (navigator as any).deviceMemory
  const screenWidth = window.screen.width
  const screenHeight = window.screen.height
  const screenColorDepth = window.screen.colorDepth
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const timezoneOffset = new Date().getTimezoneOffset()

  return {
    name,
    version,
    os,
    osVersion,
    engine,
    isMobile,
    isTablet,
    isDesktop,
    platform,
    language,
    cookieEnabled,
    doNotTrack,
    hardwareConcurrency,
    deviceMemory,
    screenWidth,
    screenHeight,
    screenColorDepth,
    timezone,
    timezoneOffset,
    userAgent
  }
}
