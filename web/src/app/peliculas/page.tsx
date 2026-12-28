"use client";

import Image from "next/image";
import Link from "next/link";
import { Film } from "lucide-react";
import { useEffect, useState } from "react";

interface Movie {
	id: number;
	title: string;
	description?: string | null;
	posters?: Array<{ id: number; url: string; orden: number }>;
	mediaStatus?: string | null;
}

interface MoviesResponse {
	success?: boolean;
	data?: Movie[];
	message?: string;
}

function normalizeImageUrl(url: string | null | undefined) {
	if (!url) return undefined;

	try {
		const imageUrl = new URL(url);
		imageUrl.pathname = imageUrl.pathname
			.split("/")
			.map((part) => encodeURIComponent(decodeURIComponent(part)))
			.join("/");
		return imageUrl.toString();
	} catch {
		return undefined;
	}
}

export default function PeliculasPage() {
	const [movies, setMovies] = useState<Movie[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		const loadMovies = async () => {
			try {
				const apiUrl = "/api/backend";
				const response = await fetch(`${apiUrl}/cliente/peliculas?page=0&size=100`);
				const result = await response.json() as MoviesResponse;

				if (!response.ok || !result.success) {
					throw new Error(result.message || "No se pudieron cargar las películas");
				}

				setMovies(result.data || []);
			} catch (loadError) {
				console.error("Error cargando películas:", loadError);
				setError("No se pudieron cargar las películas. Inténtalo de nuevo más tarde.");
			} finally {
				setLoading(false);
			}
		};

		loadMovies();
	}, []);

	if (loading) {
		return (
			<div className="flex min-h-[60vh] items-center justify-center">
				<div className="flex flex-col items-center gap-4">
					<div className="h-12 w-12 animate-spin rounded-full border-4 border-yt-blue border-t-transparent" />
					<p className="text-sm text-text-secondary">Cargando películas...</p>
				</div>
			</div>
		);
	}

	if (error) {
		return <div className="flex min-h-[40vh] items-center justify-center px-4 text-center text-red-400">{error}</div>;
	}

	return (
		<div className="pb-8">
			<header className="border-b border-border px-4 py-6 sm:px-6 sm:py-8">
				<div className="mx-auto flex max-w-[1440px] items-center gap-3">
					<div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-600/10 text-red-500">
						<Film size={24} />
					</div>
					<div>
						<h1 className="text-xl font-semibold sm:text-2xl">Películas</h1>
						<p className="mt-1 text-sm text-text-secondary">Explora películas disponibles para ver.</p>
					</div>
				</div>
			</header>

			<div className="mx-auto max-w-[1440px] px-3 py-6 sm:px-4 sm:py-8">
				{movies.length === 0 ? (
					<div className="flex flex-col items-center justify-center py-16 text-center text-text-secondary">
						<Film size={38} className="mb-3 opacity-60" />
						<p>No hay películas disponibles.</p>
					</div>
				) : (
					<div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5">
						{movies.map((movie) => (
							<Link href={`/peliculas/${movie.id}`} key={movie.id} className="group min-w-0">
								<div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-surface">
									<Image
										src={normalizeImageUrl(movie.posters?.[0]?.url) || "/placeholder-thumbnail.svg"}
										alt={movie.title}
										fill
										sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
										className="object-cover transition-transform duration-200 group-hover:scale-105"
									/>
									{movie.mediaStatus && (
										<span className="absolute bottom-2 left-2 rounded bg-black/80 px-2 py-1 text-[10px] font-medium uppercase text-white">
											{movie.mediaStatus}
										</span>
									)}
								</div>
								<h2 className="mt-2 line-clamp-2 text-sm font-medium leading-snug group-hover:text-foreground">{movie.title}</h2>
							</Link>
						))}
					</div>
				)}
			</div>
		</div>
	);
}
