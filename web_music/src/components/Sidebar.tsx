"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
	Home,
	Compass,
	Library,
	Music2,
	ListMusic,
	Clock3,
	Heart,
	Download,
	ChevronDown,
	ChevronRight,
	Plus,
	X,
	LoaderCircle,
	Volume2,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import {
	createPlaylist,
	getMyPlaylists,
	type MusicPlaylist,
} from "@/lib/playlist-service";

const mainNav = [
	{ icon: Home, label: "Principal", href: "/" },
	{ icon: Compass, label: "Explorar", href: "/explore" },
	{ icon: Library, label: "Biblioteca", href: "/playlist?list=LM" },
];

const libraryNav = [
	{ icon: Clock3, label: "Historial", href: "/history" },
	{ icon: Download, label: "Descargas", href: "/downloads" },
];

export default function Sidebar() {
	const pathname = usePathname();
	const [showPlaylists, setShowPlaylists] = useState(true);
	const [playlists, setPlaylists] = useState<MusicPlaylist[]>([]);
	const [channelId, setChannelId] = useState<number | null>(null);
	const [loadingPlaylists, setLoadingPlaylists] = useState(true);
	const [playlistsUserId, setPlaylistsUserId] = useState<number | null>(null);
	const [playlistError, setPlaylistError] = useState<string | null>(null);
	const [showCreateForm, setShowCreateForm] = useState(false);
	const [newPlaylistName, setNewPlaylistName] = useState("");
	const [creatingPlaylist, setCreatingPlaylist] = useState(false);
	const {
		sidebarOpen,
		setSidebarOpen,
		likedVideos,
		currentVideo,
		isPlaying,
		videoQueue,
		videoQueuePlaylistSlug,
	} = usePlayer();
	const { user, isLoggedIn, isLoading: isAuthLoading } = useAuth();
	const playingPlaylistSlug = isPlaying
		&& currentVideo
		&& videoQueue.some((video) => video.id === currentVideo.id)
		? videoQueuePlaylistSlug === "liked" ? "LM" : videoQueuePlaylistSlug
		: null;
	const isPlaylistLoading = isAuthLoading || (isLoggedIn
		&& (loadingPlaylists || playlistsUserId !== (user?.id ?? null)));

	async function loadPlaylists() {
		if (!isLoggedIn) return;
		try {
			setLoadingPlaylists(true);
			setPlaylistError(null);
			const result = await getMyPlaylists();
			setChannelId(result.channelId);
			setPlaylists(result.playlists);
			setPlaylistsUserId(user?.id ?? null);
		} catch (error) {
			console.error("Error cargando playlists:", error);
			setPlaylistError(error instanceof Error ? error.message : "No se pudieron cargar las playlists.");
			setPlaylistsUserId(user?.id ?? null);
		} finally {
			setLoadingPlaylists(false);
		}
	}

	useEffect(() => {
		let active = true;
		if (isAuthLoading || !isLoggedIn || !user) {
			return () => {
				active = false;
			};
		}

		getMyPlaylists()
			.then((result) => {
				if (!active) return;
				setChannelId(result.channelId);
				setPlaylists(result.playlists);
				setPlaylistError(null);
				setPlaylistsUserId(user.id);
			})
			.catch((error: unknown) => {
				if (!active) return;
				console.error("Error cargando playlists:", error);
				setPlaylistError(error instanceof Error ? error.message : "No se pudieron cargar las playlists.");
				setPlaylistsUserId(user.id);
			})
			.finally(() => {
				if (active) setLoadingPlaylists(false);
			});
		return () => {
			active = false;
		};
	}, [isAuthLoading, isLoggedIn, user]);

	async function handleCreatePlaylist(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const nombre = newPlaylistName.trim();
		if (!channelId || !nombre) return;

		try {
			setCreatingPlaylist(true);
			await createPlaylist(channelId, nombre, "");
			setNewPlaylistName("");
			setShowCreateForm(false);
			await loadPlaylists();
		} catch (error) {
			console.error("Error creando playlist:", error);
			setPlaylistError(error instanceof Error ? error.message : "No se pudo crear la playlist.");
		} finally {
			setCreatingPlaylist(false);
		}
	}

	return (
		<>
			{/* Overlay for mobile */}
			{sidebarOpen && (
				<div
					className="fixed inset-0 bg-black/60 z-40 lg:hidden"
					onClick={() => setSidebarOpen(false)}
				/>
			)}

			<aside
				className={`
				app-sidebar
				fixed top-0 left-0 h-full z-50 bg-[var(--bg-secondary)] border-r border-[var(--border-color)] flex flex-col overflow-hidden
				w-[min(85vw,var(--sidebar-width))] min-w-[min(85vw,var(--sidebar-width))]
				transition-transform duration-300 ease-in-out
				lg:static lg:translate-x-0
				${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
				`}
			>
				{/* Logo + close */}
				<div className="flex items-center justify-between px-4 py-4">
					<Link href="/" onClick={() => setSidebarOpen(false)} className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white">
						<div className="w-8 h-8 bg-[var(--accent)] rounded-full flex items-center justify-center">
							<Music2 size={18} className="text-white" />
						</div>
						<span className="text-lg font-bold tracking-tight">Music</span>
					</Link>
					<button
						onClick={() => setSidebarOpen(false)}
						className="p-1.5 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] lg:hidden"
					>
						<X size={20} />
					</button>
				</div>

				{/* Navigation */}
				<nav className="flex-1 overflow-y-auto px-3 pb-4">
					{/* Main */}
					<ul className="space-y-0.5 mb-4">
						{mainNav.map((item) => (
							<li key={item.label}>
								<Link
									href={item.href}
									onClick={() => setSidebarOpen(false)}
									className={`w-full flex items-center gap-4 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
										(item.href.startsWith("/playlist?") ? pathname === "/playlist" : pathname === item.href)
											? "bg-[var(--bg-hover)] text-white"
											: "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white"
									}`}
								>
									<item.icon size={20} />
									{item.label}
								</Link>
							</li>
						))}
					</ul>

					<div className="h-px bg-[var(--border-color)] mx-3 mb-4" />

					{isLoggedIn && (
						<>
							{/* New playlist */}
							<button
								onClick={() => setShowCreateForm((open) => !open)}
								className="w-full flex items-center gap-3 px-3 py-2.5 mb-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white transition-colors"
							>
								<Plus size={20} />
								Nueva playlist
							</button>
							{showCreateForm && (
								<form onSubmit={handleCreatePlaylist} className="mb-3 space-y-2 px-2">
									<input
										autoFocus
										maxLength={150}
										required
										value={newPlaylistName}
										onChange={(event) => setNewPlaylistName(event.target.value)}
										placeholder="Nombre de playlist"
										aria-label="Nombre de playlist"
										className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-sm outline-none focus:border-[var(--text-secondary)]"
									/>
									<button
										type="submit"
										disabled={creatingPlaylist || !channelId || !newPlaylistName.trim()}
										className="w-full rounded-md bg-white px-3 py-2 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50"
									>
										{creatingPlaylist ? "Creando..." : "Crear playlist"}
									</button>
								</form>
							)}
							<div className="h-px bg-[var(--border-color)] mx-3 mb-4" />
						</>
					)}

					<ul className="mb-4 space-y-0.5">
						{libraryNav
							.filter((item) => item.href !== "/history" || isLoggedIn)
							.map((item) => (
								<li key={item.href}>
									<Link
										href={item.href}
										onClick={() => setSidebarOpen(false)}
										className={`flex w-full items-center gap-4 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
											pathname === item.href
												? "bg-[var(--bg-hover)] text-white"
												: "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white"
										}`}
									>
										<item.icon size={20} />
										{item.label}
									</Link>
								</li>
							))}
					</ul>

					{/* Playlists */}
					{isLoggedIn && (
						<div>
							<button
								onClick={() => setShowPlaylists(!showPlaylists)}
								className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] transition-colors"
							>
								Playlists
								{showPlaylists ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
							</button>
							{showPlaylists && (
								<>
									<ul className="space-y-0.5 mt-1">
										<li>
											<Link
												href="/playlist?list=LM"
												onClick={() => setSidebarOpen(false)}
												aria-current={pathname === "/playlist" ? "page" : undefined}
												className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
													pathname === "/playlist"
														? "bg-[var(--bg-hover)] text-white"
														: "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white"
												}`}
											>
												<Heart size={16} fill="currentColor" className="shrink-0 text-rose-300" />
												<span className="min-w-0">
													<span className="block truncate text-sm font-medium">Música que te gustó</span>
													<span className="mt-0.5 block truncate text-[11px] text-[var(--text-tertiary)]">
														Playlist autogenerada · {likedVideos.length} videos
													</span>
												</span>
												{playingPlaylistSlug === "LM" && (
													<Volume2 size={16} aria-label="Reproduciéndose" className="ml-auto shrink-0 animate-pulse text-white" />
												)}
											</Link>
										</li>
										{isPlaylistLoading ? (
											<li className="flex items-center gap-2 px-3 py-2 text-xs text-[var(--text-tertiary)]">
												<LoaderCircle size={14} className="animate-spin" />
												Cargando playlists...
											</li>
										) : playlistError ? (
											<li className="px-3 py-2 text-xs text-red-300">{playlistError}</li>
										) : playlists.length === 0 ? (
											<li className="px-3 py-2 text-xs text-[var(--text-tertiary)]">
												{channelId ? "Aún no tienes playlists." : "No hay un canal seleccionado."}
											</li>
										) : playlists.map((playlist) => (
											<li key={playlist.id}>
												<Link
													href={`/playlist?list=${encodeURIComponent(playlist.slug)}`}
													onClick={() => setSidebarOpen(false)}
													title={playlist.nombre}
													className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-white"
												>
													<ListMusic size={16} className="shrink-0" />
													<span className="truncate">{playlist.nombre}</span>
													{playingPlaylistSlug === playlist.slug && (
														<Volume2 size={16} aria-label="Reproduciéndose" className="ml-auto shrink-0 animate-pulse text-white" />
													)}
												</Link>
											</li>
										))}
									</ul>
									{playlistError && (
										<button onClick={() => void loadPlaylists()} className="ml-3 mt-2 text-xs text-[var(--text-secondary)] underline">
											Reintentar
										</button>
									)}
								</>
							)}
						</div>
					)}
				</nav>
			</aside>
		</>
	);
}
