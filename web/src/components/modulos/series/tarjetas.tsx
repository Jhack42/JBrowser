import Image from "next/image";
import Link from "next/link";
import type { SeriesItem } from "./normal";

interface TarjetasSeriesProps {
	series: SeriesItem[];
	columns: 1 | 2 | 3 | 4;
	imageUrl: (url: string | null | undefined) => string | undefined;
}

const columnClasses: Record<TarjetasSeriesProps["columns"], string> = {
	1: "grid-cols-1",
	2: "grid-cols-1 sm:grid-cols-2",
	3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
	4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
};

export default function TarjetasSeries({ series, columns, imageUrl }: TarjetasSeriesProps) {
	return (
		<div className={`grid gap-4 ${columnClasses[columns]}`}>
			{series.map((item) => (
				<Link key={item.id} href={`/series/${item.id}`} className="group overflow-hidden rounded-xl border border-border bg-surface/60 transition-colors hover:border-red-500/60 hover:bg-surface">
					<div className="relative aspect-video overflow-hidden bg-surface-hover">
						<Image src={imageUrl(item.backdropUrl || item.thumbnailUrl) || "/placeholder-thumbnail.svg"} alt={item.title} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="object-cover transition-transform duration-200 group-hover:scale-105" />
					</div>
					<div className="p-4">
						<div className="flex items-start justify-between gap-3">
							<h2 className="line-clamp-2 text-sm font-semibold leading-snug">{item.title}</h2>
							{item.status && <span className="shrink-0 rounded bg-red-600/90 px-2 py-1 text-[10px] font-medium uppercase text-white">{item.status}</span>}
						</div>
						<p className="mt-3 text-xs text-text-secondary">{item.totalSeasons || 0} {item.totalSeasons === 1 ? "temporada" : "temporadas"} · {item.totalEpisodes || 0} episodios{item.year ? ` · ${item.year}` : ""}</p>
					</div>
				</Link>
			))}
		</div>
	);
}
