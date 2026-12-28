"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, LoaderCircle, Plus, RefreshCw, Save, Settings2, Trash2, X } from "lucide-react";

interface PlataformaOption {
	id: number;
	nombre: string;
	urlPagina: string;
	soporteDescarga: boolean;
	plataformaAsociadaDescargaId: number | null;
	activo: boolean;
}

interface SlugRule {
	id: number;
	inicio: string;
	final: string;
	prioridad: number;
	activo: boolean;
	ignorarDespuesDelFinal: boolean;
	operacion: string;
	cantidadSegmentosIgnorar: number;
	scraperSlugTipoOperacionId: number | null;
}

interface SlugOperation {
	id: number;
	nombre: string;
}

interface RuleDraft {
	inicio: string;
	final: string;
	prioridad: string;
	activo: boolean;
	ignorarDespuesDelFinal: boolean;
	scraperSlugTipoOperacionId: string;
	cantidadSegmentosIgnorar: string;
}

const emptyDraft: RuleDraft = {
	inicio: "",
	final: "",
	prioridad: "100",
	activo: true,
	ignorarDespuesDelFinal: false,
	scraperSlugTipoOperacionId: "",
	cantidadSegmentosIgnorar: "0",
};

function parsePageUrl(value: string): URL | null {
	try {
		const parsed = new URL(value.trim());
		return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed : null;
	} catch {
		return null;
	}
}

export default function AjustesSlug({
	apiUrl,
	open,
	onClose,
}: {
	apiUrl: string;
	open: boolean;
	onClose: () => void;
}) {
	const [platforms, setPlatforms] = useState<PlataformaOption[]>([]);
	const [platformId, setPlatformId] = useState("");
	const [pageUrl, setPageUrl] = useState("");
	const [rules, setRules] = useState<SlugRule[]>([]);
	const [operations, setOperations] = useState<SlugOperation[]>([]);
	const [draft, setDraft] = useState<RuleDraft>(emptyDraft);
	const [editingId, setEditingId] = useState<number | null>(null);
	const [testUrl, setTestUrl] = useState("");
	const [loadingPlatforms, setLoadingPlatforms] = useState(false);
	const [loadingRules, setLoadingRules] = useState(false);
	const [loadingOperations, setLoadingOperations] = useState(false);
	const [saving, setSaving] = useState(false);
	const [creatingPlatform, setCreatingPlatform] = useState(false);
	const [syncingSupport, setSyncingSupport] = useState(false);
	const [savingAssociation, setSavingAssociation] = useState(false);
	const [associatedPlatformId, setAssociatedPlatformId] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const selectedPlatform = platforms.find((platform) => String(platform.id) === platformId) ?? null;
	const supportedDownloaders = platforms.filter(
		(platform) => platform.soporteDescarga && platform.activo && platform.id !== Number(platformId),
	);
	const parsedPageUrl = parsePageUrl(pageUrl);
	const sortedRules = useMemo(
		() => [...rules].sort((left, right) => left.prioridad - right.prioridad || left.id - right.id),
		[rules],
	);

	const loadPlatforms = async () => {
		setLoadingPlatforms(true);
		try {
			const response = await fetch(`${apiUrl}/admin/plataformas`, { credentials: "include" });
			const result = await response.json() as { success?: boolean; plataformas?: PlataformaOption[]; message?: string };
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudieron cargar las plataformas");
			setPlatforms(result.plataformas ?? []);
		} catch (loadError) {
			setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las plataformas");
		} finally {
			setLoadingPlatforms(false);
		}
	};

	const loadRules = async (id: string) => {
		if (!id) {
			setRules([]);
			return;
		}
		setLoadingRules(true);
		setError(null);
		try {
			const response = await fetch(`${apiUrl}/admin/cola/plataformas/${id}/slug-reglas`, { credentials: "include" });
			const result = await response.json() as { success?: boolean; reglas?: SlugRule[]; message?: string };
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudieron cargar las reglas slug");
			setRules(result.reglas ?? []);
		} catch (loadError) {
			setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las reglas slug");
		} finally {
			setLoadingRules(false);
		}
	};

	const loadOperations = async () => {
		setLoadingOperations(true);
		try {
			const response = await fetch(`${apiUrl}/admin/cola/slug-operaciones`, { credentials: "include" });
			const result = await response.json() as { success?: boolean; operaciones?: SlugOperation[]; message?: string };
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudieron cargar las operaciones slug");
			const available = result.operaciones ?? [];
			setOperations(available);
			const defaultOperation = available.find((operation) => operation.nombre.trim().toUpperCase() === "EXTRAER");
			if (defaultOperation) {
				setDraft((current) => current.scraperSlugTipoOperacionId
					? current
					: { ...current, scraperSlugTipoOperacionId: String(defaultOperation.id) });
			}
		} catch (loadError) {
			setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las operaciones slug");
		} finally {
			setLoadingOperations(false);
		}
	};

	useEffect(() => {
		if (!open) return;
		setError(null);
		void loadPlatforms();
		void loadOperations();
	}, [open, apiUrl]);

	useEffect(() => {
		if (!open || !pageUrl.trim()) return;
		const host = parsePageUrl(pageUrl)?.hostname.toLowerCase().replace(/^www\./, "");
		if (!host) return;
		const matching = platforms.find((platform) => {
			const platformHost = parsePageUrl(platform.urlPagina)?.hostname.toLowerCase().replace(/^www\./, "");
			return platformHost === host;
		});
		if (matching) {
			setPlatformId(String(matching.id));
		} else if (platformId) {
			setPlatformId("");
		}
	}, [open, pageUrl, platforms]);

	useEffect(() => {
		if (open) void loadRules(platformId);
	}, [open, platformId, apiUrl]);

	useEffect(() => {
		setAssociatedPlatformId(
			selectedPlatform?.plataformaAsociadaDescargaId
				? String(selectedPlatform.plataformaAsociadaDescargaId)
				: "",
		);
	}, [selectedPlatform]);

	const syncSupport = async () => {
		setSyncingSupport(true);
		setError(null);
		setNotice(null);
		try {
			const response = await fetch(`${apiUrl}/admin/plataformas/sincronizar-soporte`, {
				method: "POST",
				credentials: "include",
			});
			const result = await response.json() as {
				success?: boolean;
				message?: string;
				resultado?: { registradas?: string[] };
			};
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudo comprobar el soporte del microservicio");
			await loadPlatforms();
			const registered = result.resultado?.registradas ?? [];
			setNotice(registered.length
				? `Soporte actualizado. Plataformas registradas: ${registered.join(", ")}.`
				: "Soporte del microservicio actualizado.");
		} catch (syncError) {
			setError(syncError instanceof Error ? syncError.message : "No se pudo comprobar el soporte del microservicio");
		} finally {
			setSyncingSupport(false);
		}
	};

	const saveAssociation = async () => {
		if (!platformId) return;
		setSavingAssociation(true);
		setError(null);
		setNotice(null);
		try {
			const response = await fetch(`${apiUrl}/admin/plataformas/${platformId}/asociada-descarga`, {
				method: "PUT",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					plataformaAsociadaDescargaId: associatedPlatformId ? Number(associatedPlatformId) : null,
				}),
			});
			const result = await response.json() as { success?: boolean; message?: string };
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudo guardar el descargador");
			setPlatforms((current) => current.map((platform) => platform.id === Number(platformId)
				? { ...platform, plataformaAsociadaDescargaId: associatedPlatformId ? Number(associatedPlatformId) : null }
				: platform));
			setNotice("Plataforma descargadora guardada.");
		} catch (saveError) {
			setError(saveError instanceof Error ? saveError.message : "No se pudo guardar el descargador");
		} finally {
			setSavingAssociation(false);
		}
	};

	const createPlatform = async () => {
		if (!parsedPageUrl) {
			setError("Introduce una URL válida con http:// o https://");
			return;
		}
		setCreatingPlatform(true);
		setError(null);
		try {
			const origin = parsedPageUrl.origin;
			const response = await fetch(`${apiUrl}/admin/plataformas`, {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					nombre: parsedPageUrl.hostname.replace(/^www\./, ""),
					urlPagina: origin,
					urlImg: null,
					  descripcion: "Plataforma configurada para reglas de extracción",
					activo: true,
				}),
			});
			const result = await response.json() as { success?: boolean; message?: string; plataforma?: { id: number } };
			if (!response.ok || !result.success || !result.plataforma?.id) {
				throw new Error(result.message || "No se pudo crear la plataforma");
			}
			const created = {
				id: result.plataforma.id,
				nombre: parsedPageUrl.hostname,
				urlPagina: origin,
				soporteDescarga: false,
				plataformaAsociadaDescargaId: null,
				activo: true,
			};
			setPlatforms((current) => [...current, created].sort((left, right) => left.nombre.localeCompare(right.nombre)));
			setPlatformId(String(created.id));
			setPageUrl(origin);
			setNotice("Plataforma creada y seleccionada.");
		} catch (createError) {
			setError(createError instanceof Error ? createError.message : "No se pudo crear la plataforma");
		} finally {
			setCreatingPlatform(false);
		}
	};

	const saveRule = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!platformId) {
			setError("Selecciona o crea una plataforma primero");
			return;
		}
		setSaving(true);
		setError(null);
		setNotice(null);
		try {
			const ruleData = {
				inicio: draft.inicio.trim(),
				final: draft.final.trim() || null,
				prioridad: Number(draft.prioridad),
				activo: draft.activo,
				ignorarDespuesDelFinal: draft.ignorarDespuesDelFinal,
				cantidadSegmentosIgnorar: Number(draft.cantidadSegmentosIgnorar),
				scraperSlugTipoOperacionId: draft.scraperSlugTipoOperacionId
					? Number(draft.scraperSlugTipoOperacionId)
					: null,
			};
			const endpoint = `${apiUrl}/admin/cola/plataformas/${platformId}/slug-reglas`;
			const response = await fetch(editingId ? `${endpoint}/${editingId}` : endpoint, {
				method: editingId ? "PUT" : "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(ruleData),
			});
			const result = await response.json() as { success?: boolean; message?: string };
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudo guardar la regla");
			const extraer = operations.find((operation) => operation.nombre.trim().toUpperCase() === "EXTRAER");
			setDraft({
				...emptyDraft,
				scraperSlugTipoOperacionId: extraer ? String(extraer.id) : "",
			});
			setEditingId(null);
			setNotice(editingId ? "Regla actualizada." : "Regla creada.");
			await loadRules(platformId);
		} catch (saveError) {
			setError(saveError instanceof Error ? saveError.message : "No se pudo guardar la regla");
		} finally {
			setSaving(false);
		}
	};

	const editRule = (rule: SlugRule) => {
		setEditingId(rule.id);
		setDraft({
			inicio: rule.inicio,
			final: rule.final,
			prioridad: String(rule.prioridad),
			activo: rule.activo,
			ignorarDespuesDelFinal: rule.ignorarDespuesDelFinal,
			scraperSlugTipoOperacionId: rule.scraperSlugTipoOperacionId ? String(rule.scraperSlugTipoOperacionId) : "",
			cantidadSegmentosIgnorar: String(rule.cantidadSegmentosIgnorar ?? 0),
		});
	};

	const deleteRule = async (rule: SlugRule) => {
		if (!platformId || !window.confirm(`¿Eliminar la regla que inicia con “${rule.inicio}”?`)) return;
		setError(null);
		try {
			const response = await fetch(`${apiUrl}/admin/cola/plataformas/${platformId}/slug-reglas/${rule.id}`, {
				method: "DELETE",
				credentials: "include",
			});
			const result = await response.json() as { success?: boolean; message?: string };
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudo eliminar la regla");
			setRules((current) => current.filter((item) => item.id !== rule.id));
			if (editingId === rule.id) {
				setEditingId(null);
				const extraer = operations.find((operation) => operation.nombre.trim().toUpperCase() === "EXTRAER");
				setDraft({ ...emptyDraft, scraperSlugTipoOperacionId: extraer ? String(extraer.id) : "" });
			}
		} catch (deleteError) {
			setError(deleteError instanceof Error ? deleteError.message : "No se pudo eliminar la regla");
		}
	};

	const preview = useMemo(() => {
		if (!testUrl.trim()) return null;
		for (const rule of sortedRules) {
			if (!rule.activo) continue;
			const startAt = testUrl.indexOf(rule.inicio);
			if (startAt < 0) continue;
			const valueStart = startAt + rule.inicio.length;
			let candidate = testUrl.slice(valueStart);
			if (rule.operacion.trim().toUpperCase() === "IGNORAR_SEGMENTOS") {
				let cursor = 0;
				let matchedSegments = true;
				for (let index = 0; index < rule.cantidadSegmentosIgnorar; index += 1) {
					while (candidate[cursor] === "/") cursor += 1;
					const separator = candidate.indexOf("/", cursor);
					if (separator < 0) {
						matchedSegments = false;
						break;
					}
					cursor = separator + 1;
				}
				if (!matchedSegments) continue;
				candidate = candidate.slice(cursor);
			}
			const endAt = rule.final ? candidate.indexOf(rule.final) : -1;
			if (rule.final && endAt < 0) continue;
			const slug = candidate.slice(0, endAt < 0 ? undefined : endAt).trim();
			if (slug) return { slug, rule };
		}
		return null;
	}, [testUrl, sortedRules]);

	if (!open) return null;

	return (
		<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
			<section role="dialog" aria-modal="true" aria-labelledby="slug-settings-title" className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-border/80 bg-studio-card shadow-2xl">
				<header className="flex items-center justify-between border-b border-border/70 px-4 py-3 sm:px-6">
					<div className="flex items-center gap-2.5">
						<Settings2 size={18} className="text-yt-blue" />
						<div>
							  <h2 id="slug-settings-title" className="text-base font-semibold">Reglas de slug</h2>
							<p className="text-xs text-text-secondary">Configura cómo extraer el identificador desde la URL original.</p>
						</div>
					</div>
					<button type="button" onClick={onClose} aria-label="Cerrar ajustes" title="Cerrar" className="rounded p-2 text-text-secondary hover:bg-studio-input hover:text-foreground"><X size={18} /></button>
				</header>

				<div className="min-h-0 space-y-5 overflow-y-auto p-4 sm:p-6">
					<section className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
						<label className="block text-xs font-medium text-text-secondary">
							URL de la página
							<input value={pageUrl} onChange={(event) => setPageUrl(event.target.value)} type="url" placeholder="https://sitio.example/video/123" className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue" />
						</label>
						<label className="block text-xs font-medium text-text-secondary">
							Página de origen
							<select value={platformId} onChange={(event) => { setPlatformId(event.target.value); const selected = platforms.find((item) => String(item.id) === event.target.value); if (selected) setPageUrl(selected.urlPagina); }} disabled={loadingPlatforms} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue">
								<option value="">Selecciona una plataforma</option>
								{platforms.map((platform) => <option key={platform.id} value={platform.id}>{platform.nombre} · {platform.urlPagina || "sin URL"}</option>)}
							</select>
						</label>
						{!platformId && <button type="button" onClick={() => void createPlatform()} disabled={!parsedPageUrl || creatingPlatform} className="inline-flex items-center justify-center gap-1.5 rounded border border-yt-blue/40 bg-yt-blue/10 px-3 py-2 text-xs font-medium text-yt-blue hover:bg-yt-blue/20 disabled:cursor-not-allowed disabled:opacity-50">
							{creatingPlatform ? <LoaderCircle size={14} className="animate-spin" /> : <Plus size={14} />}
							Crear plataforma
						</button>}
						<button type="button" onClick={() => void syncSupport()} disabled={syncingSupport} title="Actualizar plataformas compatibles" className="inline-flex items-center justify-center gap-1.5 rounded border border-border/70 px-3 py-2 text-xs text-text-secondary hover:text-foreground disabled:opacity-50">
							{syncingSupport ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />}
							{syncingSupport ? "Consultando..." : "Actualizar soporte"}
						</button>
					</section>

					{selectedPlatform && <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
						<span className="rounded border border-border/70 px-2 py-1">Plataforma: <strong className="text-foreground">{selectedPlatform.nombre}</strong></span>
						{parsedPageUrl && <span>Host detectado: <strong className="text-foreground">{parsedPageUrl.hostname}</strong></span>}
					</div>}

					<section className="grid gap-3 border-t border-border/70 pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
						<label className="block text-xs font-medium text-text-secondary">
							Plataforma que descargará
							<select value={associatedPlatformId} onChange={(event) => setAssociatedPlatformId(event.target.value)} disabled={!platformId || loadingPlatforms || supportedDownloaders.length === 0} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue">
								<option value="">Sin asociación (usar soporte propio)</option>
								{supportedDownloaders.map((platform) => <option key={platform.id} value={platform.id}>{platform.nombre} · {platform.urlPagina || "sin URL"}</option>)}
							</select>
						</label>
						<button type="button" onClick={() => void saveAssociation()} disabled={!platformId || savingAssociation || loadingPlatforms} className="inline-flex items-center justify-center gap-1.5 rounded bg-yt-blue px-3 py-2 text-xs font-medium text-white hover:bg-yt-blue/90 disabled:cursor-not-allowed disabled:opacity-50">
							{savingAssociation ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
							Guardar descargador
						</button>
						{platformId && supportedDownloaders.length === 0 && <p className="text-xs text-amber-300">No hay plataformas descargadoras compatibles. Actualiza el soporte del microservicio.</p>}
					</section>

					<section className="border-t border-border/70 pt-4">
						<div className="mb-3 flex items-center justify-between gap-3">
							<h3 className="text-sm font-semibold">Patrones de extracción</h3>
							{loadingRules && <LoaderCircle size={15} className="animate-spin text-text-secondary" />}
						</div>
						{!platformId ? <p className="py-3 text-xs text-text-secondary">Introduce una URL para detectar una plataforma o selecciónala de la lista.</p> : sortedRules.length === 0 && !loadingRules ? <p className="py-3 text-xs text-text-secondary">Esta plataforma aún no tiene reglas de slug.</p> : (
							<div className="divide-y divide-border/60 rounded border border-border/70">
								{sortedRules.map((rule) => <div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
									<div className="min-w-0 text-xs">
										<p className="break-all font-mono text-foreground">{rule.inicio} <span className="text-text-secondary">… {rule.final || "fin de URL"}</span></p>
										<p className="mt-1 text-text-secondary">Prioridad {rule.prioridad} · {rule.operacion} · Omite {rule.cantidadSegmentosIgnorar} segmentos · {rule.activo ? "Activa" : "Inactiva"}{rule.ignorarDespuesDelFinal ? " · Ignora sufijo" : ""}</p>
									</div>
									<div className="flex shrink-0 gap-2">
										<button type="button" onClick={() => editRule(rule)} className="rounded border border-border/70 px-2.5 py-1.5 text-xs hover:border-yt-blue hover:text-yt-blue">Editar</button>
										<button type="button" onClick={() => void deleteRule(rule)} aria-label="Eliminar regla" title="Eliminar regla" className="rounded border border-border/70 p-1.5 text-text-secondary hover:border-red-400/60 hover:text-red-300"><Trash2 size={14} /></button>
									</div>
								</div>)}
							</div>
						)}
					</section>

					<form onSubmit={saveRule} className="space-y-3 border-t border-border/70 pt-4">
						<h3 className="text-sm font-semibold">{editingId ? "Editar patrón" : "Nuevo patrón"}</h3>
						<div className="grid gap-3 sm:grid-cols-2">
							<label className="block text-xs font-medium text-text-secondary">Inicio <input required value={draft.inicio} onChange={(event) => setDraft((current) => ({ ...current, inicio: event.target.value }))} placeholder="/video/" className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-yt-blue" /></label>
							<label className="block text-xs font-medium text-text-secondary">Final <input value={draft.final} onChange={(event) => setDraft((current) => ({ ...current, final: event.target.value }))} placeholder="/ o & (vacío = final de URL)" className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-yt-blue" /></label>
							<label className="block text-xs font-medium text-text-secondary">Operación <select required value={draft.scraperSlugTipoOperacionId} onChange={(event) => setDraft((current) => ({ ...current, scraperSlugTipoOperacionId: event.target.value }))} disabled={loadingOperations} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue"><option value="">Selecciona una operación</option>{operations.map((operation) => <option key={operation.id} value={operation.id}>{operation.nombre}</option>)}</select></label>
							<label className="block text-xs font-medium text-text-secondary">Segmentos a ignorar <input type="number" min="0" value={draft.cantidadSegmentosIgnorar} onChange={(event) => setDraft((current) => ({ ...current, cantidadSegmentosIgnorar: event.target.value }))} disabled={operations.find((operation) => String(operation.id) === draft.scraperSlugTipoOperacionId)?.nombre.trim().toUpperCase() !== "IGNORAR_SEGMENTOS"} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue disabled:opacity-50" /></label>
							<label className="block text-xs font-medium text-text-secondary">Prioridad <input required type="number" min="0" value={draft.prioridad} onChange={(event) => setDraft((current) => ({ ...current, prioridad: event.target.value }))} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue" /></label>
							<div className="flex flex-wrap gap-4 self-end pb-2">
								<label className="inline-flex items-center gap-2 text-xs text-foreground"><input type="checkbox" checked={draft.activo} onChange={(event) => setDraft((current) => ({ ...current, activo: event.target.checked }))} />Activa</label>
								<label className="inline-flex items-center gap-2 text-xs text-foreground"><input type="checkbox" checked={draft.ignorarDespuesDelFinal} onChange={(event) => setDraft((current) => ({ ...current, ignorarDespuesDelFinal: event.target.checked }))} />Ignorar después del final</label>
							</div>
						</div>
						<div className="flex flex-wrap gap-2">
							<button type="submit" disabled={!platformId || saving} className="inline-flex items-center gap-1.5 rounded bg-yt-blue px-3 py-2 text-xs font-medium text-white hover:bg-yt-blue/90 disabled:cursor-not-allowed disabled:opacity-50">
								{saving ? <LoaderCircle size={14} className="animate-spin" /> : editingId ? <Save size={14} /> : <Plus size={14} />}
								{saving ? "Guardando..." : editingId ? "Guardar cambios" : "Agregar regla"}
							</button>
							{editingId && <button type="button" onClick={() => { setEditingId(null); setDraft(emptyDraft); }} className="rounded border border-border/70 px-3 py-2 text-xs text-text-secondary hover:text-foreground">Cancelar edición</button>}
						</div>
					</form>

					<section className="border-t border-border/70 pt-4">
						<h3 className="mb-2 text-sm font-semibold">Probar extracción</h3>
						<input value={testUrl} onChange={(event) => setTestUrl(event.target.value)} placeholder="Pega una URL de ejemplo" className="w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue" />
						{testUrl && <p className="mt-2 break-all text-xs text-text-secondary">{preview ? <>Slug: <code className="font-mono text-emerald-300">{preview.slug}</code> <span>· Regla prioridad {preview.rule.prioridad}</span></> : <span className="text-amber-300">Ninguna regla activa coincide con esta URL.</span>}</p>}
					</section>

					{error && <p role="alert" className="rounded border border-red-400/30 bg-red-400/5 px-3 py-2 text-xs text-red-300">{error}</p>}
					{notice && <p role="status" className="flex items-center gap-1.5 text-xs text-emerald-300"><Check size={14} />{notice}</p>}
				</div>
			</section>
		</div>
	);
}
