/**
 * Hook para detectar ubicación mediante GPS
 */

import { useState, useEffect } from 'react'

export interface LocationInfo {
  latitude: number
  longitude: number
  accuracy?: number
  altitude?: number | null
  altitudeAccuracy?: number | null
  heading?: number | null
  speed?: number | null
  city?: string
  region?: string
  country?: string
  countryCode?: string
  timezone?: string
  method: 'gps' | 'ip'
  timestamp?: number
}

export interface LocationDetectionResult {
  location: LocationInfo | null
  loading: boolean
  error: string | null
  detectionMethod: string
  refetch: () => void
}

export const useLocationDetection = (autoDetect: boolean = true): LocationDetectionResult => {
  const [location, setLocation] = useState<LocationInfo | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [detectionMethod, setDetectionMethod] = useState<string>('')

  const detectLocation = async () => {
    setLoading(true)
    setError(null)
    setDetectionMethod('Intentando GPS...')

    if ('geolocation' in navigator) {
      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
          })
        })

        setDetectionMethod('Ubicación detectada por GPS')

        try {
          const response = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${position.coords.latitude}&longitude=${position.coords.longitude}&localityLanguage=es`
          )
          const data = await response.json() as {
            city?: string
            locality?: string
            principalSubdivision?: string
            countryName?: string
            countryCode?: string
          }

          setLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            altitude: position.coords.altitude,
            altitudeAccuracy: position.coords.altitudeAccuracy,
            heading: position.coords.heading,
            speed: position.coords.speed,
            city: data.city || data.locality,
            region: data.principalSubdivision,
            country: data.countryName,
            countryCode: data.countryCode,
            method: 'gps',
            timestamp: position.timestamp
          })
        } catch {
          setLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            altitude: position.coords.altitude,
            altitudeAccuracy: position.coords.altitudeAccuracy,
            heading: position.coords.heading,
            speed: position.coords.speed,
            method: 'gps',
            timestamp: position.timestamp
          })
        }

        setLoading(false)
        return
      } catch (gpsError: unknown) {
        console.log('GPS no disponible:', gpsError)
        setDetectionMethod('GPS no disponible')
      }
    } else {
      setDetectionMethod('GPS no soportado')
    }

    setError('No se pudo obtener la ubicación. Por favor, habilita el GPS en tu dispositivo.')
    setDetectionMethod('Error en detección')
    setLoading(false)
  }

  useEffect(() => {
    if (autoDetect) {
      detectLocation()
    }
  }, [autoDetect])

  return {
    location,
    loading,
    error,
    detectionMethod,
    refetch: detectLocation
  }
}
