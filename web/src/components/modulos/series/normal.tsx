import Image from "next/image";
import Link from "next/link";

export interface SeriesItem {
	id: number;
	title: string;
	year?: number | null;
	status?: string | null;
	totalSeasons?: number | null;
	totalEpisodes?: number | null;
	thumbnailUrl?: string | null;
	backdropUrl?: string | null;
}

interface NormalSeriesProps {
	series: SeriesItem[];
	imageUrl: (url: string | null | undefined) => string | undefined;
}

export default function NormalSeries({ series, imageUrl }: NormalSeriesProps) {
	return (
		<div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5">
			{series.map((item) => (
				<Link key={item.id} href={`/series/${item.id}`} className="group min-w-0">
					<div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-surface">
						<Image src={imageUrl(item.thumbnailUrl || item.backdropUrl) || "/placeholder-thumbnail.svg"} alt={item.title} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw" className="object-cover transition-transform duration-200 group-hover:scale-105" />
						{item.status && <span className="absolute bottom-2 left-2 rounded bg-black/80 px-2 py-1 text-[10px] font-medium uppercase text-white">{item.status}</span>}
					</div>
					<h2 className="mt-2 line-clamp-2 text-sm font-medium leading-snug">{item.title}</h2>
					<p className="mt-1 text-xs text-text-secondary">{item.totalSeasons || 0} {item.totalSeasons === 1 ? "temporada" : "temporadas"} · {item.totalEpisodes || 0} episodios{item.year ? ` · ${item.year}` : ""}</p>
				</Link>
			))}
		</div>
	);
}
