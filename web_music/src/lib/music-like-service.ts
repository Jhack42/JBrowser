import { getApiUrl, normalizeMinioUrl } from "./config";
import { getLocalStreamUrl, getVideoManifestUrl } from "./video-service";
import type { PlayerVideo } from "@/context/PlayerContext";

interface MusicLikeVideoResponse {
	id: string;
	title: string;
	artist: string | null;
	thumbnailUrl: string | null;
	durationSeconds: number;
	hlsManifestUrl?: string | null;
	dashManifestUrl?: string | null;
	musicable: boolean;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const response = await fetch(`${getApiUrl()}${path}`, {
		...init,
		credentials: "include",
		cache: "no-store",
		headers: {
			"Content-Type": "application/json",
			...init?.headers,
		},
	});
	const result = await response.json() as { success?: boolean; message?: string };
	if (!response.ok || !result.success) {
		throw new Error(result.message || `Error de API (${response.status})`);
	}
	return result as T;
}

export async function getMusicLikes(channelId: number): Promise<PlayerVideo[]> {
	const result = await request<{ videos?: MusicLikeVideoResponse[] }>(
		`/music/canales/${channelId}/likes`,
	);
	return (result.videos ?? [])
		.filter((video) => video.musicable === true)
		.map((video) => ({
			id: video.id,
			title: video.title,
			artist: video.artist || "Canal",
			cover: normalizeMinioUrl(video.thumbnailUrl) ?? "",
			streamUrl: getLocalStreamUrl(video.id),
			manifestUrl: getVideoManifestUrl(video),
			musicable: true,
			durationSeconds: video.durationSeconds,
		}));
}

export async function setMusicLike(channelId: number, videoSlug: string, liked: boolean) {
	const method = liked ? "POST" : "DELETE";
	await request<{ liked: boolean }>(
		`/music/canales/${channelId}/likes/${encodeURIComponent(videoSlug)}`,
		{ method },
	);
}
