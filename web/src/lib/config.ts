const DEFAULT_API_URL = '/bak/api';

function resolveUploadApiUrl(apiUrl: string): string {
  const configuredUploadUrl = process.env.NEXT_PUBLIC_UPLOAD_API_URL || apiUrl;

  if (typeof window === 'undefined') {
    return configuredUploadUrl;
  }

  const pageProtocol = window.location.protocol;

  // En páginas HTTPS, no se puede usar un endpoint HTTP para XHR/fetch.
  if (pageProtocol === 'https:' && configuredUploadUrl.startsWith('http://')) {
    return apiUrl;
  }

  return configuredUploadUrl;
}

const apiUrl = process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL;
const microservicePythonUrl = process.env.NEXT_PUBLIC_MICROSERVICIO_PYTHON || '/micro-py';
const minioEndpoint = process.env.NEXT_PUBLIC_MINIO_ENDPOINT || 'https://minio-api.jakdev.com';

export const config = {
  apiUrl,
  apiBaseUrl: apiUrl.replace(/\/api\/?$/, ''),
  microservicePythonUrl,
  minioEndpoint,
  uploadApiUrl: resolveUploadApiUrl(apiUrl),
  apiTimeout: parseInt(process.env.NEXT_PUBLIC_API_TIMEOUT || '30000', 10),
  appSlug: process.env.NEXT_PUBLIC_APP_SLUG || 'youtube',
  isDevelopment: process.env.NODE_ENV === 'development',
  isProduction: process.env.NODE_ENV === 'production',
} as const;

export function getLocalVideoStreamUrl(videoSlug: string, backendUrl = config.apiBaseUrl): string {
  const normalizeBaseUrl = (url: string) => url.replace(/\/api\/?$/, '').replace(/\/+$/, '');
  const streamPath = `streaming-local/videos/${encodeURIComponent(videoSlug)}`;

  if (normalizeBaseUrl(backendUrl) === normalizeBaseUrl(config.apiBaseUrl)) {
    return `${getApiUrl()}/${streamPath}`;
  }

  return `${normalizeBaseUrl(backendUrl)}/api/${streamPath}`;
}

const LEGACY_MINIO_ORIGIN = 'https://minio-api.jakdev.com';

export function normalizeMinioUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;

  const configuredEndpoint = config.minioEndpoint.trim();

  try {
    const imageUrl = new URL(url);
    if (imageUrl.origin !== LEGACY_MINIO_ORIGIN) return url;

    const endpoint = new URL(configuredEndpoint);
    const endpointPath = endpoint.pathname.replace(/\/+$/, '');
    endpoint.pathname = `${endpointPath}${imageUrl.pathname}`;
    endpoint.search = imageUrl.search;
    endpoint.hash = imageUrl.hash;
    return endpoint.toString();
  } catch {
    return url;
  }
}

const localHostPattern = /^(localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})$/;

export function getApiUrl() {
  if (typeof window !== 'undefined') {
    if (window.location.protocol === 'http:' && localHostPattern.test(window.location.hostname)) {
      return '/api/backend';
    }

    return '/bak/api';
  }

  return config.apiUrl;
}

export function getNginxWebSocketUrl() {
  if (typeof window === 'undefined') return undefined;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}
