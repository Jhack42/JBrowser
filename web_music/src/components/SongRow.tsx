"use client";

import Image from "next/image";
import { Play, Pause, MoreHorizontal } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import type { Song } from "@/lib/data";

interface SongRowProps {
	song: Song;
	index: number;
	allSongs: Song[];
}

export default function SongRow({ song, index, allSongs }: SongRowProps) {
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
			className={`group flex items-center gap-2 sm:gap-4 px-2 sm:px-4 py-2 sm:py-2.5 rounded-lg cursor-pointer transition-colors ${
				isActive ? "bg-[var(--bg-hover)]" : "hover:bg-[var(--bg-hover)]"
			}`}
		>
			{/* Index / Play icon */}
			<div className="w-6 sm:w-8 text-center shrink-0">
				<span className={`text-xs sm:text-sm group-hover:hidden ${isActive ? "text-white font-medium" : "text-[var(--text-tertiary)]"}`}>
					{index + 1}
				</span>
				<span className="hidden group-hover:block text-white">
					{isActive && isPlaying ? <Pause size={14} fill="currentColor" className="mx-auto" /> : <Play size={14} fill="currentColor" className="mx-auto" />}
				</span>
			</div>

			{/* Cover */}
			<div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded overflow-hidden shrink-0 bg-[var(--bg-tertiary)]">
				<Image src={song.cover} alt={song.title} fill className="object-cover" unoptimized />
			</div>

			{/* Title & Artist */}
			<div className="flex-1 min-w-0">
				<p className={`text-xs sm:text-sm font-medium truncate ${isActive ? "text-white" : ""}`}>{song.title}</p>
				<p className="text-[10px] sm:text-xs text-[var(--text-secondary)] truncate">{song.artist}</p>
			</div>

			{/* Album */}
			<p className="text-sm text-[var(--text-secondary)] truncate w-40 hidden lg:block">{song.album}</p>

			{/* Duration */}
			<span className="text-xs sm:text-sm text-[var(--text-tertiary)] tabular-nums w-10 sm:w-12 text-right">{song.duration}</span>

			{/* More */}
			<button
				onClick={(e) => e.stopPropagation()}
				className="opacity-0 group-hover:opacity-100 text-[var(--text-tertiary)] hover:text-white transition-all hidden sm:block"
			>
				<MoreHorizontal size={18} />
			</button>
		</div>
	);
}
