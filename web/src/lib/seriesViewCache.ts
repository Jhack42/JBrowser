const seriesViewCache = new Map<string, unknown>();

export function getSeriesViewCache<T>(key: string): T | null {
	if (typeof window === "undefined") return null;
	const cached = seriesViewCache.get(key);
	if (cached === undefined) return null;

	seriesViewCache.delete(key);
	seriesViewCache.set(key, cached);
	return cached as T;
}

export function setSeriesViewCache<T extends object>(key: string, update: Partial<T>) {
	if (typeof window === "undefined") return;
	const current = (seriesViewCache.get(key) as T | undefined) ?? ({} as T);
	seriesViewCache.delete(key);
	seriesViewCache.set(key, { ...current, ...update });
}