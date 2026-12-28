"use client";

import { useState } from "react";
import { Search, Cast, Bell, Menu, Music2 } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import AccountMenu from "@/components/AccountMenu";

export default function Header({ onOpenLogin }: { onOpenLogin: () => void }) {
	const [searchQuery, setSearchQuery] = useState("");
	const { setSidebarOpen } = usePlayer();

	return (
		<header className="app-header h-14 sm:h-16 flex items-center justify-between px-3 sm:px-6 bg-[var(--bg-secondary)] border-b border-[var(--border-color)] shrink-0 gap-2 sm:gap-4">
			{/* Left: Hamburger + Logo (mobile) */}
			<div className="flex items-center gap-2 shrink-0">
				<button
					onClick={() => setSidebarOpen(true)}
					className="p-2 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-white transition-colors lg:hidden"
				>
					<Menu size={22} />
				</button>
				{/* Mobile logo */}
				<div className="flex items-center gap-1.5 lg:hidden">
					<div className="w-7 h-7 bg-[var(--accent)] rounded-full flex items-center justify-center">
						<Music2 size={14} className="text-white" />
					</div>
					<span className="text-base font-bold hidden sm:inline">Music</span>
				</div>
			</div>

			{/* Search */}
			<div className="flex-1 max-w-xl">
				<div className="relative">
					<Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
					<input
						type="text"
						placeholder="Buscar canciones, artistas, álbumes..."
						value={searchQuery}
						onChange={(e) => setSearchQuery(e.target.value)}
						className="w-full bg-[var(--bg-tertiary)] border border-[var(--border-color)] rounded-full py-2 sm:py-2.5 pl-10 pr-4 text-sm text-white placeholder-[var(--text-tertiary)] outline-none focus:border-[var(--text-tertiary)] transition-colors"
					/>
				</div>
			</div>

			{/* Right actions */}
			<div className="flex items-center gap-1 sm:gap-2 shrink-0">
				<button className="hidden sm:flex p-2 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-white transition-colors">
					<Cast size={20} />
				</button>
				<button className="hidden sm:flex p-2 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-white transition-colors relative">
					<Bell size={20} />
					<span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[var(--accent)] rounded-full" />
				</button>
				<AccountMenu onOpenLogin={onOpenLogin} />
			</div>
		</header>
	);
}
