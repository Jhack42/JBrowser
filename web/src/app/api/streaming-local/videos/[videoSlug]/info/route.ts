import { NextRequest, NextResponse } from 'next/server'
import { resolveNginxBackendUrl } from '@/lib/nginxBackendUrl'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, context: { params: Promise<{ videoSlug: string }> }) {
  try {
    const { videoSlug } = await context.params
    const upstream = resolveNginxBackendUrl(
      `/api/streaming-local/videos/${encodeURIComponent(videoSlug)}/info`,
    )
    const response = await fetch(upstream, { cache: 'no-store' })
    const text = await response.text()

    return new NextResponse(text, {
      status: response.status,
      statusText: response.statusText,
      headers: {
        'content-type': response.headers.get('content-type') || 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    })
  } catch (error) {
    return NextResponse.json(
      { success: false, message: 'No se pudo obtener la informacion del video', error: String(error) },
      { status: 502 },
    )
  }
}
