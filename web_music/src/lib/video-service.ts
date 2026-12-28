import { getApiUrl, normalizeMinioUrl } from "./config";
import { readApiResponse } from "./api-response";

export interface VideoManifestFields {
	manifestUrl?: string | null;
	hlsManifestUrl?: string | null;
	dashManifestUrl?: string | null;
	hlsUrl?: string | null;
	dashUrl?: string | null;
}

export function getVideoManifestUrl(video: VideoManifestFields) {
	const manifestUrl = video.hlsManifestUrl
		?? video.dashManifestUrl
		?? video.manifestUrl
		?? video.hlsUrl
		?? video.dashUrl;
	const normalizedUrl = normalizeMinioUrl(manifestUrl) ?? manifestUrl;
	if (!normalizedUrl) return undefined;

	const apiUrl = getApiUrl();
	if (apiUrl === "/api/backend") {
		if (/^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(normalizedUrl)) {
			return new URL(normalizedUrl, window.location.origin).toString();
		}

		const backendPath = normalizedUrl
			.replace(/^\/+/, "")
			.replace(/^(?:bak\/)?api\/?/, "");
		return `${apiUrl}/${backendPath}`;
	}

	try {
		const backendOrigin = apiUrl.replace(/\/api\/?$/, "");
		return new URL(normalizedUrl, `${backendOrigin}/`).toString();
	} catch {
		return normalizedUrl;
	}
}

export interface ApiMusicVideo {
	id: number;
	slug: string;
	titulo: string;
	durationSeconds: number;
	vistas: number;
	thumbnailUrl: string | null;
	videoTipo?: string;
	musicable: boolean;
	manifestUrl?: string | null;
	hlsManifestUrl?: string | null;
	dashManifestUrl?: string | null;
	hlsUrl?: string | null;
	dashUrl?: string | null;
	plataforma?: { id: number; nombre: string } | null;
	canal?: { nombre?: string } | null;
}

interface PlatformsResponse {
	success: boolean;
	plataformas?: Array<{ id: number; nombre: string }>;
	message?: string;
}

interface RecommendationsResponse {
	success: boolean;
	videos?: ApiMusicVideo[];
	message?: string;
}

export async function getRecommendedMusicVideos() {
	const apiUrl = getApiUrl();
	const platformsResponse = await fetch(`${apiUrl}/music/public/recomendaciones/plataformas`, {
		credentials: "include",
		cache: "no-store",
	});
	const platformsData = await readApiResponse<PlatformsResponse>(platformsResponse);
	if (!platformsResponse.ok || !platformsData.success) {
		throw new Error(platformsData.message || "No se pudieron cargar las plataformas.");
	}

	const youtube = platformsData.plataformas?.find((platform) => platform.nombre.trim().toLowerCase() === "youtube");
	if (!youtube) return [];

	const params = new URLSearchParams({ limitVideos: "40", limitShorts: "0" });
	params.append("plataformaIds", String(youtube.id));
	const response = await fetch(`${apiUrl}/music/public/recomendaciones?${params.toString()}`, {
		credentials: "include",
		cache: "no-store",
	});
	const data = await readApiResponse<RecommendationsResponse>(response);
	if (!response.ok || !data.success) {
		throw new Error(data.message || "No se pudieron cargar los videos.");
	}

	return (data.videos ?? []).filter((video) =>
		video.musicable === true
		&& !video.videoTipo?.toLowerCase().includes("short")
		&& (video.plataforma?.id === youtube.id
			|| video.plataforma?.nombre.trim().toLowerCase() === "youtube"),
	);
}

export function getLocalStreamUrl(slug: string) {
	return `${getApiUrl()}/streaming-local/videos/${encodeURIComponent(slug)}`;
}
