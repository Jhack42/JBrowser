export const WATCH_NAVIGATION_TRANSITION_KEY = "youtube:watch-navigation-transition";
export const WATCH_NAVIGATION_PREPARATION_KEY = "youtube:watch-navigation-preparation";
export const WATCH_NAVIGATION_TRANSITION_EVENT = "youtube:watch-navigation-transition-finished";
export const WATCH_NAVIGATION_TRANSITION_DURATION_MS = 550;
export const WATCH_RECOMMENDATION_TRANSITION_NAME = "watch-recommendation-player";
export const SHORTS_PLAYER_TRANSITION_NAME = "shorts-player";

export interface WatchNavigationPreparation {
  videoId: string;
  aspectRatio: number | null;
  maxPlayerHeight: number;
  createdAt: number;
}

export interface WatchNavigationTransition {
  videoId: string;
  aspectRatio: number | null;
  maxPlayerHeight: number;
  durationMs: number;
  createdAt: number;
  persistentVideo?: boolean;
  fromWatchRecommendation?: boolean;
  finished: boolean;
}

export function readWatchNavigationPreparation(videoId: string): WatchNavigationPreparation | null {
  if (typeof window === "undefined") return null;

  let stored: string | null;
  try {
    stored = sessionStorage.getItem(WATCH_NAVIGATION_PREPARATION_KEY);
  } catch (error) {
    console.error("No se pudo acceder a la preparación de watch:", error);
    return null;
  }
  if (!stored) return null;

  let preparation: WatchNavigationPreparation;
  try {
    preparation = JSON.parse(stored) as WatchNavigationPreparation;
  } catch (error) {
    console.error("No se pudo leer la preparación de watch:", error);
    clearWatchNavigationPreparation();
    return null;
  }

  const valid = preparation
    && typeof preparation.videoId === "string"
    && Number.isFinite(preparation.maxPlayerHeight)
    && Number.isFinite(preparation.createdAt)
    && (preparation.aspectRatio === null || (
      Number.isFinite(preparation.aspectRatio) && preparation.aspectRatio > 0
    ));

  if (!valid || Date.now() - preparation.createdAt > 15_000) {
    clearWatchNavigationPreparation();
    return null;
  }

  if (preparation.videoId !== videoId) {
    clearWatchNavigationPreparation();
    return null;
  }

  return preparation;
}

export function saveWatchNavigationPreparation(preparation: WatchNavigationPreparation) {
  sessionStorage.setItem(WATCH_NAVIGATION_PREPARATION_KEY, JSON.stringify(preparation));
}

export function clearWatchNavigationPreparation() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(WATCH_NAVIGATION_PREPARATION_KEY);
  } catch (error) {
    console.error("No se pudo limpiar la preparación de watch:", error);
  }
}

export function readWatchNavigationTransition(videoId: string): WatchNavigationTransition | null {
  if (typeof window === "undefined") return null;

  let stored: string | null;
  try {
    stored = sessionStorage.getItem(WATCH_NAVIGATION_TRANSITION_KEY);
  } catch (error) {
    console.error("No se pudo acceder al estado de la transición a watch:", error);
    return null;
  }
  if (!stored) return null;

  let transition: WatchNavigationTransition;
  try {
    transition = JSON.parse(stored) as WatchNavigationTransition;
  } catch (error) {
    console.error("No se pudo leer el estado de la transición a watch:", error);
    try {
      sessionStorage.removeItem(WATCH_NAVIGATION_TRANSITION_KEY);
    } catch (storageError) {
      console.error("No se pudo limpiar el estado de la transición a watch:", storageError);
    }
    return null;
  }

  const valid = transition
    && typeof transition.videoId === "string"
    && typeof transition.finished === "boolean"
    && Number.isFinite(transition.maxPlayerHeight)
    && Number.isFinite(transition.durationMs)
    && Number.isFinite(transition.createdAt)
    && (transition.persistentVideo === undefined || typeof transition.persistentVideo === "boolean")
    && (transition.fromWatchRecommendation === undefined || typeof transition.fromWatchRecommendation === "boolean")
    && (transition.aspectRatio === null || (
      Number.isFinite(transition.aspectRatio) && transition.aspectRatio > 0
    ));

  if (!valid || Date.now() - transition.createdAt > 15_000) {
    try {
      sessionStorage.removeItem(WATCH_NAVIGATION_TRANSITION_KEY);
    } catch (error) {
      console.error("No se pudo limpiar el estado de la transición a watch:", error);
    }
    return null;
  }

  return transition.videoId === videoId ? transition : null;
}

export function saveWatchNavigationTransition(transition: WatchNavigationTransition) {
  sessionStorage.setItem(WATCH_NAVIGATION_TRANSITION_KEY, JSON.stringify(transition));
}

export function finishWatchNavigationTransition(videoId: string) {
  const transition = readWatchNavigationTransition(videoId);
  if (transition) {
    try {
      saveWatchNavigationTransition({ ...transition, finished: true });
    } catch (error) {
      console.error("No se pudo marcar como terminada la transición a watch:", error);
    }
  }
  window.dispatchEvent(new CustomEvent(WATCH_NAVIGATION_TRANSITION_EVENT, {
    detail: { videoId },
  }));
}

export function clearWatchNavigationTransition(videoId: string) {
  const transition = readWatchNavigationTransition(videoId);
  if (!transition) return;
  try {
    sessionStorage.removeItem(WATCH_NAVIGATION_TRANSITION_KEY);
  } catch (error) {
    console.error("No se pudo limpiar el estado de la transición a watch:", error);
  }
}
