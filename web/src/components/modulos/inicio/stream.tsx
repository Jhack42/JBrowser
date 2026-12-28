"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Film } from "lucide-react";
import type { SeriesItem } from "@/components/modulos/series/normal";
import { normalizeMinioUrl } from "@/lib/config";

interface Movie {
	id: number;
	title: string;
	posters?: Array<{ id: number; url: string; orden: number }>;
	mediaStatus?: string | null;
}

interface ApiListResponse<T> {
	success?: boolean;
	data?: T[];
	message?: string;
}

export default function Stream() {
	const [movies, setMovies] = useState<Movie[]>([]);
	const [series, setSeries] = useState<SeriesItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		const controller = new AbortController();
		const loadStream = async () => {
			try {
				const [moviesResponse, seriesResponse] = await Promise.all([
					fetch("/api/backend/cliente/peliculas?page=0&size=100", { signal: controller.signal }),
					fetch("/api/backend/cliente/serie?sortBy=release-date&sortOrder=desc&contentTypeIds=2", { signal: controller.signal }),
				]);
				const [moviesResult, seriesResult] = await Promise.all([
					moviesResponse.json() as Promise<ApiListResponse<Movie>>,
					seriesResponse.json() as Promise<ApiListResponse<SeriesItem>>,
				]);
				if (!moviesResponse.ok || !moviesResult.success) throw new Error(moviesResult.message || "No se pudieron cargar las películas");
				if (!seriesResponse.ok || !seriesResult.success) throw new Error(seriesResult.message || "No se pudieron cargar las series");
				setMovies(moviesResult.data || []);
				setSeries(seriesResult.data || []);
			} catch (loadError) {
				if (loadError instanceof DOMException && loadError.name === "AbortError") return;
				console.error("Error cargando contenido de Stream:", loadError);
				setError(loadError instanceof Error ? loadError.message : "No se pudo cargar Stream");
			} finally {
				if (!controller.signal.aborted) setLoading(false);
			}
		};

		void loadStream();
		return () => controller.abort();
	}, []);

	if (loading) return <div className="flex min-h-[50vh] items-center justify-center text-text-secondary">Cargando Stream...</div>;
	if (error) return <div className="flex min-h-[40vh] items-center justify-center px-4 text-center text-red-400">{error}</div>;

	return (
		<div className="space-y-8 px-3 py-5 sm:px-4 sm:py-6">
			<h1 className="text-xl font-semibold">Stream</h1>
			<StreamSection title="Películas" emptyText="No hay películas disponibles.">
				{movies.map((movie) => (
					<Link href={`/peliculas/${movie.id}`} key={movie.id} className="group min-w-0">
						<div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-surface">
							<Image src={normalizeImageUrl(movie.posters?.[0]?.url) || "/placeholder-thumbnail.svg"} alt={movie.title} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw" className="object-cover transition-transform duration-200 group-hover:scale-105" />
							{movie.mediaStatus && <span className="absolute bottom-2 left-2 rounded bg-black/80 px-2 py-1 text-[10px] font-medium uppercase text-white">{movie.mediaStatus}</span>}
						</div>
						<h2 className="mt-2 line-clamp-2 text-sm font-medium">{movie.title}</h2>
					</Link>
				))}
			</StreamSection>
			<StreamSection title="Series" emptyText="No hay series disponibles.">
				{series.map((item) => (
					<Link href={`/series/${item.id}`} key={item.id} className="group min-w-0">
						<div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-surface">
							<Image src={normalizeImageUrl(item.thumbnailUrl || item.backdropUrl) || "/placeholder-thumbnail.svg"} alt={item.title} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw" className="object-cover transition-transform duration-200 group-hover:scale-105" />
							{item.status && <span className="absolute bottom-2 left-2 rounded bg-black/80 px-2 py-1 text-[10px] font-medium uppercase text-white">{item.status}</span>}
						</div>
						<h2 className="mt-2 line-clamp-2 text-sm font-medium">{item.title}</h2>
						<p className="mt-1 text-xs text-text-secondary">{item.totalSeasons || 0} temporadas · {item.totalEpisodes || 0} episodios</p>
					</Link>
				))}
			</StreamSection>
		</div>
	);
}

function StreamSection({ title, emptyText, children }: { title: string; emptyText: string; children: React.ReactNode }) {
	const hasItems = Array.isArray(children) ? children.length > 0 : Boolean(children);
	return (
		<section>
			<h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><Film size={18} />{title}</h2>
			{hasItems ? <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5">{children}</div> : <p className="py-8 text-center text-sm text-text-secondary">{emptyText}</p>}
		</section>
	);
}

function normalizeImageUrl(url: string | null | undefined) {
	if (!url) return undefined;
	try {
		const imageUrl = new URL(normalizeMinioUrl(url) || url);
		imageUrl.pathname = imageUrl.pathname.split("/").map((part) => encodeURIComponent(decodeURIComponent(part))).join("/");
		return imageUrl.toString();
	} catch {
		return undefined;
	}
}
