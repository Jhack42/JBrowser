"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";

export interface ColaFormData {
	url: string;
	duracion: string;
	canalesId: string;
	estadoId: string;
	slug: string;
	extraido: boolean;
	verificado: boolean;
	plataformaId: string;
	esShort: boolean;
	esVideo: boolean;
	vistas: string;
	likes: string;
	comentarios: string;
	titulo: string;
	descripcion: string;
	nombreDelCanal: string;
	urlDelCanal: string;
	duracionDetalle: string;
	urlMiniatura: string;
}

export const emptyColaForm: ColaFormData = {
	url: "", duracion: "", canalesId: "", estadoId: "1", slug: "", extraido: false,
	verificado: false, plataformaId: "", esShort: false, esVideo: true, vistas: "",
	likes: "", comentarios: "", titulo: "", descripcion: "", nombreDelCanal: "",
	urlDelCanal: "", duracionDetalle: "", urlMiniatura: "",
};

type Option = { id: number; nombre: string };
type Props = { apiUrl: string; options: { canales: Option[]; estados: Option[] }; onClose: () => void; onSaved: () => void; endpoint?: string; submitLabel?: string };

export function formToPayload(form: ColaFormData) {
	const numberOrNull = (value: string) => value.trim() ? Number(value) : null;
	return {
		url: form.url.trim(), duracion: numberOrNull(form.duracion), canalesId: numberOrNull(form.canalesId), estadoId: numberOrNull(form.estadoId),
		slug: form.slug.trim() || null, extraido: form.extraido, verificado: form.verificado, plataformaId: numberOrNull(form.plataformaId),
		esShort: form.esShort, esVideo: form.esVideo, vistas: numberOrNull(form.vistas), likes: numberOrNull(form.likes), comentarios: numberOrNull(form.comentarios),
		titulo: form.titulo.trim() || null, descripcion: form.descripcion.trim() || null, nombreDelCanal: form.nombreDelCanal.trim() || null,
		urlDelCanal: form.urlDelCanal.trim() || null, duracionDetalle: numberOrNull(form.duracionDetalle), urlMiniatura: form.urlMiniatura.trim() || null,
	};
}

export function ColaForm({ initial = emptyColaForm, apiUrl, options, onClose, onSaved, endpoint = "/admin/cola/crear", submitLabel = "Crear" }: Props & { initial?: ColaFormData }) {
	const [form, setForm] = useState<ColaFormData>(initial);
	const [saving, setSaving] = useState(false);
	const update = (key: keyof ColaFormData, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));
	const field = (key: keyof ColaFormData, label: string, type = "text") => (
		<label className="space-y-1 text-xs text-text-secondary"><span>{label}</span><input type={type} value={form[key] as string} onChange={(e) => update(key, e.target.value)} className="w-full rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-sm text-foreground outline-none focus:border-yt-blue" /></label>
	);
	const submit = async (event: React.FormEvent) => {
		event.preventDefault(); if (!form.url.trim()) return; setSaving(true);
		const response = await fetch(`${apiUrl}${endpoint}`, { method: endpoint.includes("/editar/") ? "PUT" : "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(formToPayload(form)) });
		setSaving(false); if (response.ok) { onSaved(); onClose(); }
	};
	return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"><form onSubmit={submit} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-border bg-studio-card p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">{submitLabel === "Crear" ? "Nuevo registro en cola" : "Editar registro de cola"}</h2><button type="button" onClick={onClose}><X size={18} /></button></div><div className="grid gap-3 sm:grid-cols-2">{field("url", "URL", "url")}{field("slug", "Slug")}{field("titulo", "Título")}{field("duracion", "Duración (min)", "number")}{field("vistas", "Vistas", "number")}{field("likes", "Likes", "number")}{field("comentarios", "Comentarios", "number")}{field("nombreDelCanal", "Nombre del canal de YouTube")}{field("urlDelCanal", "URL del canal", "url")}{field("urlMiniatura", "URL de miniatura", "url")}{field("duracionDetalle", "Duración detallada", "number")}{field("plataformaId", "ID de plataforma", "number")}<label className="space-y-1 text-xs text-text-secondary"><span>Canal de la plataforma (canales_id)</span><select value={form.canalesId} onChange={(e) => update("canalesId", e.target.value)} className="w-full rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-sm"><option value="">Sin canal</option>{options.canales.map((item) => <option key={item.id} value={item.id}>{item.id} - {item.nombre}</option>)}</select></label><label className="space-y-1 text-xs text-text-secondary"><span>Estado</span><select value={form.estadoId} onChange={(e) => update("estadoId", e.target.value)} className="w-full rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-sm">{options.estados.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label></div><textarea value={form.descripcion} onChange={(e) => update("descripcion", e.target.value)} placeholder="Descripción" className="mt-3 min-h-20 w-full rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-sm outline-none focus:border-yt-blue" /><div className="mt-3 flex flex-wrap gap-4 text-sm"><label><input type="checkbox" checked={form.extraido} onChange={(e) => update("extraido", e.target.checked)} /> Extraído</label><label><input type="checkbox" checked={form.esShort} onChange={(e) => update("esShort", e.target.checked)} /> Short</label><label><input type="checkbox" checked={form.esVideo} onChange={(e) => update("esVideo", e.target.checked)} /> Video</label><label><input type="checkbox" checked={form.verificado} onChange={(e) => update("verificado", e.target.checked)} /> Verificado</label></div><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm">Cancelar</button><button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-yt-blue px-4 py-2 text-sm text-white disabled:opacity-50"><Plus size={16} />{saving ? "Guardando..." : submitLabel}</button></div></form></div>;
}

export default function CrearCola(props: Props) {
	return <ColaForm {...props} />;
}
