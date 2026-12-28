"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import VideoCard from "@/components/VideoCard";
import { canalService, type Canal, type VideoFromCanal } from "@/lib/canal-service";
import type { Video } from "@/lib/data";

interface VideosPageProps {
	slug: string;
	canal: Canal;
}

const formatDuration = (seconds: number): string => {
	if (seconds === 0) return "0:00";
	const minutes = Math.floor(seconds / 60);
	const remainingSeconds = seconds % 60;
	return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
};

export default function VideosPage({ slug, canal }: VideosPageProps) {
	const [videos, setVideos] = useState<Video[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	useEffect(() => {
		const loadVideos = async () => {
			setLoading(true);
			setError("");

			try {
				const response = await canalService.getVideosBySlug(slug);

				if (!response.success) {
					setError(response.message || "Error al cargar los videos");
					setVideos([]);
					return;
				}

				setVideos((response.videos || []).map((video: VideoFromCanal) => ({
					id: video.videoId || video.id.toString(),
					title: video.title,
					channel: {
						id: slug,
						name: canal.nombre || "",
						avatar: canal.avatarUrl || "",
						verified: canal.verificado || false,
						subscribers: (canal.suscriptoresCount || 0).toString(),
					},
					plataforma: video.plataforma,
					channelId: slug,
					channelName: canal.nombre || "",
					channelAvatar: canal.avatarUrl || "",
					thumbnail: video.thumbnailUrl || "/placeholder-thumbnail.svg",
					duration: formatDuration(video.duration || 0),
					views: (video.views || 0).toString(),
					uploadedAt: video.createdAt,
					verified: canal.verificado || false,
					category: "General",
				})));
			} catch (err) {
				setError(err instanceof Error ? err.message : "Error al cargar los videos");
				setVideos([]);
			} finally {
				setLoading(false);
			}
		};

		loadVideos();
	}, [slug, canal]);

	if (loading) {
		return (
			<div className="flex items-center justify-center py-20">
				<Loader2 className="animate-spin text-text-secondary" size={32} />
			</div>
		);
	}

	if (error) {
		return (
			<div className="flex flex-col items-center justify-center py-20 text-text-secondary text-center px-4">
				<p className="text-base sm:text-lg">{error}</p>
			</div>
		);
	}

	if (videos.length === 0) {
		return (
			<div className="flex flex-col items-center justify-center py-20 text-text-secondary text-center px-4">
				<p className="text-base sm:text-lg">Este canal no tiene videos publicos aun</p>
			</div>
		);
	}

	return (
		<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-3 sm:gap-x-4 gap-y-6 sm:gap-y-8">
			{videos.map((video) => (
				<VideoCard key={video.id} video={video} />
			))}
		</div>
	);
}
