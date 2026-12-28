import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// ======================================================
// CONFIGURACIÓN DE ORÍGENES
// ======================================================

const nginxOrigin = new URL(
  process.env.NGINX_API_URL || "http://127.0.0.1:8081"
).origin;
const apiUrl = new URL(
  process.env.NEXT_PUBLIC_API_URL || "/bak/api",
  nginxOrigin
);
const pythonUrl = new URL(
  process.env.NEXT_PUBLIC_MICROSERVICIO_PYTHON || "/micro-py",
  nginxOrigin
);

const minioUrl = new URL(
  process.env.NEXT_PUBLIC_MINIO_ENDPOINT ||
    "https://minio-api.jakdev.com"
);

const streamingUrl = new URL(
  process.env.NEXT_PUBLIC_STREAMING_URL ||
    "https://videonginx.jakdev.com"
);

const minioOrigin = minioUrl.origin;
const streamingOrigin = streamingUrl.origin;

// ======================================================
// REMOTE PATTERNS
// ======================================================

function remotePattern(url: URL) {
  return {
    protocol: url.protocol.slice(0, -1) as "http" | "https",
    hostname: url.hostname,
    ...(url.port ? { port: url.port } : {}),
  };
}

// ======================================================
// CONTENT SECURITY POLICY
// ======================================================

const contentSecurityPolicy = `
  default-src 'self' blob: data:;

  script-src
    'self'
    'unsafe-inline'
    'unsafe-eval'
    blob:
    https://cdn.jsdelivr.net
    https://static.cloudflareinsights.com
    https://www.youtube.com
    https://www.google.com;

  style-src
    'self'
    'unsafe-inline'
    blob:
    https://cdn.jsdelivr.net
    https://fonts.googleapis.com;

  font-src
    'self'
    data:
    blob:
    https://fonts.gstatic.com;

  img-src
    'self'
    data:
    blob:
    https:
    ${minioOrigin}
    https://i.ytimg.com
    https://yt3.googleusercontent.com;

  media-src
    'self'
    data:
    blob:
    ${apiUrl.origin}
    ${streamingOrigin}
    ${minioOrigin}
    https://*.googlevideo.com;

  connect-src
    'self'
    data:
    blob:
    ws:
    wss:
    ${apiUrl.origin}
    ${streamingOrigin}
    ${minioOrigin}
    https://cdn.jsdelivr.net
    https://www.youtube.com
    https://youtube.com
    https://www.google.com
    https://accounts.google.com
    https://*.googlevideo.com
    https://*.ytimg.com;

  frame-src
    'self'
    https://www.youtube.com
    https://youtube.com
    https://www.youtube-nocookie.com
    https://www.google.com
    https://accounts.google.com;

  child-src
    'self'
    blob:
    https://www.youtube.com
    https://youtube.com
    https://www.youtube-nocookie.com
    https://www.google.com
    https://accounts.google.com;

  worker-src
    'self'
    blob:;
`
  .replace(/\s+/g, " ")
  .trim();

// ======================================================
// NEXT CONFIG
// ======================================================

const nextConfig: NextConfig = {
  turbopack: {},

  allowedDevOrigins: [
    "music.jakdev.com",
    "192.168.1.51",
    "localhost",
  ],

  images: {
    unoptimized: true,
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",

    contentSecurityPolicy:
      "default-src 'self'; script-src 'none'; sandbox;",

    remotePatterns: [
      // Imágenes externas
      {
        protocol: "https",
        hostname: "picsum.photos",
      },
      {
        protocol: "https",
        hostname: "api.dicebear.com",
      },
      {
        protocol: "https",
        hostname: "i.pravatar.cc",
      },

      // YouTube
      {
        protocol: "https",
        hostname: "i.ytimg.com",
      },
      {
        protocol: "https",
        hostname: "yt3.googleusercontent.com",
      },

      // Servicios configurados mediante variables de entorno
      remotePattern(apiUrl),
      remotePattern(pythonUrl),
      remotePattern(minioUrl),
      remotePattern(streamingUrl),
    ],
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
        ],
      },
    ];
  },
};

export default nextConfig;

// ======================================================
// CLOUDFLARE OPENNEXT
// ======================================================

initOpenNextCloudflareForDev();