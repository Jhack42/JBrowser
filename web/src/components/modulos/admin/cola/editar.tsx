"use client";

import { ColaForm, type ColaFormData } from "./crear";

export default function EditarCola({ apiUrl, options, video, onClose, onSaved }: { apiUrl: string; options: { canales: { id: number; nombre: string }[]; estados: { id: number; nombre: string }[] }; video: ColaFormData & { id: number }; onClose: () => void; onSaved: () => void }) {
	return <ColaForm apiUrl={apiUrl} options={options} initial={video} endpoint={`/admin/cola/editar/${video.id}`} submitLabel="Guardar" onClose={onClose} onSaved={onSaved} />;
}