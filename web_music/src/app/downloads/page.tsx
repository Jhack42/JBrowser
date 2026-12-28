"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Download, LoaderCircle } from "lucide-react";
import { normalizeMinioUrl } from "@/lib/config";
import { getRecommendedMusicVideos, type ApiMusicVideo } from "@/lib/video-service";

export default function DownloadsPage() {
	const [videos, setVideos] = useState<ApiMusicVideo[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		getRecommendedMusicVideos()
			.then((items) => {
				if (active) setVideos(items);
			})
			.catch((loadError: unknown) => {
				if (!active) return;
				console.error("Error cargando videos para descargar:", loadError);
				setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los videos.");
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, []);

	return (
		<div className="min-h-full px-4 py-6 sm:px-6 lg:px-8">
			<div className="mx-auto max-w-[1200px]">
				<header className="mb-6">
					<p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-secondary)]">Tu biblioteca</p>
					<h1 className="mt-1 text-2xl font-bold sm:text-3xl">Descargas</h1>
					<p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
						Descarga videos disponibles desde tu API. Los archivos se transmiten directamente y no se guardan en la aplicación.
					</p>
				</header>

				{loading ? (
					<div className="flex min-h-52 items-center justify-center">
						<LoaderCircle className="animate-spin text-[var(--text-secondary)]" />
					</div>
				) : error ? (
					<div role="alert" className="rounded-xl border border-red-900/70 bg-red-950/30 px-5 py-4 text-sm text-red-300">{error}</div>
				) : videos.length === 0 ? (
					<p className="py-12 text-center text-sm text-[var(--text-secondary)]">No hay videos disponibles para descargar.</p>
				) : (
					<div className="divide-y divide-[var(--border-color)]">
						{videos.map((video) => {
							const thumbnail = normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl;
							return (
								<article key={video.slug} className="flex items-center gap-3 py-3 sm:gap-4">
									<div className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-tertiary)] sm:w-48">
										{thumbnail && <Image src={thumbnail} alt="" fill sizes="192px" unoptimized className="object-cover" />}
									</div>
									<div className="min-w-0 flex-1">
										<h2 className="line-clamp-2 text-sm font-semibold">{video.titulo}</h2>
										<p className="mt-1 truncate text-xs text-[var(--text-secondary)]">{video.canal?.nombre || "YouTube"}</p>
									</div>
									<a
										href={`/api/download/${encodeURIComponent(video.slug)}`}
										download={`${video.titulo.replace(/[^\p{L}\p{N} _.-]/gu, "").slice(0, 100) || "video"}.mp4`}
										className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-semibold text-black transition-colors hover:bg-white/85 sm:px-4 sm:text-sm"
									>
										<Download size={16} />
										<span className="hidden sm:inline">Descargar</span>
									</a>
								</article>
							);
						})}
					</div>
				)}
			</div>
		</div>
	);
}
