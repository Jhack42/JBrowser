"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronDown, MoreHorizontal, Volume2 } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";

type Tab = "queue" | "lyrics" | "related";

export default function NowPlaying() {
	const {
		currentSong,
		queue,
		isExpanded,
		toggleExpanded,
		playSong,
		setQueue,
	} = usePlayer();

	const [activeTab, setActiveTab] = useState<Tab>("queue");

	if (!currentSong || !isExpanded) return null;

	return (
		<div className="absolute inset-0 z-40 bg-[var(--bg-primary)] flex flex-col animate-slideUp">
			{/* Top bar */}
			<div className="flex items-center justify-between px-4 py-3 shrink-0">
				<button
					onClick={toggleExpanded}
					className="p-2 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-white transition-colors"
				>
					<ChevronDown size={24} />
				</button>
				<div className="text-center min-w-0 flex-1 px-4">
					<p className="text-xs text-[var(--text-tertiary)] uppercase tracking-wider">Now Playing</p>
				</div>
				<button className="p-2 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-white transition-colors">
					<MoreHorizontal size={20} />
				</button>
			</div>

			{/* Main content */}
			<div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
				{/* Left: Album art */}
				<div className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12 min-h-0">
					<div className="relative w-full max-w-[min(100%,500px)] aspect-square rounded-lg overflow-hidden shadow-2xl">
						<Image
							src={currentSong.cover}
							alt={currentSong.title}
							fill
							className="object-cover"
							unoptimized
							priority
						/>
					</div>
				</div>

				{/* Right: Queue / Lyrics / Related */}
				<div className="w-full lg:w-[420px] xl:w-[480px] flex flex-col bg-[var(--bg-secondary)] lg:rounded-tl-xl overflow-hidden shrink-0 max-h-[40vh] lg:max-h-none">
					{/* Tabs */}
					<div className="flex border-b border-[var(--border-color)] shrink-0">
						{(["queue", "lyrics", "related"] as Tab[]).map((tab) => (
							<button
								key={tab}
								onClick={() => setActiveTab(tab)}
								className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider transition-colors ${
									activeTab === tab
										? "text-white border-b-2 border-white"
										: "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
								}`}
							>
								{tab === "queue" ? "A continuación" : tab === "lyrics" ? "Letra" : "Similares"}
							</button>
						))}
					</div>

					{/* Tab content */}
					<div className="flex-1 overflow-y-auto">
						{activeTab === "queue" && (
							<div className="p-3">
								<div className="flex items-center justify-between px-2 py-2 mb-2">
									<p className="text-xs text-[var(--text-tertiary)]">
										Reproduciendo desde <span className="text-white font-medium">cola</span>
									</p>
								</div>
								{queue.map((song, i) => {
									const isActive = song.id === currentSong.id;
									return (
										<button
											key={`${song.id}-${i}`}
											onClick={() => {
												setQueue(queue);
												playSong(song);
											}}
											className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg transition-colors text-left ${
												isActive ? "bg-[var(--bg-hover)]" : "hover:bg-[var(--bg-hover)]"
											}`}
										>
											{isActive ? (
												<div className="w-8 flex items-center justify-center shrink-0">
													<Volume2 size={16} className="text-white" />
												</div>
											) : (
												<div className="w-8 text-center text-xs text-[var(--text-tertiary)] shrink-0">
													{i + 1}
												</div>
											)}
											<div className="relative w-10 h-10 rounded overflow-hidden shrink-0 bg-[var(--bg-tertiary)]">
												<Image src={song.cover} alt={song.title} fill className="object-cover" unoptimized />
											</div>
											<div className="flex-1 min-w-0">
												<p className={`text-sm truncate ${isActive ? "text-white font-medium" : ""}`}>{song.title}</p>
												<p className="text-xs text-[var(--text-secondary)] truncate">{song.artist}</p>
											</div>
											<span className="text-xs text-[var(--text-tertiary)] tabular-nums shrink-0">{song.duration}</span>
										</button>
									);
								})}
							</div>
						)}
						{activeTab === "lyrics" && (
							<div className="p-6 text-center">
								<p className="text-[var(--text-tertiary)] text-sm">Letra no disponible para esta canción</p>
							</div>
						)}
						{activeTab === "related" && (
							<div className="p-6 text-center">
								<p className="text-[var(--text-tertiary)] text-sm">Canciones similares no disponibles</p>
							</div>
						)}
					</div>
				</div>
			</div>

		</div>
	);
}
