export type ShortsViewport = "mobile" | "tablet" | "monitor";
export type ShortsLayoutStatus = "loading" | "error" | "ready";

export type ShortsCinematicMode = "off" | "segmentado" | "anillo" | "pegado";

export interface ShortsCinematicState {
  enabled: boolean;
  mode: ShortsCinematicMode;
  centerColor: string;
  leftColor: string;
  rightColor: string;
  topColor: string;
  bottomColor: string;
  topLeftColor: string;
  topRightColor: string;
  bottomLeftColor: string;
  bottomRightColor: string;
}

export interface ShortsLayoutProps {
  status: ShortsLayoutStatus;
  error: string | null;
  slug: string;
  backendUrl: string;
  poster?: string;
  videoTitle: string;
  channelName: string;
  channelAvatar: string;
  channelSlug: string;
  videoDescription: string;
  likes: string;
  comments: string;
  initialTime: number | null;
  aspectRatio: number;
  maxPlayerHeight: number;
  onAspectRatioChange: (aspectRatio: number) => void;
  cinematicState: ShortsCinematicState;
  onCinematicStateChange: (state: ShortsCinematicState) => void;
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onPause: (currentTime: number, duration: number) => void;
  onSeeked: (currentTime: number, duration: number) => void;
  onEnded: (currentTime: number, duration: number) => void;
  onBack: () => void;
  shareModalOpen: boolean;
  onShareOpen: () => void;
  onShareClose: () => void;
  currentTimeParam: string | null;
}