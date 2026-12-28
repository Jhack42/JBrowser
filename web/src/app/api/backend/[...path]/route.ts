import { NextRequest, NextResponse } from 'next/server'
import { resolveNginxBackendUrl } from '@/lib/nginxBackendUrl'

type RouteContext = {
  params: Promise<{ path: string[] }>
}

function getForwardHeaders(request: NextRequest) {
  const headers = new Headers()
  const forwardedHeaders = ['accept', 'authorization', 'content-type', 'cookie', 'user-agent']

  for (const name of forwardedHeaders) {
    const value = request.headers.get(name)
    if (value) {
      headers.set(name, value)
    }
  }

  return headers
}

function getLocalCookie(setCookie: string) {
  return setCookie
    .replace(/;\s*Domain=[^;]*/gi, '')
    .replace(/;\s*Secure/gi, '')
    .replace(/;\s*SameSite=None/gi, '; SameSite=Lax')
}

function copyResponseHeaders(response: Response) {
  const headers = new Headers()
  const contentType = response.headers.get('content-type')

  if (contentType) {
    headers.set('content-type', contentType)
  }

  const setCookies = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : response.headers.get('set-cookie')
      ? [response.headers.get('set-cookie') as string]
      : []

  for (const setCookie of setCookies) {
    headers.append('set-cookie', getLocalCookie(setCookie))
  }

  return headers
}

async function proxyRequest(request: NextRequest, context: RouteContext) {
  try {
    const { path } = await context.params
    const targetUrl = resolveNginxBackendUrl(
      `/api/${path.map((segment) => encodeURIComponent(segment)).join('/')}`,
    )
    targetUrl.search = request.nextUrl.search
    const body = request.method === 'GET' || request.method === 'HEAD'
      ? undefined
      : await request.arrayBuffer()

    const response = await fetch(targetUrl, {
      method: request.method,
      headers: getForwardHeaders(request),
      body,
    })

    return new NextResponse(response.body, {
      status: response.status,
      headers: copyResponseHeaders(response),
    })
  } catch (error) {
    console.error('[BACKEND_PROXY] Exception:', error)
    return NextResponse.json({ message: 'No se pudo conectar con el backend' }, { status: 502 })
  }
}

export const GET = proxyRequest
export const POST = proxyRequest
export const PUT = proxyRequest
export const PATCH = proxyRequest
export const DELETE = proxyRequest
export const HEAD = proxyRequest
