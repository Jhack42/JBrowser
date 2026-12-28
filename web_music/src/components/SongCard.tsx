"use client";

import Image from "next/image";
import { Play } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import type { Song } from "@/lib/data";

interface SongCardProps {
	song: Song;
	allSongs: Song[];
}

export default function SongCard({ song, allSongs }: SongCardProps) {
	const { playSong, setQueue, currentSong, isPlaying } = usePlayer();
	const isActive = currentSong?.id === song.id;

	const handlePlay = () => {
		setQueue(allSongs);
		playSong(song);
	};

	return (
		<button
			onClick={handlePlay}
			className="group flex flex-col gap-2 p-3 rounded-lg hover:bg-[var(--bg-hover)] transition-colors text-left w-full"
		>
			<div className="relative aspect-square w-full rounded-lg overflow-hidden bg-[var(--bg-tertiary)]">
				<Image
					src={song.cover}
					alt={song.title}
					fill
					className="object-cover"
					unoptimized
				/>
				<div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
					<div className="w-12 h-12 bg-white/90 rounded-full flex items-center justify-center">
						<Play size={24} className="text-black ml-1" fill="currentColor" />
					</div>
				</div>
				{isActive && isPlaying && (
					<div className="absolute bottom-2 right-2 flex items-end gap-0.5">
						<span className="w-1 bg-white rounded-full animate-pulse" style={{ height: "12px", animationDelay: "0ms" }} />
						<span className="w-1 bg-white rounded-full animate-pulse" style={{ height: "16px", animationDelay: "150ms" }} />
						<span className="w-1 bg-white rounded-full animate-pulse" style={{ height: "10px", animationDelay: "300ms" }} />
					</div>
				)}
			</div>
			<div className="min-w-0">
				<p className={`text-sm font-medium truncate ${isActive ? "text-white" : "text-[var(--text-primary)]"}`}>
					{song.title}
				</p>
				<p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{song.artist}</p>
			</div>
		</button>
	);
}
