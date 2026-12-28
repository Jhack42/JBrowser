"use client";

import { Download, LoaderCircle, RefreshCw } from "lucide-react";
import type { BoardColumnProps } from "../contenido";
import Icono from "../icono";

export default function Proceso({ videos, count, loading, refreshing, hasMore, onLoadMore, onRefresh, category, ...actions }: BoardColumnProps) {
	return (
		<section className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-blue-500/30 bg-studio-card">
			<header className="flex items-center justify-between gap-2 border-b border-border px-3 py-3">
				<h2 className="flex items-center gap-2 text-sm font-semibold"><Download size={16} className="text-blue-400" />Cola de extracción</h2>
				<div className="flex items-center gap-2"><span className="rounded-md bg-blue-500/10 px-2 py-1 text-xs text-blue-300">{count}</span><button type="button" onClick={onRefresh} disabled={refreshing} title="Recargar cola de extracción" aria-label="Recargar columna Cola de extracción" className="rounded-md p-1.5 text-text-secondary hover:bg-studio-input hover:text-foreground disabled:opacity-50"><RefreshCw size={14} className={refreshing ? "animate-spin" : ""} /></button></div>
			</header>
			<div className="min-h-40 space-y-3 p-2">
				{loading ? <div className="flex justify-center py-10"><LoaderCircle className="animate-spin text-text-secondary" /></div> : videos.length ? <Icono videos={videos} category={category} columns={1} compact {...actions} /> : <p className="px-2 py-8 text-center text-xs text-text-secondary">No hay videos en la cola de extracción.</p>}
			</div>
			{hasMore && <button type="button" onClick={onLoadMore} className="border-t border-border px-3 py-2 text-xs text-text-secondary hover:text-foreground">Cargar más</button>}
		</section>
	);
}
