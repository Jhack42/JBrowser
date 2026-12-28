export const PLATFORM_FILTER_STORAGE_KEY = "youtube-platform-filter";
const PLATFORM_FILTER_EVENT = "youtube-platform-filter-change";

export function readPlatformIds(): number[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PLATFORM_FILTER_STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  } catch {
    return [];
  }
}

export function savePlatformIds(platformIds: number[]): void {
  const validIds = [...new Set(platformIds.filter((id) => Number.isSafeInteger(id) && id > 0))];
  localStorage.setItem(PLATFORM_FILTER_STORAGE_KEY, JSON.stringify(validIds));
  window.dispatchEvent(new Event(PLATFORM_FILTER_EVENT));
}

export function subscribeToPlatformFilter(onChange: (platformIds: number[]) => void): () => void {
  const handleChange = () => onChange(readPlatformIds());
  const handleStorage = (event: StorageEvent) => {
    if (event.key === PLATFORM_FILTER_STORAGE_KEY) handleChange();
  };

  window.addEventListener(PLATFORM_FILTER_EVENT, handleChange);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(PLATFORM_FILTER_EVENT, handleChange);
    window.removeEventListener("storage", handleStorage);
  };
}