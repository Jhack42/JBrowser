import { NextRequest, NextResponse } from 'next/server'
import { resolveNginxBackendUrl } from '@/lib/nginxBackendUrl'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function pickHeaders(source: Headers) {
  const headers = new Headers()
  const allowed = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'cache-control',
    'etag',
    'last-modified',
    'expires',
  ]

  allowed.forEach((name) => {
    const value = source.get(name)
    if (value) headers.set(name, value)
  })

  return headers
}

function getForwardHeaders(request: NextRequest) {
  const headers = new Headers()
  const range = request.headers.get('range')
  const ifRange = request.headers.get('if-range')
  const ifNoneMatch = request.headers.get('if-none-match')
  const accept = request.headers.get('accept')

  if (range) headers.set('range', range)
  if (ifRange) headers.set('if-range', ifRange)
  if (ifNoneMatch) headers.set('if-none-match', ifNoneMatch)
  if (accept) headers.set('accept', accept)

  return headers
}

async function forward(request: NextRequest, method: 'GET' | 'HEAD', videoSlug: string) {
  try {
    const upstream = resolveNginxBackendUrl(
      `/api/streaming-local/videos/${encodeURIComponent(videoSlug)}`,
    )
    const response = await fetch(upstream, {
      method,
      headers: getForwardHeaders(request),
      cache: 'no-store',
    })

    return new NextResponse(method === 'HEAD' ? null : response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: pickHeaders(response.headers),
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, message: 'No se pudo conectar con el backend de streaming', error: String(error) },
      { status: 502 },
    )
  }
}

export async function GET(request: NextRequest, context: { params: Promise<{ videoSlug: string }> }) {
  const { videoSlug } = await context.params
  return forward(request, 'GET', videoSlug)
}

export async function HEAD(request: NextRequest, context: { params: Promise<{ videoSlug: string }> }) {
  const { videoSlug } = await context.params
  return forward(request, 'HEAD', videoSlug)
}
