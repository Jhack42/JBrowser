import { getLocalVideoStreamUrl } from "@/lib/config";
import { formatApiErrorDetails, type ApiErrorDetails } from "@/lib/data";
import { sileo } from "@/lib/sileo";

type VideoInfoResponse = {
  success: boolean;
  description?: string;
};

export class ShortStreamApiError extends Error {
  constructor(message: string, readonly details: ApiErrorDetails) {
    super(message);
    this.name = "ShortStreamApiError";
  }
}

function getResponseMessage(responseBody: string): string | undefined {
  try {
    const body = JSON.parse(responseBody) as { message?: unknown; description?: unknown; error?: unknown };
    for (const value of [body.message, body.description, body.error]) {
      if (typeof value === "string" && value.trim()) return value;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function loadShortStreamInfo<T extends VideoInfoResponse>(
  videoSlug: string,
  backendUrl: string,
  signal: AbortSignal,
): Promise<{ streamUrl: string; info: T }> {
  const streamUrl = getLocalVideoStreamUrl(videoSlug, backendUrl);
  const infoUrl = `${streamUrl}/info`;
  let response: Response;

  try {
    response = await fetch(infoUrl, { cache: "no-store", signal });
  } catch (error) {
    throw new ShortStreamApiError("No se pudo conectar con la API del stream local", {
      method: "GET",
      url: infoUrl,
      error,
    });
  }

  let responseBody: string;
  try {
    responseBody = await response.text();
  } catch (error) {
    throw new ShortStreamApiError("No se pudo leer la respuesta de la API del stream local", {
      method: "GET",
      url: infoUrl,
      status: response.status,
      statusText: response.statusText,
      contentType: response.headers.get("content-type") || undefined,
      error,
    });
  }

  const details: ApiErrorDetails = {
    method: "GET",
    url: infoUrl,
    status: response.status,
    statusText: response.statusText,
    contentType: response.headers.get("content-type") || undefined,
    responseBody,
  };

  if (!response.ok) {
    throw new ShortStreamApiError(
      getResponseMessage(responseBody) || `Error HTTP ${response.status}: ${response.statusText}`,
      details,
    );
  }

  let info: T;
  try {
    info = JSON.parse(responseBody) as T;
  } catch (error) {
    throw new ShortStreamApiError("La API del stream local devolvió una respuesta JSON inválida", {
      ...details,
      error,
    });
  }

  if (!info || typeof info !== "object" || info.success !== true) {
    throw new ShortStreamApiError(
      getResponseMessage(responseBody) || info?.description || "La API no pudo obtener la información del video",
      details,
    );
  }

  return { streamUrl, info };
}

export function notifyShortStreamError(
  title: string,
  error: unknown,
  url: string,
) {
  const details = error instanceof ShortStreamApiError
    ? error.details
    : { method: "GET", url, error };
  const formattedDetails = formatApiErrorDetails(details);
  console.error(`[SHORT][STREAM] ${title}`, formattedDetails);
  sileo.errorWithCopy(title, formattedDetails);
}

export function listenForShortMediaErrors(
  media: HTMLMediaElement,
  streamUrl: string,
  title: string,
) {
  const onError = () => {
    const mediaError = media.error;
    if (!mediaError || mediaError.code === 1) return;
    const mediaMessages: Record<number, string> = {
      2: "Error de red al recibir el stream",
      3: "No se pudo decodificar el stream",
      4: "El formato o la URL del stream no son compatibles",
    };
    const error = new Error(
      `MediaError ${mediaError.code}: ${mediaMessages[mediaError.code] || mediaError.message || "Error desconocido"}`,
    );
    notifyShortStreamError(title, error, media.currentSrc || streamUrl);
  };

  media.addEventListener("error", onError);
  return () => media.removeEventListener("error", onError);
}
