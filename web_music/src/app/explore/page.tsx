"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { LoaderCircle, Play, Search } from "lucide-react";
import { normalizeMinioUrl } from "@/lib/config";
import { getRecommendedMusicVideos, type ApiMusicVideo } from "@/lib/video-service";

export default function ExplorePage() {
	const [videos, setVideos] = useState<ApiMusicVideo[]>([]);
	const [query, setQuery] = useState("");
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
				console.error("Error cargando videos para explorar:", loadError);
				setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los videos.");
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, []);

	const filteredVideos = useMemo(() => {
		const normalized = query.trim().toLocaleLowerCase();
		if (!normalized) return videos;
		return videos.filter((video) =>
			video.titulo.toLocaleLowerCase().includes(normalized)
			|| (video.canal?.nombre ?? "").toLocaleLowerCase().includes(normalized),
		);
	}, [query, videos]);

	return (
		<div className="min-h-full px-4 py-6 sm:px-6 lg:px-8">
			<div className="mx-auto max-w-[1500px]">
				<header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
					<div>
						<p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-secondary)]">Descubre</p>
						<h1 className="mt-1 text-2xl font-bold sm:text-3xl">Explorar música</h1>
					</div>
					<label className="relative block w-full sm:max-w-sm">
						<Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
						<input
							type="search"
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							placeholder="Buscar videos o canales"
							aria-label="Buscar videos o canales"
							className="w-full rounded-full border border-[var(--border-color)] bg-[var(--bg-secondary)] py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[var(--text-secondary)]"
						/>
					</label>
				</header>

				{loading ? (
					<div className="flex min-h-56 items-center justify-center">
						<LoaderCircle className="animate-spin text-[var(--text-secondary)]" />
					</div>
				) : error ? (
					<div role="alert" className="rounded-xl border border-red-900/70 bg-red-950/30 px-5 py-4 text-sm text-red-300">{error}</div>
				) : filteredVideos.length === 0 ? (
					<p className="py-16 text-center text-sm text-[var(--text-secondary)]">
						{query ? "No hay videos que coincidan con tu búsqueda." : "La API no devolvió videos para explorar."}
					</p>
				) : (
					<section aria-label="Videos para explorar" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
						{filteredVideos.map((video) => {
							const thumbnail = normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl;
							return (
								<Link
									key={video.slug}
									href={`/watch?v=${encodeURIComponent(video.slug)}&source=library&autoplay=1`}
									className="group min-w-0 rounded-xl p-2 transition-colors hover:bg-[var(--bg-hover)]"
								>
									<div className="relative aspect-video overflow-hidden rounded-lg bg-[var(--bg-tertiary)]">
										{thumbnail && <Image src={thumbnail} alt="" fill sizes="(max-width: 640px) 100vw, 360px" unoptimized className="object-cover transition-transform group-hover:scale-105" />}
										<div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35">
											<Play size={30} fill="white" className="text-white opacity-0 group-hover:opacity-100" />
										</div>
									</div>
									<h2 className="mt-3 line-clamp-2 text-sm font-semibold">{video.titulo}</h2>
									<p className="mt-1 truncate text-xs text-[var(--text-secondary)]">{video.canal?.nombre || "YouTube"}</p>
								</Link>
							);
						})}
					</section>
				)}
			</div>
		</div>
	);
}
