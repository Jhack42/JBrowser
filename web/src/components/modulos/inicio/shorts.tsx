"use client";

import VideoCardWithPreviewShorts from "@/components/VideoCardWithPreviewshorts";
import { normalizeMinioUrl } from "@/lib/config";

interface InicioVideo {
	id: number;
	slug: string;
	titulo: string;
	durationSeconds: number;
	vistas: number;
	creadoEn: string;
	thumbnailUrl: string | null;
	plataforma?: { id: number; nombre: string; urlImg: string | null } | null;
	canal: {
		nombre: string;
		slug: string;
		verificado: boolean;
		avatarUrl: string | null;
	};
}

interface ShortsProps {
	videos: InicioVideo[];
	title?: string;
	layout?: "grid" | "carousel";
}

export default function Shorts({ videos, title = "Shorts", layout = "grid" }: ShortsProps) {
	const cards = videos.map((video) => (
		<div key={video.id} className="relative min-w-0">
			<VideoCardWithPreviewShorts
				video={{
					id: video.slug,
					title: video.titulo,
					thumbnail: normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl,
					duration: `${video.durationSeconds}s`,
					views: formatViews(video.vistas),
					uploadedAt: new Date(video.creadoEn).toLocaleDateString("es-ES"),
					plataforma: video.plataforma,
					channel: {
						id: video.canal.slug,
						name: video.canal.nombre,
						avatar: video.canal.avatarUrl,
						verified: video.canal.verificado,
					},
				}}
			/>
		</div>
	));

	if (layout === "carousel") {
		return (
			<section className="mt-3 sm:mt-4 md:mt-6">
				<div className="mb-2 flex items-center gap-2 px-2 sm:mb-3 sm:px-4 md:mb-4">
					<div className="h-4 w-1 rounded-full bg-red-600 sm:h-5" />
					<h2 className="text-base font-semibold sm:text-lg md:text-xl">{title}</h2>
				</div>
				<div className="relative -mx-2 sm:mx-0">
					<div className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-2 pb-3 scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-transparent sm:gap-2.5 sm:px-4 sm:pb-4 md:gap-3">
						{videos.map((video, index) => (
							<div key={video.id} className="w-[140px] shrink-0 snap-start xs:w-[150px] sm:w-[165px] md:w-[180px]">
								{cards[index]}
							</div>
						))}
					</div>
				</div>
			</section>
		);
	}

	return (
		<section className="px-3 py-5 sm:px-4 sm:py-6">
			<h1 className="mb-4 text-xl font-semibold">{title}</h1>
			{videos.length === 0 ? (
				<p className="py-12 text-center text-sm text-text-secondary">No hay Shorts disponibles.</p>
			) : (
				<div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
					{cards}
				</div>
			)}
		</section>
	);
}

function formatViews(views: number) {
	if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
	if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K`;
	return views.toString();
}
