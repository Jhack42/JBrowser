'use client';

import { useEffect, useRef, useState } from 'react';

const videos = [
  {
    slug: 'iluminacion-cinematografica',
    src: '/videos/video_test_Iluminacion_cinematografica.mp4',
    title: 'Iluminación cinematográfica',
  },
  {
    slug: '9omXBJyrpdM',
    src: '/videos/video2.mp4',
    title: 'Video recomendado de prueba',
  },
];

export default function StudioAdminSettingsPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const startedIndexRef = useRef<number | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [muted, setMuted] = useState<boolean | null>(null);
  const [status, setStatus] = useState('Preparando reproductor');

  // Detectar si el documento se ha recargado.
  useEffect(() => {
    const navigation = performance.getEntriesByType(
      'navigation',
    )[0] as PerformanceNavigationTiming | undefined;
    const requestedSlug = new URLSearchParams(window.location.search).get('v');
    const requestedIndex = videos.findIndex((video) => video.slug === requestedSlug);

    if (requestedIndex >= 0) setCurrentIndex(requestedIndex);
    setMuted(navigation?.type === 'reload');
  }, []);

  // Reproducir al iniciar y cada vez que cambia el video.
  useEffect(() => {
    const video = videoRef.current;

    if (!video || muted === null) return;

    video.muted = muted;
    if (startedIndexRef.current === currentIndex) return;

    startedIndexRef.current = currentIndex;
    video.load();

    const playVideo = async () => {
      try {
        await video.play();
        setStatus(muted ? 'Reproduciendo sin audio' : 'Reproduciendo con audio');
      } catch {
        // Si el navegador bloquea el autoplay con sonido,
        // intentamos reproducirlo en silencio.
        video.muted = true;
        setMuted(true);

        try {
          await video.play();
          setStatus('Reproduciendo sin audio (autoplay permitido)');
        } catch {
          setStatus('Pulsa Reproducir para iniciar el video');
        }
      }
    };

    void playVideo();
  }, [currentIndex, muted]);

  const handleEnded = () => {
    const nextIndex = (currentIndex + 1) % videos.length;
    const nextVideo = videos[nextIndex];
    window.history.pushState({}, '', `${window.location.pathname}?v=${nextVideo.slug}`);
    setMuted(false);
    setCurrentIndex(nextIndex);
  };

  const handleRecommendedClick = () => {
    const recommendedIndex = videos.findIndex((video) => video.slug === '9omXBJyrpdM');
    if (recommendedIndex < 0) return;

    const recommended = videos[recommendedIndex];
    window.history.pushState({}, '', `${window.location.pathname}?v=${recommended.slug}`);
    setMuted(false);
    setCurrentIndex(recommendedIndex);
    setStatus('Abriendo video recomendado con audio');
  };

  const currentVideo = videos[currentIndex];

  return (
    <div className="max-w-[1200px] p-3 sm:p-6">
      <h1 className="text-2xl font-medium">Prueba de reproducción</h1>

      <p className="mt-1 text-sm text-text-secondary">
        Autoplay, navegación SPA y reproducción con o sin audio.
      </p>

      <div className="mt-5 overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          key={currentVideo.src}
          src={currentVideo.src}
          muted={muted ?? true}
          autoPlay
          playsInline
          controls
          onEnded={handleEnded}
          onPlay={() => setStatus('Video en reproducción')}
          onError={() => setStatus('Error al cargar el video')}
          className="aspect-video w-full"
        />
      </div>

      <div className="mt-4 space-y-2">
        <p className="font-medium">{currentVideo.title}</p>

        <p className="text-sm text-text-secondary">
          Video {currentIndex + 1} de {videos.length} · slug: {currentVideo.slug}
        </p>

        <p className="text-sm">
          Estado: {status}
        </p>

        <p className="text-sm">
          Audio: {muted === null ? 'Detectando...' : muted ? 'Silenciado' : 'Activado'}
        </p>

        <button
          type="button"
          onClick={() => {
            const video = videoRef.current;
            if (!video) return;

            const nextMuted = !video.muted;
            video.muted = nextMuted;
            setMuted(nextMuted);

            if (video.paused) {
              void video.play().catch(() => {
                setStatus('El navegador requiere iniciar la reproducción manualmente');
              });
            }
          }}
          className="rounded-lg border border-gray-500 px-4 py-2"
        >
          {muted ? 'Activar audio' : 'Silenciar'}
        </button>
      </div>

      <section className="mt-8 max-w-md border-t border-white/10 pt-5">
        <h2 className="mb-3 text-lg font-medium">Video recomendado</h2>
        <button
          type="button"
          onClick={handleRecommendedClick}
          className="group flex w-full gap-3 text-left"
          aria-label="Reproducir video recomendado 9omXBJyrpdM con audio"
        >
          <span className="relative block aspect-video w-40 shrink-0 overflow-hidden rounded-lg bg-black">
            <video
              src="/videos/video2.mp4"
              muted
              autoPlay
              loop
              playsInline
              preload="auto"
              tabIndex={-1}
              aria-hidden="true"
              className="h-full w-full object-cover"
            />
          </span>
          <span className="min-w-0">
            <span className="block font-medium group-hover:text-red-500">Video recomendado de prueba</span>
            <span className="mt-1 block text-sm text-text-secondary">Reproducir con audio</span>
            <span className="mt-1 block text-xs text-text-secondary">/reproducir?v=9omXBJyrpdM</span>
          </span>
        </button>
      </section>
    </div>
  );
}
