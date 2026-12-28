"use client";

import Image from "next/image";
import Link from "next/link";
import { ListMusic, Trash2 } from "lucide-react";
import type { MusicPlaylist } from "@/lib/playlist-service";
import { normalizeMinioUrl } from "@/lib/config";

interface PlaylistCardProps {
	playlist: MusicPlaylist;
	onDelete?: (playlist: MusicPlaylist) => void;
	deleting?: boolean;
}

export default function PlaylistCard({ playlist, onDelete, deleting = false }: PlaylistCardProps) {
	const content = (
		<>
			<div className="relative aspect-video w-full overflow-hidden rounded-lg bg-[var(--bg-tertiary)]">
				{playlist.thumbnailUrl ? (
					<Image
						src={normalizeMinioUrl(playlist.thumbnailUrl) ?? playlist.thumbnailUrl}
						alt=""
						fill
						sizes="(max-width: 640px) 100vw, 320px"
						unoptimized
						className="object-cover transition-transform group-hover:scale-105"
					/>
				) : (
					<div className="flex h-full items-center justify-center text-[var(--text-tertiary)]">
						<ListMusic size={32} />
					</div>
				)}
				<div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35">
					<ListMusic size={28} className="text-white opacity-0 transition-opacity group-hover:opacity-100" />
				</div>
				<span className="absolute bottom-2 right-2 rounded bg-black/80 px-2 py-1 text-xs">
					{playlist.totalVideos} videos
				</span>
			</div>
			<div className="min-w-0">
				<p className="truncate text-sm font-medium">{playlist.nombre}</p>
				<p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
					{playlist.descripcion || "Playlist"}
				</p>
			</div>
		</>
	);

	return (
		<article className="group relative min-w-0 rounded-lg p-2 transition-colors hover:bg-[var(--bg-hover)]">
			<Link
				href={`/playlist?list=${encodeURIComponent(playlist.slug)}`}
				className="flex flex-col gap-2 text-left"
			>
				{content}
			</Link>
			{onDelete && (
				<button
					type="button"
					onClick={() => onDelete(playlist)}
					disabled={deleting}
					aria-label={`Eliminar playlist ${playlist.nombre}`}
					className="absolute right-3 top-3 rounded-full bg-black/70 p-2 text-white opacity-0 transition-opacity hover:bg-red-700 group-hover:opacity-100 focus:opacity-100 disabled:opacity-50"
				>
					<Trash2 size={16} />
				</button>
			)}
		</article>
	);
}
