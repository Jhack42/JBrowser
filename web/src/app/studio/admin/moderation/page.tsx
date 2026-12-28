"use client";

import { useState } from "react";

type Resultado = {
  videoId: string | null;
  thumbnailUrl: string | null;
  status: number | null;
  statusText: string;
  existe: boolean;
};

function getYoutubeId(url: string): string | null {
  try {
    const u = new URL(url.trim());

    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");

      if (v) {
        return v;
      }

      const match = u.pathname.match(
        /\/(shorts|live|embed)\/([^/?&]+)/
      );

      if (match) {
        return match[2];
      }
    }

    if (u.hostname.includes("youtu.be")) {
      return u.pathname
        .replace("/", "")
        .split("?")[0];
    }

    return null;
  } catch {
    return null;
  }
}

async function comprobarThumbnail(
  thumbnailUrl: string
): Promise<{
  status: number | null;
  statusText: string;
  existe: boolean;
}> {
  console.log("🔎 Comprobando:", thumbnailUrl);

  /*
   * Primero intentamos HEAD.
   */
  try {
    const response = await fetch(thumbnailUrl, {
      method: "HEAD",
      cache: "no-store",
    });

    console.log(
      `📡 GET ${thumbnailUrl} ${response.status} (${response.statusText})`
    );

    return {
      status: response.status,
      statusText: response.statusText,
      existe: response.ok,
    };
  } catch (headError) {
    console.warn(
      "⚠️ HEAD falló. Intentando GET...",
      headError
    );
  }

  /*
   * Si HEAD falla, intentamos GET.
   */
  try {
    const response = await fetch(thumbnailUrl, {
      method: "GET",
      cache: "no-store",
    });

    console.log(
      `📡 GET ${thumbnailUrl} ${response.status} (${response.statusText})`
    );

    return {
      status: response.status,
      statusText: response.statusText,
      existe: response.ok,
    };
  } catch (getError) {
    console.error(
      "❌ No se pudo comprobar la miniatura:",
      getError
    );

    return {
      status: null,
      statusText: "ERROR DE RED / CORS",
      existe: false,
    };
  }
}

export default function StudioAdminModerationPage() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] =
    useState<Resultado | null>(null);

  const probar = async () => {
    if (!url.trim()) return;

    setLoading(true);
    setResultado(null);

    const videoId = getYoutubeId(url);

    if (!videoId) {
      setResultado({
        videoId: null,
        thumbnailUrl: null,
        status: null,
        statusText: "URL DE YOUTUBE INVÁLIDA",
        existe: false,
      });

      setLoading(false);
      return;
    }

    const thumbnailUrl =
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    const resultadoThumbnail =
      await comprobarThumbnail(thumbnailUrl);

    setResultado({
      videoId,
      thumbnailUrl,
      status: resultadoThumbnail.status,
      statusText: resultadoThumbnail.statusText,
      existe: resultadoThumbnail.existe,
    });

    setLoading(false);
  };

  return (
    <div className="min-h-screen p-3 sm:p-6">
      <div className="mx-auto max-w-[900px]">

        <h1 className="text-2xl font-medium">
          Detector de videos inexistentes
        </h1>

        <p className="mt-1 text-sm text-text-secondary">
          Prueba si la miniatura de YouTube devuelve 200 o 404.
        </p>

        {/* INPUT */}
        <div className="mt-6 rounded-xl border border-border bg-studio-card p-5">

          <label className="mb-2 block text-sm font-medium">
            URL de YouTube
          </label>

          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                probar();
              }
            }}
            placeholder="https://www.youtube.com/watch?v=EeI0XMxw6fw"
            className="w-full rounded-lg border border-border bg-studio-input px-3 py-3 text-sm outline-none focus:border-yt-blue"
          />

          <button
            type="button"
            onClick={probar}
            disabled={loading || !url.trim()}
            className="mt-3 rounded-lg bg-yt-blue px-5 py-2.5 text-sm font-medium text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? "Comprobando..."
              : "Comprobar video"}
          </button>

        </div>

        {/* RESULTADO */}
        {resultado && (
          <div className="mt-6 rounded-xl border border-border bg-studio-card p-5">

            <h2 className="text-lg font-semibold">
              Resultado
            </h2>

            {/* VIDEO ID */}
            <div className="mt-4">
              <p className="text-xs text-text-secondary">
                Video ID
              </p>

              <code className="mt-1 block rounded-lg bg-black/30 p-3 text-sm">
                {resultado.videoId ?? "No detectado"}
              </code>
            </div>

            {/* THUMBNAIL */}
            {resultado.thumbnailUrl && (
              <div className="mt-4">

                <p className="text-xs text-text-secondary">
                  URL comprobada
                </p>

                <code className="mt-1 block break-all rounded-lg bg-black/30 p-3 text-xs">
                  {resultado.thumbnailUrl}
                </code>

              </div>
            )}

            {/* HTTP STATUS */}
            <div className="mt-4">

              <p className="text-xs text-text-secondary">
                Respuesta HTTP
              </p>

              <div
                className={`mt-2 rounded-lg p-4 ${
                  resultado.status === 404
                    ? "bg-red-500/10"
                    : resultado.existe
                    ? "bg-green-500/10"
                    : "bg-yellow-500/10"
                }`}
              >

                <div className="text-xl font-bold">

                  {resultado.status !== null
                    ? `${resultado.status} ${resultado.statusText}`
                    : resultado.statusText}

                </div>

              </div>

            </div>

            {/* ESTADO FINAL */}
            <div className="mt-5">

              {resultado.status === 404 ? (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4">

                  <div className="text-lg font-bold text-red-400">
                    ❌ NO EXISTE
                  </div>

                  <p className="mt-1 text-sm text-red-300/80">
                    La miniatura respondió HTTP 404.
                  </p>

                </div>
              ) : resultado.existe ? (
                <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-4">

                  <div className="text-lg font-bold text-green-400">
                    ✅ EXISTE
                  </div>

                  <p className="mt-1 text-sm text-green-300/80">
                    La miniatura respondió correctamente.
                  </p>

                </div>
              ) : (
                <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-4">

                  <div className="text-lg font-bold text-yellow-400">
                    ⚠️ NO SE PUDO COMPROBAR
                  </div>

                  <p className="mt-1 text-sm text-yellow-300/80">
                    No se obtuvo una respuesta HTTP válida.
                  </p>

                </div>
              )}

            </div>

            {/* IMAGEN */}
            {resultado.existe && resultado.thumbnailUrl && (
              <div className="mt-5">

                <p className="mb-2 text-xs text-text-secondary">
                  Miniatura:
                </p>

                <img
                  src={resultado.thumbnailUrl}
                  alt="Miniatura de YouTube"
                  className="max-h-[400px] rounded-lg object-contain"
                />

              </div>
            )}

          </div>
        )}

      </div>
    </div>
  );
}