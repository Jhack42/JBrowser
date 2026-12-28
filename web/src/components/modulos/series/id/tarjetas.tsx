import Image from "next/image";
import Link from "next/link";
import { Calendar, CheckCircle2, Clock3, Film } from "lucide-react";
import { episodeIsPlayable, formatDate, formatDuration, type EpisodeListProps } from "./normal";

interface TarjetasEpisodesProps extends EpisodeListProps {
	columns: 1 | 2 | 3 | 4;
}

const columnClasses: Record<TarjetasEpisodesProps["columns"], string> = {
	1: "grid-cols-1",
	2: "grid-cols-1 sm:grid-cols-2",
	3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
	4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
};

export default function TarjetasEpisodes({ id, season, imageUrl, columns }: TarjetasEpisodesProps) {
	return (
		<div className={`grid gap-4 ${columnClasses[columns]}`}>
			{season.episodes.map((episode) => {
				const playable = episodeIsPlayable(episode);
				const content = <>
					<div className="relative aspect-video overflow-hidden bg-surface-hover">
						{episode.thumbnailUrl ? <Image src={imageUrl(episode.thumbnailUrl) || "/placeholder-thumbnail.svg"} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" /> : <div className="flex h-full items-center justify-center"><Film size={28} className="text-text-secondary" /></div>}
						<span className="absolute left-2 top-2 rounded bg-black/80 px-2 py-1 text-[10px] font-medium text-white">Episodio {episode.episodeNumber}</span>
					</div>
					<div className="p-4">
						<h3 className="line-clamp-2 text-sm font-semibold">{episode.title}</h3>
						{episode.description && <p className="mt-2 line-clamp-2 text-xs text-text-secondary">{episode.description}</p>}
						<div className="mt-3 flex flex-wrap gap-3 text-xs text-text-secondary">
							{formatDuration(episode.duration) && <span className="inline-flex items-center gap-1"><Clock3 size={13} /> {formatDuration(episode.duration)}</span>}
							{formatDate(episode.airDate) && <span className="inline-flex items-center gap-1"><Calendar size={13} /> {formatDate(episode.airDate)}</span>}
							{playable && <span className="inline-flex items-center gap-1 text-green-400"><CheckCircle2 size={13} /> Disponible</span>}
						</div>
					</div>
				</>;
				const className = `overflow-hidden rounded-xl border ${playable ? "border-border bg-surface/40 transition-colors hover:border-red-500/60 hover:bg-surface-hover" : "border-border/60 bg-surface/20 opacity-60"}`;
				return playable ? <Link key={episode.id} href={`/watch/serie/${id}/${season.seasonNumber}/${episode.episodeNumber}`} className={className} aria-label={`Reproducir episodio ${episode.episodeNumber}: ${episode.title}`}>{content}</Link> : <article key={episode.id} className={className}>{content}</article>;
			})}
		</div>
	);
}
