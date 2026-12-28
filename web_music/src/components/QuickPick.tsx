"use client";

import Image from "next/image";
import { Play, Pause } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import type { Song } from "@/lib/data";

interface QuickPickProps {
	song: Song;
	allSongs: Song[];
}

export default function QuickPick({ song, allSongs }: QuickPickProps) {
	const { playSong, setQueue, currentSong, isPlaying, togglePlay } = usePlayer();
	const isActive = currentSong?.id === song.id;

	const handleClick = () => {
		if (isActive) {
			togglePlay();
		} else {
			setQueue(allSongs);
			playSong(song);
		}
	};

	return (
		<div
			onClick={handleClick}
			className={`group flex items-center gap-3 p-2 pr-4 rounded-md cursor-pointer transition-colors ${
				isActive ? "bg-[var(--bg-active)]" : "bg-[var(--bg-tertiary)] hover:bg-[var(--bg-hover)]"
			}`}
		>
			<div className="relative w-14 h-14 rounded overflow-hidden shrink-0 bg-[var(--bg-hover)]">
				<Image src={song.cover} alt={song.title} fill className="object-cover" unoptimized />
				<div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
					{isActive && isPlaying ? (
						<Pause size={18} className="text-white" fill="currentColor" />
					) : (
						<Play size={18} className="text-white ml-0.5" fill="currentColor" />
					)}
				</div>
			</div>
			<div className="min-w-0 flex-1">
				<p className="text-sm font-medium truncate">{song.title}</p>
				<p className="text-xs text-[var(--text-secondary)] truncate">{song.artist}</p>
			</div>
		</div>
	);
}
