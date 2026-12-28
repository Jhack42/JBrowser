"use client";

import Image from "next/image";
import type { Artist } from "@/lib/data";

interface ArtistCardProps {
	artist: Artist;
}

export default function ArtistCard({ artist }: ArtistCardProps) {
	return (
		<button className="group flex flex-col items-center gap-3 p-3 rounded-lg hover:bg-[var(--bg-hover)] transition-colors w-full">
			<div className="relative w-full aspect-square rounded-full overflow-hidden bg-[var(--bg-tertiary)]">
				<Image
					src={artist.image}
					alt={artist.name}
					fill
					className="object-cover"
					unoptimized
				/>
			</div>
			<div className="text-center min-w-0 w-full">
				<p className="text-sm font-medium truncate">{artist.name}</p>
				<p className="text-xs text-[var(--text-tertiary)] mt-0.5">{artist.subscribers} subscribers</p>
			</div>
		</button>
	);
}
