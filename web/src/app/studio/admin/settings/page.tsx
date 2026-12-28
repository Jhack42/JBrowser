export default function StudioAdminSettingsPage() {
  return (
    <div className="p-3 sm:p-6 max-w-[1200px]">
      <h1 className="text-2xl font-medium">Configuración</h1>
      <p className="text-sm text-text-secondary mt-1 mb-6">
        Prueba de reproductor de YouTube.
      </p>

      <div className="w-full aspect-video overflow-hidden rounded-lg border">
        <iframe
          className="w-full h-full"
          src="https://www.youtube.com/embed/pKaTfreGBnA?si=14Ei53kvoxpS5tr-"
          title="YouTube video player"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    </div>
  );
}