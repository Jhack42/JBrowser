"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { LogOut, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { normalizeMinioUrl } from "@/lib/config";

function AccountAvatar({
	src,
	fallbackSrc,
	initials,
	size,
}: {
	src?: string;
	fallbackSrc?: string;
	initials: string;
	size: 36 | 44;
}) {
	const [failedUrl, setFailedUrl] = useState<string | null>(null);
	const imageSrc = src && failedUrl !== src
		? src
		: fallbackSrc && failedUrl !== fallbackSrc
			? fallbackSrc
			: undefined;

	if (imageSrc) {
		return (
			<Image
				src={imageSrc}
				alt=""
				width={size}
				height={size}
				unoptimized
				className="h-full w-full object-cover"
				onError={() => setFailedUrl(imageSrc)}
			/>
		);
	}

	return initials || <User size={size === 36 ? 17 : 20} />;
}

export default function AccountMenu({ onOpenLogin }: { onOpenLogin: () => void }) {
	const { isLoggedIn, isLoading, user, logout } = useAuth();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const menuRef = useRef<HTMLDivElement>(null);
	const avatarUrl = user?.picture?.trim();
	const displayName = [user?.nombre, user?.apellido].filter(Boolean).join(" ").trim()
		|| user?.nombreUsuario
		|| user?.correo
		|| "";
	const initials = displayName.charAt(0).toUpperCase();
	const profileImageUrl = normalizeMinioUrl(avatarUrl) ?? avatarUrl;
	const fallbackAvatarUrl = displayName
		? `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=6366f1`
		: undefined;

	useEffect(() => {
		const closeOnOutsideClick = (event: MouseEvent) => {
			if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
				setOpen(false);
			}
		};
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpen(false);
		};

		document.addEventListener("mousedown", closeOnOutsideClick);
		document.addEventListener("keydown", closeOnEscape);
		return () => {
			document.removeEventListener("mousedown", closeOnOutsideClick);
			document.removeEventListener("keydown", closeOnEscape);
		};
	}, []);

	async function handleLogout() {
		setOpen(false);
		try {
			await logout();
		} catch (error) {
			console.error("Error cerrando sesión:", error);
		}
		router.replace("/");
	}

	if (isLoading) {
		return <span aria-hidden="true" className="h-9 w-9 animate-pulse rounded-full bg-[var(--bg-tertiary)]" />;
	}

	if (!isLoggedIn || !user) {
		return (
			<button
				type="button"
				onClick={onOpenLogin}
				aria-label="Iniciar sesión"
				title="Iniciar sesión"
				className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-600 text-white transition-opacity hover:opacity-90"
			>
				<User size={17} />
			</button>
		);
	}

	return (
		<div className="relative" ref={menuRef}>
			<button
				type="button"
				onClick={() => setOpen((current) => !current)}
				aria-label={`Cuenta de ${displayName}`}
				aria-haspopup="menu"
				aria-expanded={open}
				className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-purple-600 text-sm font-semibold text-white ring-1 ring-white/15"
			>
				<AccountAvatar
					key={`${profileImageUrl ?? ""}:${fallbackAvatarUrl ?? ""}`}
					src={profileImageUrl}
					fallbackSrc={fallbackAvatarUrl}
					initials={initials}
					size={36}
				/>
			</button>

			{open && (
				<div
					role="menu"
					className="absolute right-0 top-11 z-[100] w-[min(90vw,300px)] overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] text-white shadow-2xl"
				>
					<div role="none" className="flex items-center gap-3 border-b border-[var(--border-color)] px-4 py-4">
						<div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-600 text-base font-semibold">
							<AccountAvatar
								key={`${profileImageUrl ?? ""}:${fallbackAvatarUrl ?? ""}`}
								src={profileImageUrl}
								fallbackSrc={fallbackAvatarUrl}
								initials={initials}
								size={44}
							/>
						</div>
						<div className="min-w-0">
							<p className="truncate text-sm font-semibold">{displayName}</p>
							<p className="truncate text-xs text-[var(--text-secondary)]">{user.correo}</p>
						</div>
					</div>

					<button
						type="button"
						role="menuitem"
						onClick={() => void handleLogout()}
						className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-[var(--bg-hover)]"
					>
						<LogOut size={18} className="text-[var(--text-secondary)]" />
						Cerrar sesión
					</button>
				</div>
			)}
		</div>
	);
}
