# YouTube Clone

Un clon completo de YouTube construido con Next.js 16, React 19, TypeScript y Tailwind CSS v4.

## Características

- 🎨 UI moderna inspirada en YouTube con tema oscuro
- 📱 Diseño completamente responsivo
- 🎬 Página principal con categorías y grid de videos
- ▶️ Página de reproducción de video con comentarios y recomendaciones
- 👤 Páginas de canales con pestañas
- 🔍 Búsqueda de videos funcional
- Navegación con sidebar colapsable
- ⚡ Optimizado con Turbopack
- 🌐 Preparado para conectarse a un backend API

## Configuración del Backend

Este proyecto está configurado para conectarse a un backend API. Sigue estos pasos:

### 1. Configurar Variables de Entorno

Copia el archivo de ejemplo y configura tu URL del backend:

```bash
cp .env.example .env.local
```

Edita `.env.local` con la URL de tu backend:

```env
NGINX_API_URL=http://127.0.0.1:8081
NEXT_PUBLIC_API_URL=/bak/api
NEXT_PUBLIC_UPLOAD_API_URL=/bak/api
NEXT_PUBLIC_MICROSERVICIO_PYTHON=/micro-py
NEXT_PUBLIC_MINIO_ENDPOINT=https://minio-api.jakdev.com
NEXT_PUBLIC_API_TIMEOUT=30000
NODE_ENV=development
```

`NGINX_API_URL` es el origen local de NGINX que usa el servidor Next.js para
proxyar las rutas API. El navegador usa el mismo dominio: las llamadas al
backend van por `/bak/api` (o por `/api/backend` cuando se usa el proxy de
Next.js en desarrollo), y Python por `/micro-py`. Inicia Next.js en el puerto
`3014` y NGINX en `8081`; para desarrollo con proxy, abre la app a través de
NGINX.

### 2. Estructura de la API

El cliente API espera los siguientes endpoints en tu backend:

- `GET /videos` - Obtener lista de videos
- `GET /videos/:id` - Obtener video por ID
- `GET /videos/search?q=query` - Buscar videos
- `GET /channels/:id` - Obtener canal por ID
- `GET /channels/:id/videos` - Obtener videos de un canal
- `GET /videos/:id/comments` - Obtener comentarios de un video
- `POST /videos/:id/comments` - Crear comentario
- `POST /videos/:id/like` - Like a un video
- `POST /videos/:id/dislike` - Dislike a un video
- `POST /channels/:id/subscribe` - Suscribirse a un canal
- `POST /channels/:id/unsubscribe` - Desuscribirse de un canal

### 3. Usar el Cliente API

```typescript
import { api } from '@/lib/api';

// Obtener videos
const videos = await api.getVideos({ category: 'Gaming', limit: 20 });

// Buscar videos
const results = await api.searchVideos('tutorial');

// Obtener video por ID
const video = await api.getVideoById('v1');
```

### 4. Usar el Hook useApi

```typescript
import { useApi } from '@/lib/hooks/useApi';
import { api } from '@/lib/api';

function MyComponent() {
  const { data, loading, error, refetch } = useApi(
    () => api.getVideos(),
    {
      onSuccess: (data) => console.log('Videos loaded:', data),
      onError: (error) => console.error('Error:', error),
    }
  );

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;
  
  return <div>{/* Render data */}</div>;
}
```

## Modo de Desarrollo (Mock Data)

Por defecto, el proyecto usa datos mock de `src/lib/data.ts`. Para cambiar al backend real, actualiza los componentes para usar el cliente API en lugar de las funciones mock.

Outside of this repo, you can start a new project with this template using [C3](https://developers.cloudflare.com/pages/get-started/c3/) (the `create-cloudflare` CLI):

```bash
npm create cloudflare@latest -- --template=cloudflare/templates/next-starter-template
```

A live public deployment of this template is available at [https://next-starter-template.templates.workers.dev](https://next-starter-template.templates.workers.dev)

## Getting Started

First, run:

```bash
npm install
# or
yarn install
# or
pnpm install
# or
bun install
```

Then run the development server (using the package manager of your choice):

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Deploying To Production

| Command                           | Action                                       |
| :-------------------------------- | :------------------------------------------- |
| `npm run build`                   | Build your production site                   |
| `npm run preview`                 | Preview your build locally, before deploying |
| `npm run build && npm run deploy` | Deploy your production site to Cloudflare    |
| `npm wrangler tail`               | View real-time logs for all Workers          |

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!
