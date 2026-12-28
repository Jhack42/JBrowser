This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Integración con NGINX

Esta aplicación es independiente de `web` y debe usar su propio dominio. Las
solicitudes del navegador a la API usan el hostname público de JTube, mientras
que el servidor Next.js llama a NGINX mediante su origen local. El backend debe
permitir `https://music.jakdev.com` en su lista CORS de producción.

Configura en `web_music/.env.local` (o en el entorno del proceso) antes de
iniciar o compilar:

```dotenv
NGINX_API_URL=http://127.0.0.1:8081
NEXT_PUBLIC_API_URL=https://jtube.jakdev.com/bak/api
NEXT_PUBLIC_UPLOAD_API_URL=https://jtube.jakdev.com/bak/api
NEXT_PUBLIC_MICROSERVICIO_PYTHON=/micro-py
NEXT_PUBLIC_MINIO_ENDPOINT=https://minio-api.jakdev.com
NEXT_PUBLIC_APP_SLUG=music
NEXT_PUBLIC_API_TIMEOUT=30000
```

`NGINX_API_URL` es solo para llamadas server-side. En producción, el navegador
envía las peticiones a `https://jtube.jakdev.com/bak/api`; en desarrollo HTTP
local, pasan por `/api/backend` de Next.js, que las reenvía a NGINX y adapta las
cookies para localhost. MinIO conserva su propio hostname. Reinicia Next.js o
recompila después de cambiar variables `NEXT_PUBLIC_*`.
