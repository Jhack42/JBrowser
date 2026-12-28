'use client';

import { FormEvent, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Link2,
  LoaderCircle,
  Radio,
  RotateCcw,
} from 'lucide-react';
import { config } from '@/lib/config';

type Platform = 'youtube' | 'instagram' | 'tiktok' | 'pagina5';

type GeneralResponse = {
  ok?: boolean;
  plataforma?: Platform;
  url?: string;
  datos?: Record<string, unknown>;
  resultado?: Record<string, unknown>;
};

type Notice = {
  kind: 'success' | 'error';
  message: string;
};

const API_BASE = (() => {
  try {
    return new URL(config.microservicePythonUrl).origin;
  } catch {
    return config.microservicePythonUrl;
  }
})();

function detectPlatform(value: string): Platform | null {
  try {
    const hostname = new URL(value).hostname.toLowerCase().replace(/^www\./, '');

    if (['youtube.com', 'm.youtube.com', 'youtu.be', 'music.youtube.com'].includes(hostname)) return 'youtube';
    if (hostname === 'instagram.com' || hostname.endsWith('.instagram.com')) return 'instagram';
    if (hostname === 'tiktok.com' || hostname.endsWith('.tiktok.com')) return 'tiktok';
    return 'pagina5';
  } catch {
    return null;
  }
}

function platformLabel(platform: Platform) {
  return {
    youtube: 'YouTube',
    instagram: 'Instagram',
    tiktok: 'TikTok',
    pagina5: 'Página 5',
  }[platform];
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Sin dato';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

async function readError(response: Response) {
  const text = await response.text();
  if (!text) return 'El enrutador no pudo procesar esta URL.';

  try {
    const body = JSON.parse(text) as { detail?: unknown; message?: unknown };
    return String(body.detail ?? body.message ?? text);
  } catch {
    return text;
  }
}

function filenameFromDisposition(header: string | null, fallback: string) {
  if (!header) return fallback;
  const encoded = header.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return fallback;
    }
  }
  return header.match(/filename="?([^";]+)"?/i)?.[1] || fallback;
}

async function saveResponseFile(response: Response, fallback: string) {
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filenameFromDisposition(response.headers.get('content-disposition'), fallback);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export default function DownloadVideoPage() {
  const [url, setUrl] = useState('');
  const [quality, setQuality] = useState('1080p');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [result, setResult] = useState<GeneralResponse | null>(null);
  const detectedPlatform = detectPlatform(url.trim());
  const responsePlatform = result?.plataforma;
  const taskId = typeof result?.resultado?.task_id === 'string' ? result.resultado.task_id : null;
  const resultFields = result?.datos ? Object.entries(result.datos) : [];

  async function submitToRouter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanUrl = url.trim();

    if (!detectedPlatform) {
      setNotice({ kind: 'error', message: 'Ingresa una URL válida que comience con http:// o https://.' });
      return;
    }

    setLoading(true);
    setNotice(null);
    setResult(null);

    try {
      const response = await fetch(`${API_BASE}/api/video/procesar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleanUrl, calidad: quality }),
      });

      if (!response.ok) throw new Error(await readError(response));
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('json')) {
        await saveResponseFile(response, 'video.mp4');
        setNotice({ kind: 'success', message: 'Video descargado desde Página 5.' });
        return;
      }

      const payload = (await response.json()) as GeneralResponse;
      if (payload.ok === false) throw new Error('El enrutador rechazó la solicitud.');

      setResult(payload);
      if (payload.plataforma === 'pagina5') {
        setNotice({ kind: 'success', message: 'La API general obtuvo la respuesta de Página 5.' });
      } else {
        const state = typeof payload.resultado?.status === 'string' ? payload.resultado.status : 'aceptada';
        setNotice({ kind: 'success', message: `Solicitud enviada a ${platformLabel(payload.plataforma ?? detectedPlatform)}. Estado: ${state}.` });
      }
    } catch (error) {
      setNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'No se pudo conectar con la API general.',
      });
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    setUrl('');
    setResult(null);
    setNotice(null);
  }

  return (
    <main className="min-h-screen bg-[#f2f5f1] text-[#172722]" style={{ '--accent': '#df553d' } as React.CSSProperties}>
      <header className="border-b border-[#d8e0d9] bg-[#f8faf7]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <a href="/download/video" className="flex items-center gap-3" aria-label="Enrutador de video">
            <span className="grid size-9 place-items-center rounded-md bg-[#172722] text-[#d8f272]"><Radio size={19} /></span>
            <span className="text-xs font-bold uppercase tracking-[0.16em]">Media desk <span className="text-[#df553d]">/</span> 01</span>
          </a>
          <span className="inline-flex items-center gap-2 text-xs font-medium text-[#64746b]">
            <span className="size-2 rounded-full bg-[#7eaa54]" /> API general
          </span>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-16 lg:py-14">
        <section>
          <div className="mb-8 max-w-3xl">
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-[#df553d]">Entrada universal <span className="px-1 text-[#99a79e]">/</span> Enrutamiento automático</p>
            <h1 className="text-4xl font-semibold leading-[1.04] sm:text-6xl">Un enlace.<br /><span className="text-[#718078]">El destino correcto.</span></h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-[#5e6c64]">Envía una URL al enrutador general. La plataforma se detecta en el servidor y se deriva al procesador correspondiente.</p>
          </div>

          <form onSubmit={submitToRouter} className="border-y border-[#cbd6cd] py-6 sm:py-8">
            <label htmlFor="video-url" className="mb-2 block text-sm font-semibold">URL de origen</label>
            <div className="flex min-h-14 flex-col gap-3 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Link2 size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#75837a]" />
                <input
                  id="video-url"
                  type="url"
                  required
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://..."
                  className="h-14 w-full rounded-md border border-[#cbd6cd] bg-white pl-11 pr-4 text-sm outline-none transition focus:border-[#df553d] focus:ring-2 focus:ring-[#df553d]/15"
                />
              </div>
              <label className="sr-only" htmlFor="quality">Calidad</label>
              <select
                id="quality"
                value={quality}
                onChange={(event) => setQuality(event.target.value)}
                className="h-14 rounded-md border border-[#cbd6cd] bg-white px-4 text-sm font-medium outline-none focus:border-[#df553d] sm:w-40"
              >
                <option value="best">Mejor calidad</option>
                <option value="2160p">2160p</option>
                <option value="1440p">1440p</option>
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
                <option value="480p">480p</option>
                <option value="360p">360p</option>
              </select>
            </div>

            <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <p className="min-h-5 text-sm text-[#64746b]" aria-live="polite">
                {detectedPlatform ? <>Destino probable: <span className="font-semibold text-[#172722]">{platformLabel(detectedPlatform)}</span></> : 'Pega una dirección web para detectar el destino.'}
              </p>
              <div className="flex gap-2">
                {(url || result) && (
                  <button type="button" onClick={resetForm} className="inline-flex h-12 items-center gap-2 rounded-md px-4 text-sm font-semibold text-[#526158] transition hover:bg-[#e5ebe5]" aria-label="Limpiar formulario">
                    <RotateCcw size={16} /> Limpiar
                  </button>
                )}
                <button type="submit" disabled={loading} className="inline-flex h-12 items-center justify-center gap-3 rounded-md bg-[#172722] px-5 text-sm font-semibold text-white transition hover:bg-[#294238] disabled:cursor-wait disabled:opacity-70">
                  {loading ? <LoaderCircle size={17} className="animate-spin" /> : <ArrowRight size={17} />}
                  {loading ? 'Enviando' : 'Descargar video'}
                </button>
              </div>
            </div>
          </form>

          {notice && (
            <div className={`mt-6 flex items-start gap-3 rounded-md border px-4 py-3 text-sm ${notice.kind === 'success' ? 'border-[#b7c9a7] bg-[#e7efe1] text-[#304c2c]' : 'border-[#e8b6aa] bg-[#f9e8e3] text-[#7a3022]'}`} role="status">
              {notice.kind === 'success' ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <CircleAlert size={18} className="mt-0.5 shrink-0" />}
              <span>{notice.message}</span>
            </div>
          )}

          {result && (
            <section className="mt-9" aria-labelledby="result-title">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#cbd6cd] pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#718078]">Respuesta del servidor</p>
                  <h2 id="result-title" className="mt-1 text-2xl font-semibold">{responsePlatform ? platformLabel(responsePlatform) : 'Enrutador general'}</h2>
                </div>
                {taskId && <span className="rounded-sm bg-[#dce5df] px-2.5 py-1.5 font-mono text-xs text-[#34483d]">Tarea {taskId}</span>}
              </div>

              {resultFields.length > 0 ? (
                <dl className="mt-4 grid gap-x-8 sm:grid-cols-2">
                  {resultFields.map(([key, value]) => (
                    <div key={key} className="border-b border-[#d8e0d9] py-3">
                      <dt className="text-xs font-semibold uppercase tracking-wide text-[#718078]">{key.replaceAll('_', ' ')}</dt>
                      <dd className="mt-1 break-words text-sm leading-6">{displayValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : result.resultado ? (
                <dl className="mt-4 grid gap-x-8 sm:grid-cols-2">
                  {Object.entries(result.resultado).map(([key, value]) => (
                    <div key={key} className="border-b border-[#d8e0d9] py-3">
                      <dt className="text-xs font-semibold uppercase tracking-wide text-[#718078]">{key.replaceAll('_', ' ')}</dt>
                      <dd className="mt-1 break-words text-sm leading-6">{displayValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="py-5 text-sm text-[#64746b]">El enrutador respondió sin campos de datos adicionales.</p>
              )}
            </section>
          )}
        </section>

        <aside className="self-start border-t-2 border-[#172722] pt-4 lg:mt-[6.5rem]">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#718078]">Rutas del sistema</p>
          <ul className="mt-4 divide-y divide-[#d8e0d9]">
            {(['youtube', 'instagram', 'tiktok', 'pagina5'] as Platform[]).map((platform, index) => (
              <li key={platform} className="flex items-center justify-between py-3 text-sm">
                <span className="flex items-center gap-3"><span className="font-mono text-xs text-[#9aa69e]">0{index + 1}</span>{platformLabel(platform)}</span>
                <span className={`size-2 rounded-full ${detectedPlatform === platform ? 'bg-[#df553d]' : 'bg-[#c5d0c8]'}`} />
              </li>
            ))}
          </ul>
          <div className="mt-5 border-l-2 border-[#d8f272] bg-[#e8eee5] px-4 py-3 text-xs leading-5 text-[#526158]">
            El endpoint general recibe <code className="rounded bg-white px-1 py-0.5">url</code> y <code className="rounded bg-white px-1 py-0.5">calidad</code>. La respuesta se muestra tal como la devuelve la plataforma detectada.
          </div>
        </aside>
      </div>
    </main>
  );
}
