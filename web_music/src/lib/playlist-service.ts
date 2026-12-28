import { getApiUrl } from "./config";
import { ApiResponseError, readApiResponse } from "./api-response";

export interface MusicPlaylist {
	id: number;
	nombre: string;
	descripcion: string | null;
	slug: string;
	primerVideoSlug: string;
	privacidad: string;
	totalVideos: number;
	thumbnailUrl: string | null;
	creadoEn: string | null;
}

export interface MusicPlaylistVideo {
	videoSlug: string;
	titulo: string;
	duracionSegundos: number;
	nOrden: number;
	canalNombre: string;
	canalSlug: string;
	thumbnailUrl: string | null;
	manifestUrl?: string | null;
	hlsManifestUrl?: string | null;
	dashManifestUrl?: string | null;
	hlsUrl?: string | null;
	dashUrl?: string | null;
}

type ApiResponse<T> = {
	success: boolean;
	message?: string;
} & T;

interface Channel {
	id: number;
	nombre?: string;
	seleccionado?: boolean;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
	const response = await fetch(`${getApiUrl()}${path}`, {
		...init,
		credentials: "include",
		cache: "no-store",
		headers: {
			"Content-Type": "application/json",
			...init.headers,
		},
	});

	const result = await readApiResponse<{ message?: string }>(response);
	if (!response.ok) {
		throw new ApiResponseError(result.message || `Error de API (${response.status})`, response.status);
	}

	return result as T;
}

export async function getSelectedChannel() {
	const selected = await request<ApiResponse<{ canal: Channel | null }>>("/canales/seleccionado");
	if (selected.success && selected.canal) return selected.canal;

	const channels = await request<ApiResponse<{ canales?: Channel[] }>>("/canales/mis-canales");
	if (!channels.success) throw new Error(channels.message || "No se pudieron cargar tus canales.");

	return channels.canales?.find((channel) => channel.seleccionado)
		?? channels.canales?.[0]
		?? null;
}

export async function getSelectedChannelId() {
	return (await getSelectedChannel())?.id ?? null;
}

export async function getMyPlaylists() {
	const channelId = (await getSelectedChannel())?.id ?? null;
	if (!channelId) return { channelId: null, playlists: [] as MusicPlaylist[] };

	const result = await request<ApiResponse<{ playlists?: MusicPlaylist[] }>>(
		`/canales/${channelId}/playlists`,
	);
	if (!result.success) throw new Error(result.message || "No se pudieron cargar las playlists.");
	return { channelId, playlists: result.playlists ?? [] };
}

export async function getPlaylistBySlug(slug: string) {
	const result = await request<ApiResponse<{
		playlist?: Pick<MusicPlaylist, "id" | "nombre" | "descripcion" | "slug" | "totalVideos" | "privacidad">;
		videos?: MusicPlaylistVideo[];
	}>>(`/music/public/recomendaciones/playlist/${encodeURIComponent(slug)}`);
	if (!result.success || !result.playlist) {
		throw new Error(result.message || "No se pudo cargar esta playlist.");
	}
	return { playlist: result.playlist, videos: result.videos ?? [] };
}

export async function getMyPlaylistVideos(channelId: number, playlistId: number) {
	const result = await request<ApiResponse<{ videos?: MusicPlaylistVideo[] }>>(
		`/canales/${channelId}/playlists/${playlistId}/videos`,
	);
	if (!result.success) throw new Error(result.message || "No se pudieron cargar los videos de la playlist.");
	return result.videos ?? [];
}

export async function createPlaylist(channelId: number, nombre: string, descripcion: string) {
	const result = await request<ApiResponse<{ id?: number }>>(`/canales/${channelId}/playlists`, {
		method: "POST",
		body: JSON.stringify({ nombre, descripcion: descripcion || null }),
	});
	if (!result.success) throw new Error(result.message || "No se pudo crear la playlist.");
}

export async function deletePlaylist(channelId: number, playlistId: number) {
	const result = await request<ApiResponse<Record<string, never>>>(
		`/canales/${channelId}/playlists/${playlistId}`,
		{ method: "DELETE" },
	);
	if (!result.success) throw new Error(result.message || "No se pudo eliminar la playlist.");
}
