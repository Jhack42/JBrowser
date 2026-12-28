/**
 * Hook para detectar información de IP
 */

import { useState, useEffect } from 'react'
import { getApiUrl } from '@/lib/config'

export interface IPInfo {
  ip: string
  version?: 4 | 6
  isPublic?: boolean
  city?: string
  region?: string
  country?: string
  countryCode?: string
  timezone?: string
  isp?: string
  org?: string
  as?: string
  lat?: number
  lon?: number
  postal?: string
}

export interface IPDetectionResult {
  ipInfo: IPInfo | null
  loading: boolean
  error: string | null
  refetch: () => void
}

export const useIPDetection = (): IPDetectionResult => {
  const [ipInfo, setIpInfo] = useState<IPInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const detectIP = async () => {
    setLoading(true)
    setError(null)

    try {
      const response = await fetch(`${getApiUrl()}/ip/info`, {
        signal: AbortSignal.timeout(5000)
      })

      if (!response.ok) {
        throw new Error(`Error al obtener IP (${response.status})`)
      }

      const data = await response.json() as {
        ip: string
        version: 4 | 6
        is_public: boolean
        location: {
          city: string | null
          region: string | null
          country: string | null
          country_code: string | null
          latitude: number | null
          longitude: number | null
          timezone: string | null
        }
        network: {
          asn: number | null
          organization: string | null
          isp: string | null
        }
      }

      setIpInfo({
        ip: data.ip,
        version: data.version,
        isPublic: data.is_public,
        city: data.location.city ?? undefined,
        region: data.location.region ?? undefined,
        country: data.location.country ?? undefined,
        countryCode: data.location.country_code ?? undefined,
        lat: data.location.latitude ?? undefined,
        lon: data.location.longitude ?? undefined,
        timezone: data.location.timezone ?? undefined,
        isp: data.network.isp ?? undefined,
        org: data.network.organization ?? undefined,
        as: data.network.asn === null ? undefined : `AS${data.network.asn}`
      })
    } catch (detectionError) {
      setIpInfo(null)
      setError(detectionError instanceof Error ? detectionError.message : String(detectionError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    detectIP()
  }, [])

  return {
    ipInfo,
    loading,
    error,
    refetch: detectIP
  }
}
