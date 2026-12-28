import Image from "next/image";
import Link from "next/link";
import { Calendar, CheckCircle2, Clock3, Film } from "lucide-react";

export interface Episode {
	id: number;
	episodeNumber: number;
	title: string;
	description?: string | null;
	duration?: number | null;
	airDate?: string | null;
	thumbnailUrl?: string | null;
	playable?: boolean;
	hlsManifestUrl?: string | null;
	storedInLocal?: boolean;
	availableFormats?: Array<{ format: string; storageProvider: string; availability: string }>;
}

export interface Season {
	id: number;
	seasonNumber: number;
	title: string;
	description?: string | null;
	year?: number | null;
	totalEpisodes?: number | null;
	episodes: Episode[];
}

export interface EpisodeListProps {
	id: string;
	season: Season;
	imageUrl: (url: string | null | undefined) => string | undefined;
}

export function formatDuration(seconds: number | null | undefined) {
	if (!seconds) return null;
	const minutes = Math.floor(seconds / 60);
	return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export function formatDate(date: string | null | undefined) {
	if (!date) return null;
	return new Date(date).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
}

export function episodeIsPlayable(episode: Episode) {
	const hasLocalMp4 = episode.availableFormats?.some((item) =>
		item.format.toUpperCase() === "MP4" &&
		item.storageProvider.toUpperCase() === "LOCAL" &&
		item.availability.toUpperCase() === "AVAILABLE"
	);

	return Boolean(episode.playable || episode.hlsManifestUrl || episode.storedInLocal || hasLocalMp4);
}

export default function NormalEpisodes({ id, season, imageUrl }: EpisodeListProps) {
	return (
		<div className="space-y-2">
			{season.episodes.map((episode) => {
				const playable = episodeIsPlayable(episode);
				const content = <>
					<div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg bg-surface-hover">
						{episode.thumbnailUrl ? <Image src={imageUrl(episode.thumbnailUrl) || "/placeholder-thumbnail.svg"} alt="" fill sizes="128px" className="object-cover" /> : <div className="flex h-full items-center justify-center"><Film size={20} className="text-text-secondary" /></div>}
					</div>
					<div className="min-w-0 flex-1">
						<p className="text-xs font-medium text-red-500">Episodio {episode.episodeNumber}</p>
						<h3 className="mt-1 line-clamp-2 text-sm font-medium">{episode.title}</h3>
						{episode.description && <p className="mt-1 line-clamp-2 text-xs text-text-secondary">{episode.description}</p>}
						<div className="mt-2 flex flex-wrap gap-3 text-xs text-text-secondary">
							{formatDuration(episode.duration) && <span className="inline-flex items-center gap-1"><Clock3 size={13} /> {formatDuration(episode.duration)}</span>}
							{formatDate(episode.airDate) && <span className="inline-flex items-center gap-1"><Calendar size={13} /> {formatDate(episode.airDate)}</span>}
							{playable && <span className="inline-flex items-center gap-1 text-green-400"><CheckCircle2 size={13} /> Disponible</span>}
						</div>
					</div>
				</>;
				const className = `flex w-full gap-3 rounded-xl border p-3 ${playable ? "border-border bg-surface/40 transition-colors hover:border-red-500/60 hover:bg-surface-hover" : "border-border/60 bg-surface/20 opacity-60"}`;
				return playable ? <Link key={episode.id} href={`/watch/serie/${id}/${season.seasonNumber}/${episode.episodeNumber}`} className={className} aria-label={`Reproducir episodio ${episode.episodeNumber}: ${episode.title}`}>{content}</Link> : <article key={episode.id} className={className}>{content}</article>;
			})}
		</div>
	);
}
