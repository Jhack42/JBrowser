"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, CircleAlert, LoaderCircle, Pencil, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";

const apiUrl = "/api/backend";

interface Plataforma {
	id: number;
	nombre: string;
	urlPagina: string | null;
	descripcion: string | null;
}

interface CatalogItem {
	id: number;
	nombre: string;
}

interface ScraperRule {
	id: number;
	selectorTipoId: number | null;
	selectorTipo: string | null;
	selectorCampoId: number | null;
	selectorCampo: string | null;
	selector: string;
	atributo: string | null;
	prioridad: number | null;
	activo: boolean | null;
	parentId: number | null;
	modoExtraccionId: number | null;
	modoExtraccion: string | null;
	fileFormatId: number | null;
	fileFormat: string | null;
}

interface RuleDraft {
	selectorTipoId: string;
	selectorCampoId: string;
	selector: string;
	atributo: string;
	prioridad: string;
	activo: boolean;
	parentId: string;
	modoExtraccionId: string;
	fileFormatId: string;
}

const emptyDraft: RuleDraft = {
	selectorTipoId: "",
	selectorCampoId: "",
	selector: "",
	atributo: "",
	prioridad: "100",
	activo: true,
	parentId: "",
	modoExtraccionId: "",
	fileFormatId: "",
};

function isPagina5Platform(platform: Plataforma) {
	const name = platform.nombre.trim().toLowerCase();
	if (["youtube", "instagram", "tiktok"].includes(name)) return false;
	const value = platform.urlPagina?.trim();
	if (!value) return false;
	try {
		const host = new URL(value.includes("://") ? value : `https://${value}`).hostname.toLowerCase().replace(/^www\./, "");
		return host !== "youtube.com" && host !== "youtu.be" && !host.endsWith(".youtube.com") &&
			host !== "instagram.com" && !host.endsWith(".instagram.com") &&
			host !== "tiktok.com" && !host.endsWith(".tiktok.com");
	} catch {
		return false;
	}
}

export default function WebScrapingAdminPage() {
	const [platforms, setPlatforms] = useState<Plataforma[]>([]);
	const [catalogs, setCatalogs] = useState({
		selectorTipos: [] as CatalogItem[],
		selectorCampos: [] as CatalogItem[],
		modosExtraccion: [] as CatalogItem[],
		formatosArchivo: [] as CatalogItem[],
	});
	const [selectedPlatformId, setSelectedPlatformId] = useState("");
	const [rules, setRules] = useState<ScraperRule[]>([]);
	const [draft, setDraft] = useState<RuleDraft>(emptyDraft);
	const [editingId, setEditingId] = useState<number | null>(null);
	const [loading, setLoading] = useState(true);
	const [loadingRules, setLoadingRules] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const selectedPlatform = platforms.find((platform) => String(platform.id) === selectedPlatformId) ?? null;
	const orderedRules = useMemo(
		() => [...rules].sort((left, right) => (left.prioridad ?? 0) - (right.prioridad ?? 0) || left.id - right.id),
		[rules],
	);

	const loadInitialData = useCallback(async () => {
		setLoading(true);
		setError(null);
		try {
			const [platformResponse, catalogResponse] = await Promise.all([
				fetch(`${apiUrl}/admin/webscraping`, { credentials: "include" }),
				fetch(`${apiUrl}/admin/webscraping/catalogos`, { credentials: "include" }),
			]);
			const platformResult = await platformResponse.json() as { success?: boolean; plataformas?: Plataforma[]; message?: string };
			const catalogResult = await catalogResponse.json() as { success?: boolean; selectorTipos?: CatalogItem[]; selectorCampos?: CatalogItem[]; modosExtraccion?: CatalogItem[]; formatosArchivo?: CatalogItem[]; message?: string };
			if (!platformResponse.ok || !platformResult.success) throw new Error(platformResult.message || "No se pudieron cargar las plataformas Página5");
			if (!catalogResponse.ok || !catalogResult.success) throw new Error(catalogResult.message || "No se pudieron cargar los catálogos de scraping");

			const availablePlatforms = (platformResult.plataformas ?? []).filter(isPagina5Platform);
			setPlatforms(availablePlatforms);
			setCatalogs({
				selectorTipos: (catalogResult.selectorTipos ?? []).filter((item) => item.nombre.trim().toLowerCase() === "css"),
				selectorCampos: catalogResult.selectorCampos ?? [],
				modosExtraccion: catalogResult.modosExtraccion ?? [],
				formatosArchivo: catalogResult.formatosArchivo ?? [],
			});
			setSelectedPlatformId((current) => current || String(availablePlatforms[0]?.id ?? ""));
		} catch (loadError) {
			setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los ajustes de scraping");
		} finally {
			setLoading(false);
		}
	}, []);

	const loadRules = useCallback(async (platformId: string) => {
		if (!platformId) {
			setRules([]);
			return;
		}
		setLoadingRules(true);
		setError(null);
		try {
			const response = await fetch(`${apiUrl}/admin/webscraping/plataformas/${platformId}/reglas`, { credentials: "include" });
			const result = await response.json() as { success?: boolean; reglas?: ScraperRule[]; message?: string };
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudieron cargar las reglas");
			setRules(result.reglas ?? []);
		} catch (loadError) {
			setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las reglas");
		} finally {
			setLoadingRules(false);
		}
	}, []);

	useEffect(() => {
		void loadInitialData();
	}, [loadInitialData]);

	useEffect(() => {
		void loadRules(selectedPlatformId);
	}, [loadRules, selectedPlatformId]);

	useEffect(() => {
		if (!catalogs.selectorTipos.length || !catalogs.selectorCampos.length || !catalogs.modosExtraccion.length) return;
		setDraft((current) => ({
			...current,
			selectorTipoId: current.selectorTipoId || String(catalogs.selectorTipos.find((item) => item.nombre.toLowerCase() === "css")?.id ?? catalogs.selectorTipos[0].id),
			selectorCampoId: current.selectorCampoId || String(catalogs.selectorCampos[0].id),
			modoExtraccionId: current.modoExtraccionId || String(catalogs.modosExtraccion.find((item) => item.nombre.toUpperCase() === "SINGLE")?.id ?? catalogs.modosExtraccion[0].id),
		}));
	}, [catalogs]);

	const resetDraft = () => {
		setDraft({
			...emptyDraft,
			selectorTipoId: String(catalogs.selectorTipos.find((item) => item.nombre.toLowerCase() === "css")?.id ?? catalogs.selectorTipos[0]?.id ?? ""),
			selectorCampoId: String(catalogs.selectorCampos[0]?.id ?? ""),
			modoExtraccionId: String(catalogs.modosExtraccion.find((item) => item.nombre.toUpperCase() === "SINGLE")?.id ?? catalogs.modosExtraccion[0]?.id ?? ""),
		});
		setEditingId(null);
	};

	const saveRule = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!selectedPlatformId) return;
		setSaving(true);
		setError(null);
		setNotice(null);
		try {
			const endpoint = `${apiUrl}/admin/webscraping/plataformas/${selectedPlatformId}/reglas`;
			const payload = {
				selectorTipoId: Number(draft.selectorTipoId),
				selectorCampoId: Number(draft.selectorCampoId),
				selector: draft.selector.trim(),
				atributo: draft.atributo.trim() || null,
				prioridad: Number(draft.prioridad),
				activo: draft.activo,
				parentId: draft.parentId ? Number(draft.parentId) : null,
				modoExtraccionId: Number(draft.modoExtraccionId),
				fileFormatId: draft.fileFormatId ? Number(draft.fileFormatId) : null,
			};
			const response = await fetch(editingId ? `${endpoint}/${editingId}` : endpoint, {
				method: editingId ? "PUT" : "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});
			const result = await response.json() as { success?: boolean; message?: string };
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudo guardar la regla");
			setNotice(editingId ? "Regla actualizada." : "Regla creada.");
			resetDraft();
			await loadRules(selectedPlatformId);
		} catch (saveError) {
			setError(saveError instanceof Error ? saveError.message : "No se pudo guardar la regla");
		} finally {
			setSaving(false);
		}
	};

	const startEditing = (rule: ScraperRule) => {
		setEditingId(rule.id);
		setDraft({
			selectorTipoId: String(rule.selectorTipoId ?? ""),
			selectorCampoId: String(rule.selectorCampoId ?? ""),
			selector: rule.selector,
			atributo: rule.atributo ?? "",
			prioridad: String(rule.prioridad ?? 100),
			activo: rule.activo !== false,
			parentId: rule.parentId ? String(rule.parentId) : "",
			modoExtraccionId: String(rule.modoExtraccionId ?? ""),
			fileFormatId: rule.fileFormatId ? String(rule.fileFormatId) : "",
		});
	};

	const deleteRule = async (rule: ScraperRule) => {
		if (!selectedPlatformId || !window.confirm(`¿Eliminar la regla “${rule.selector}”?`)) return;
		setError(null);
		setNotice(null);
		try {
			const response = await fetch(`${apiUrl}/admin/webscraping/plataformas/${selectedPlatformId}/reglas/${rule.id}`, {
				method: "DELETE",
				credentials: "include",
			});
			const result = await response.json() as { success?: boolean; message?: string };
			if (!response.ok || !result.success) throw new Error(result.message || "No se pudo eliminar la regla");
			setNotice("Regla eliminada.");
			if (editingId === rule.id) resetDraft();
			await loadRules(selectedPlatformId);
		} catch (deleteError) {
			setError(deleteError instanceof Error ? deleteError.message : "No se pudo eliminar la regla");
		}
	};

	return (
		<main className="min-h-screen bg-studio-bg px-3 py-5 text-foreground sm:px-6 sm:py-7">
			<div className="mx-auto max-w-6xl space-y-6">
				<header className="flex flex-col gap-3 border-b border-border/70 pb-5 sm:flex-row sm:items-end sm:justify-between">
					<div>
						<p className="text-xs font-semibold uppercase text-yt-blue">Administrador · Página5</p>
						<h1 className="mt-1 text-2xl font-semibold">Web scraping</h1>
						<p className="mt-1 max-w-2xl text-sm text-text-secondary">Configura las reglas CSS que definen los datos que se extraen de cada sitio compatible con Página5.</p>
					</div>
					<button type="button" onClick={() => { void loadInitialData(); }} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-text-secondary hover:border-yt-blue hover:text-yt-blue disabled:opacity-50">
						<RefreshCw size={15} className={loading ? "animate-spin" : ""} />Actualizar
					</button>
				</header>

				<section className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
					<label className="block text-xs font-medium text-text-secondary">Sitio
						<select value={selectedPlatformId} onChange={(event) => { setSelectedPlatformId(event.target.value); resetDraft(); setNotice(null); }} disabled={loading || platforms.length === 0} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2.5 text-sm text-foreground outline-none focus:border-yt-blue disabled:opacity-60">
							{platforms.length === 0 && <option value="">No hay plataformas Página5 activas</option>}
							{platforms.map((platform) => <option key={platform.id} value={platform.id}>{platform.nombre} · {platform.urlPagina}</option>)}
						</select>
					</label>
					{selectedPlatform && <p className="pb-2 text-xs text-text-secondary">{selectedPlatform.urlPagina}</p>}
				</section>

				{error && <div role="alert" className="flex items-start gap-2 rounded border border-red-400/30 bg-red-400/5 px-3 py-2.5 text-sm text-red-300"><CircleAlert size={16} className="mt-0.5 shrink-0" />{error}</div>}
				{notice && <p role="status" className="flex items-center gap-2 text-sm text-emerald-300"><Check size={15} />{notice}</p>}

				<section className="space-y-3">
					<div className="flex items-center justify-between border-b border-border/70 pb-2">
						<div>
							<h2 className="text-base font-semibold">Reglas</h2>
							<p className="mt-0.5 text-xs text-text-secondary">Las reglas se prueban en orden de prioridad; `parent_id` limita dónde se busca cada dato.</p>
						</div>
						{loadingRules && <LoaderCircle size={17} className="animate-spin text-text-secondary" />}
					</div>
					{orderedRules.length > 0 ? <div className="overflow-x-auto rounded border border-border/70">
						<table className="w-full min-w-[780px] border-collapse text-left text-xs">
							<thead className="bg-studio-input text-text-secondary"><tr>
								<th className="px-3 py-2.5 font-medium">Campo</th><th className="px-3 py-2.5 font-medium">Selector CSS</th><th className="px-3 py-2.5 font-medium">Atributo</th><th className="px-3 py-2.5 font-medium">Modo</th><th className="px-3 py-2.5 font-medium">Padre</th><th className="px-3 py-2.5 font-medium">Prioridad</th><th className="px-3 py-2.5 font-medium">Estado</th><th className="px-3 py-2.5 font-medium">Acciones</th>
							</tr></thead>
							<tbody className="divide-y divide-border/60">
								{orderedRules.map((rule) => <tr key={rule.id} className="align-top hover:bg-studio-input/50">
									<td className="px-3 py-3 font-medium">{rule.selectorCampo || "—"}<span className="mt-1 block text-[10px] text-text-secondary">{rule.selectorTipo || "CSS"}{rule.fileFormat ? ` · ${rule.fileFormat}` : ""}</span></td>
									<td className="max-w-sm break-all px-3 py-3 font-mono">{rule.selector}</td>
									<td className="px-3 py-3 text-text-secondary">{rule.atributo || "Texto"}</td>
									<td className="px-3 py-3">{rule.modoExtraccion || "SINGLE"}</td>
									<td className="px-3 py-3 text-text-secondary">{rule.parentId ? orderedRules.find((item) => item.id === rule.parentId)?.selector || `#${rule.parentId}` : "Página completa"}</td>
									<td className="px-3 py-3 tabular-nums">{rule.prioridad ?? 100}</td>
									<td className="px-3 py-3"><span className={rule.activo ? "text-emerald-300" : "text-text-secondary"}>{rule.activo ? "Activa" : "Inactiva"}</span></td>
									<td className="px-3 py-2"><div className="flex gap-1">
										<button type="button" onClick={() => startEditing(rule)} title="Editar regla" aria-label="Editar regla" className="rounded p-2 text-text-secondary hover:bg-studio-input hover:text-yt-blue"><Pencil size={14} /></button>
										<button type="button" onClick={() => void deleteRule(rule)} title="Eliminar regla" aria-label="Eliminar regla" className="rounded p-2 text-text-secondary hover:bg-red-500/10 hover:text-red-300"><Trash2 size={14} /></button>
									</div></td>
								</tr>)}
							</tbody>
						</table>
					</div> : <div className="border-y border-border/70 py-8 text-center text-sm text-text-secondary">{loadingRules ? "Cargando reglas..." : selectedPlatform ? "Todavía no hay reglas para este sitio." : "Selecciona un sitio para administrar sus reglas."}</div>}
				</section>

				<section className="border-t border-border/70 pt-5">
					<div className="mb-4 flex items-center justify-between">
						<div><h2 className="text-base font-semibold">{editingId ? "Editar regla" : "Nueva regla"}</h2><p className="mt-0.5 text-xs text-text-secondary">Define cómo encontrar un dato dentro del HTML.</p></div>
						{editingId && <button type="button" onClick={resetDraft} title="Cancelar edición" aria-label="Cancelar edición" className="rounded p-2 text-text-secondary hover:bg-studio-input"><X size={16} /></button>}
					</div>
					<form onSubmit={(event) => void saveRule(event)} className="space-y-4">
						<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
							<label className="block text-xs font-medium text-text-secondary">Campo
								<select required value={draft.selectorCampoId} onChange={(event) => setDraft((current) => ({ ...current, selectorCampoId: event.target.value }))} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue"><option value="">Seleccionar campo</option>{catalogs.selectorCampos.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select>
							</label>
							<label className="block text-xs font-medium text-text-secondary">Tipo de selector
								<select required value={draft.selectorTipoId} onChange={(event) => setDraft((current) => ({ ...current, selectorTipoId: event.target.value }))} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue"><option value="">Seleccionar tipo</option>{catalogs.selectorTipos.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select>
							</label>
							<label className="block text-xs font-medium text-text-secondary">Modo de extracción
								<select required value={draft.modoExtraccionId} onChange={(event) => setDraft((current) => ({ ...current, modoExtraccionId: event.target.value }))} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue"><option value="">Seleccionar modo</option>{catalogs.modosExtraccion.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select>
							</label>
							<label className="block text-xs font-medium text-text-secondary sm:col-span-2 lg:col-span-1">Selector
								<input required value={draft.selector} onChange={(event) => setDraft((current) => ({ ...current, selector: event.target.value }))} placeholder=".movie-card img" className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-yt-blue" />
							</label>
							<label className="block text-xs font-medium text-text-secondary">Atributo <span className="font-normal">(opcional)</span>
								<input value={draft.atributo} onChange={(event) => setDraft((current) => ({ ...current, atributo: event.target.value }))} placeholder="src, href, content..." className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-yt-blue" />
							</label>
							<label className="block text-xs font-medium text-text-secondary">Regla padre
								<select value={draft.parentId} onChange={(event) => setDraft((current) => ({ ...current, parentId: event.target.value }))} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue"><option value="">Página completa</option>{orderedRules.filter((rule) => rule.id !== editingId).map((rule) => <option key={rule.id} value={rule.id}>{rule.selectorCampo || "Regla"}: {rule.selector}</option>)}</select>
							</label>
							<label className="block text-xs font-medium text-text-secondary">Formato de archivo <span className="font-normal">(opcional)</span>
								<select value={draft.fileFormatId} onChange={(event) => setDraft((current) => ({ ...current, fileFormatId: event.target.value }))} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue"><option value="">Sin formato</option>{catalogs.formatosArchivo.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select>
							</label>
							<label className="block text-xs font-medium text-text-secondary">Prioridad
								<input required type="number" min="0" value={draft.prioridad} onChange={(event) => setDraft((current) => ({ ...current, prioridad: event.target.value }))} className="mt-1.5 w-full rounded border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue" />
							</label>
							<label className="inline-flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={draft.activo} onChange={(event) => setDraft((current) => ({ ...current, activo: event.target.checked }))} />Regla activa</label>
						</div>
						<div className="flex items-center gap-2 border-t border-border/60 pt-3">
							<button type="submit" disabled={!selectedPlatformId || saving || loading || loadingRules} className="inline-flex items-center gap-2 rounded bg-yt-blue px-3.5 py-2 text-sm font-medium text-white hover:bg-yt-blue/90 disabled:cursor-not-allowed disabled:opacity-50">
								{saving ? <LoaderCircle size={15} className="animate-spin" /> : editingId ? <Save size={15} /> : <Plus size={15} />}
								{saving ? "Guardando..." : editingId ? "Guardar cambios" : "Crear regla"}
							</button>
							{editingId && <span className="text-xs text-text-secondary">Editando regla #{editingId}</span>}
						</div>
					</form>
				</section>
			</div>
		</main>
	);
}
