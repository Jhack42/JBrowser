"use client";

import VideoCardWithPreviewShorts from "@/components/VideoCardWithPreviewshorts";

interface WatchShort {
	id: string;
	title: string;
	thumbnail: string | null;
	duration: string;
	durationSeconds: number;
	views: string;
	uploadedAt: string;
	progressMs?: number;
	progressDurationMs?: number;
	progressCompleted?: boolean;
	plataforma?: {
		id: number;
		nombre: string;
		urlImg: string | null;
	} | null;
	channel: {
		id: string;
		name: string;
		avatar: string | null;
		verified: boolean;
	};
}

interface ContenedorShortsProps {
	videos: WatchShort[];
}

export default function ContenedorShorts({ videos }: ContenedorShortsProps) {
	if (videos.length === 0) return null;

	return (
		<section className="mt-3 sm:mt-4 md:mt-6">
			<div className="mb-2 flex items-center gap-2 px-2 sm:mb-3 sm:px-4 md:mb-4">
				<div className="h-4 w-1 rounded-full bg-red-600 sm:h-5" />
				<h2 className="text-base font-semibold sm:text-lg md:text-xl">Shorts</h2>
			</div>
			<div className="relative -mx-3 sm:mx-0">
				<div className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 pb-3 scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-transparent sm:gap-2.5 sm:px-4 sm:pb-4 md:gap-3">
					{videos.map((video) => (
						<div key={video.id} className="relative w-[140px] shrink-0 snap-start xs:w-[150px] sm:w-[165px] md:w-[180px]">
							<VideoCardWithPreviewShorts video={video} />
						</div>
					))}
				</div>
			</div>
		</section>
	);
}