import type { NextConfig } from "next";

const nginxOrigin = new URL(process.env.NGINX_API_URL || "http://127.0.0.1:8081").origin;
const apiUrl = new URL(process.env.NEXT_PUBLIC_API_URL || "/bak/api", nginxOrigin);
const pythonUrl = new URL(process.env.NEXT_PUBLIC_MICROSERVICIO_PYTHON || "/micro-py", nginxOrigin);
const minioUrl = new URL(process.env.NEXT_PUBLIC_MINIO_ENDPOINT || "https://minio-api.jakdev.com");
const apiOrigin = apiUrl.origin;
const pythonOrigin = pythonUrl.origin;
const minioOrigin = minioUrl.origin;

function remotePattern(url: URL) {
  return {
    protocol: url.protocol.slice(0, -1) as "http" | "https",
    hostname: url.hostname,
    ...(url.port ? { port: url.port } : {}),
  };
}

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  turbopack: {},
  images: {
    unoptimized: true,
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy:
      "default-src 'self'; script-src 'none'; sandbox;",

    remotePatterns: [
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
      remotePattern(minioUrl),
      remotePattern(apiUrl),
      remotePattern(pythonUrl),
      {
        protocol: "https",
        hostname: "yt3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "i.ytimg.com",
      },

    ],
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `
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
                ${apiOrigin}
                ${pythonOrigin}
                ${minioOrigin}
                https://i.ytimg.com
                https://yt3.googleusercontent.com;

              media-src
                'self'
                data:
                blob:
                ${apiOrigin}
                https://videonginx.jakdev.com
                ${pythonOrigin}
                ${minioOrigin}
                https://*.googlevideo.com;

              connect-src
                'self'
                data:
                blob:
                ws:
                wss:
                ${apiOrigin}
                https://videonginx.jakdev.com
                ${pythonOrigin}
                ${minioOrigin}
                https://cdn.jsdelivr.net
                https://www.youtube.com
                https://youtube.com
                https://www.google.com
                https://accounts.google.com
                https://ipv4.icanhazip.com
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
              .trim(),
          },
        ],
      },
    ];
  },
};

export default nextConfig;

// added by create cloudflare to enable calling getCloudflareContext() in next dev
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

initOpenNextCloudflareForDev();