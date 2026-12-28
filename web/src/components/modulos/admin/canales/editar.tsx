"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Image as ImageIcon, Loader2, Trash2, Upload, X } from "lucide-react";
import { adminCanalImageService, type CanalAsset } from "@/lib/canal-image-service";
import { sileo } from "@/lib/sileo";

interface EditableChannel {
	id: number;
	nombre: string;
	slug: string;
	avatarUrl: string | null;
	plataforma: { nombre: string; urlImg: string | null } | null;
}

interface EditarCanalProps {
	channel: EditableChannel;
	onClose: () => void;
	onUpdated: (avatarUrl: string | null) => void;
}

export default function EditarCanal({ channel, onClose, onUpdated }: EditarCanalProps) {
	const [avatars, setAvatars] = useState<CanalAsset[]>([]);
	const [loading, setLoading] = useState(true);
	const [uploading, setUploading] = useState(false);
	const [usingPlatformImage, setUsingPlatformImage] = useState(false);
	const [savingAssetId, setSavingAssetId] = useState<number | null>(null);
	const [isDragging, setIsDragging] = useState(false);
	const dragCounter = useRef(0);

	useEffect(() => {
		void loadAvatars();
	}, [channel.id]);

	const loadAvatars = async () => {
		try {
			setLoading(true);
			const response = await adminCanalImageService.getCanalAssets(channel.id);
			setAvatars((response.data || []).filter((asset) => asset.assetTypeCode === "AVATAR"));
		} catch (error) {
			sileo.error({ title: error instanceof Error ? error.message : "Error al cargar los avatares" });
		} finally {
			setLoading(false);
		}
	};

	const updateAvatarsLocally = (nextAvatars: CanalAsset[]) => {
		setAvatars(nextAvatars);
		onUpdated(nextAvatars.find((avatar) => avatar.isSelected)?.url || null);
	};

	const uploadFile = async (file: File) => {
		if (!file) return;
		if (!file.type.startsWith("image/")) {
			sileo.error({ title: "Selecciona un archivo de imagen válido" });
			return;
		}
		if (file.size > 5 * 1024 * 1024) {
			sileo.error({ title: "La imagen no debe superar 5 MB" });
			return;
		}

		let progressToastId: string | null = null;
		try {
			setUploading(true);
			progressToastId = sileo.info({ title: "Subiendo avatar", description: channel.nombre, duration: null });
			const response = await adminCanalImageService.uploadAvatar(channel.id, file);
			const newAvatar = response.data?.asset;
			if (!newAvatar) throw new Error("El backend no devolvió el avatar guardado");
			updateAvatarsLocally([newAvatar, ...avatars.map((avatar) => ({ ...avatar, isSelected: false }))]);
			if (progressToastId) sileo.dismiss(progressToastId);
			sileo.success({ title: "Avatar subido y seleccionado" });
		} catch (error) {
			if (progressToastId) sileo.dismiss(progressToastId);
			sileo.error({ title: error instanceof Error ? error.message : "Error al subir el avatar" });
		} finally {
			setUploading(false);
		}
	};

	const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (file) void uploadFile(file);
	};

	const handleUsePlatformImage = async () => {
		let progressToastId: string | null = null;
		try {
			setUsingPlatformImage(true);
			progressToastId = sileo.info({ title: "Registrando imagen de la plataforma", description: channel.plataforma?.nombre, duration: null });
			const result = await adminCanalImageService.usePlatformImageAsAvatar(channel.id);
			const newAvatar = result.data?.asset;
			if (!newAvatar) throw new Error("El backend no devolvió el avatar de la plataforma");
			updateAvatarsLocally([newAvatar, ...avatars.map((avatar) => ({ ...avatar, isSelected: false }))]);
			if (progressToastId) sileo.dismiss(progressToastId);
			sileo.success({ title: result.message || "Imagen de plataforma añadida a los avatares" });
		} catch (error) {
			if (progressToastId) sileo.dismiss(progressToastId);
			sileo.error({ title: error instanceof Error ? error.message : "Error al usar la imagen de la plataforma" });
		} finally {
			setUsingPlatformImage(false);
		}
	};

	const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
		event.preventDefault();
		dragCounter.current = 0;
		setIsDragging(false);
		const file = event.dataTransfer.files[0];
		if (file) void uploadFile(file);
	};

	const handleActivate = async (assetId: number) => {
		try {
			setSavingAssetId(assetId);
			const response = await adminCanalImageService.activateAsset(channel.id, assetId);
			const selectedAssetId = response.selectedAssetId ?? assetId;
			updateAvatarsLocally(avatars.map((avatar) => ({ ...avatar, isSelected: avatar.id === selectedAssetId })));
			sileo.success({ title: "Avatar seleccionado" });
		} catch (error) {
			sileo.error({ title: error instanceof Error ? error.message : "Error al seleccionar el avatar" });
		} finally {
			setSavingAssetId(null);
		}
	};

	const handleDelete = async (asset: CanalAsset) => {
		if (!confirm(`¿Eliminar el avatar "${asset.filename}"?`)) return;
		try {
			setSavingAssetId(asset.id);
			const response = await adminCanalImageService.deleteAsset(channel.id, asset.id);
			const remainingAvatars = avatars.filter((avatar) => avatar.id !== asset.id);
			const fallbackSelectedId = asset.isSelected ? remainingAvatars[0]?.id : remainingAvatars.find((avatar) => avatar.isSelected)?.id;
			const selectedAssetId = response.selectedAssetId ?? fallbackSelectedId;
			updateAvatarsLocally(remainingAvatars.map((avatar) => ({ ...avatar, isSelected: avatar.id === selectedAssetId })));
			sileo.success({ title: "Avatar eliminado" });
		} catch (error) {
			sileo.error({ title: error instanceof Error ? error.message : "Error al eliminar el avatar" });
		} finally {
			setSavingAssetId(null);
		}
	};

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6" onMouseDown={(event) => {
			if (event.target === event.currentTarget) onClose();
		}}>
			<section role="dialog" aria-modal="true" aria-labelledby="editar-canal-titulo" className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-border bg-studio-card shadow-2xl">
				<header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-studio-card px-5 py-4">
					<div className="flex min-w-0 items-center gap-3">
						{channel.avatarUrl ? (
							<img src={channel.avatarUrl} alt="Avatar actual" className="h-12 w-12 rounded-full object-cover" />
						) : (
							<div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 font-semibold text-white">{channel.nombre.charAt(0).toUpperCase()}</div>
						)}
						<div className="min-w-0">
							<h2 id="editar-canal-titulo" className="truncate text-lg font-semibold">Editar {channel.nombre}</h2>
							<p className="truncate text-sm text-text-secondary">{channel.slug}</p>
						</div>
					</div>
					<button type="button" onClick={onClose} aria-label="Cerrar editor" className="rounded p-2 text-text-secondary hover:bg-studio-input hover:text-foreground"><X size={18} /></button>
				</header>

				<div className="space-y-5 p-5">
					<div className="flex items-center gap-3 border-b border-border pb-4">
						{channel.plataforma?.urlImg ? (
							<img src={channel.plataforma.urlImg} alt={channel.plataforma.nombre} className="h-8 w-8 object-contain" />
						) : (
							<span className="flex h-8 w-8 items-center justify-center rounded bg-studio-input text-xs">{channel.plataforma?.nombre.charAt(0) || "?"}</span>
						)}
						<div>
							<p className="text-xs text-text-secondary">Plataforma relacionada</p>
							<p className="text-sm font-medium">{channel.plataforma?.nombre || "Sin plataforma asignada"}</p>
						</div>
					</div>

					<div className="flex flex-wrap items-center justify-between gap-3">
						<div>
							<h3 className="font-medium">Imagen del canal</h3>
							<p className="text-xs text-text-secondary">Sube varios avatares y elige cuál se muestra.</p>
						</div>
					</div>
					<div
						onDragEnter={(event) => {
							event.preventDefault();
							dragCounter.current += 1;
							setIsDragging(true);
						}}
						onDragOver={(event) => event.preventDefault()}
						onDragLeave={(event) => {
							event.preventDefault();
							dragCounter.current = Math.max(0, dragCounter.current - 1);
							if (dragCounter.current === 0) setIsDragging(false);
						}}
						onDrop={handleDrop}
						className={`flex min-h-32 flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-5 text-center transition-colors ${isDragging ? "border-blue-400 bg-blue-500/10" : "border-border bg-studio-input/40"} ${uploading ? "pointer-events-none opacity-60" : ""}`}
					>
						{uploading ? <Loader2 size={24} className="animate-spin text-blue-400" /> : <Upload size={24} className="text-text-secondary" />}
						<p className="text-sm">{isDragging ? "Suelta la imagen para subirla" : uploading ? "Subiendo imagen..." : "Arrastra una imagen aquí o"}</p>
						<label className="cursor-pointer text-sm font-medium text-blue-400 hover:text-blue-300">
							Selecciona un archivo
							<input type="file" accept="image/*" className="sr-only" disabled={uploading} onChange={handleUpload} />
						</label>
						<p className="text-xs text-text-secondary">Imágenes de hasta 5 MB</p>
					</div>
					{channel.plataforma?.urlImg && (
						<button
							type="button"
							disabled={usingPlatformImage || uploading}
							onClick={() => void handleUsePlatformImage()}
							className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-text-secondary transition-colors hover:border-blue-400 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
						>
							{usingPlatformImage ? <Loader2 size={16} className="animate-spin" /> : <ImageIcon size={16} />}
							<img src={channel.plataforma.urlImg} alt="" className="h-5 w-5 object-contain" />
							Usar imagen de la plataforma
						</button>
					)}

					{loading ? (
						<div className="flex justify-center py-10"><Loader2 size={24} className="animate-spin text-text-secondary" /></div>
					) : avatars.length === 0 ? (
						<p className="py-8 text-center text-sm text-text-secondary">Este canal todavía no tiene avatares guardados.</p>
					) : (
						<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
							{avatars.map((avatar) => (
								<article key={avatar.id} className={`overflow-hidden rounded-lg border ${avatar.isSelected ? "border-blue-500" : "border-border"}`}>
									<div className="relative aspect-square bg-studio-input">
										<img src={avatar.url} alt={avatar.filename} className="h-full w-full object-cover" />
										{avatar.isSelected && <span className="absolute left-2 top-2 flex items-center gap-1 rounded bg-blue-600 px-2 py-1 text-xs text-white"><Check size={13} />En uso</span>}
									</div>
									<div className="flex items-center justify-between gap-2 p-2">
										<span className="min-w-0 truncate text-xs text-text-secondary" title={avatar.filename}>{avatar.filename}</span>
										<div className="flex shrink-0 items-center">
											{!avatar.isSelected && (
												<button type="button" title="Mostrar este avatar" aria-label={`Mostrar ${avatar.filename}`} disabled={savingAssetId !== null} onClick={() => void handleActivate(avatar.id)} className="rounded p-1.5 text-blue-400 hover:bg-studio-input disabled:opacity-50">
													{savingAssetId === avatar.id ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
												</button>
											)}
											<button type="button" title="Eliminar avatar" aria-label={`Eliminar ${avatar.filename}`} disabled={savingAssetId !== null} onClick={() => void handleDelete(avatar)} className="rounded p-1.5 text-red-400 hover:bg-studio-input disabled:opacity-50"><Trash2 size={15} /></button>
										</div>
									</div>
								</article>
							))}
						</div>
					)}
				</div>
			</section>
		</div>
	);
}
