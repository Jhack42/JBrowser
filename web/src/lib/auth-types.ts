export interface GoogleAccount {
  id: string;
  email: string;
  name: string;
  avatar: string;
  roles: string[];
  channels: UserChannel[];
  watchHistory: WatchHistoryItem[];
}

export interface UserChannel {
  id: string;
  canalId?: number; // ID numérico del canal para APIs
  accountId: string;
  name: string;
  handle: string;
  avatar: string;
  banner?: string;
  description?: string;
  subscribersCount: number | null;
  videosCount: number | null;
  totalViews: number | null;
  createdAt: string;
  isActive?: boolean;
}

export interface WatchHistoryItem {
  id: string;
  videoId: string;
  videoTitle: string;
  videoThumbnail: string;
  channelName: string;
  channelAvatar: string;
  channelId: string;
  duration: string;
  watchedAt: string;
  watchedPercent: number;
}

export interface StudioVideo {
  id: string;
  channelId: string;
  title: string;
  thumbnail: string;
  duration: string;
  visibility: 'public' | 'private' | 'unlisted';
  restriction: 'none' | 'copyright' | 'age';
  publishedAt: string;
  views: number;
  comments: number;
  likes: number;
  status: 'published' | 'uploaded' | 'draft' | 'processing';
}

export interface AuthState {
  account: GoogleAccount | null;
  activeChannel: UserChannel | null;
  isLoggedIn: boolean;
  isLoading: boolean;
  needsChannelSelection: boolean;
}

export const MOCK_ACCOUNTS: GoogleAccount[] = [
  {
    id: "acc1",
    email: "jhack@gmail.com",
    name: "Jhack Caceres",
    avatar: "https://api.dicebear.com/9.x/initials/svg?seed=JC&backgroundColor=7c3aed",
    roles: [],
    watchHistory: [
      {
        id: "wh1",
        videoId: "v1",
        videoTitle: "Building a Full-Stack App in 2026 - Complete Guide",
        videoThumbnail: "https://picsum.photos/seed/v1/640/360",
        channelName: "TechVision",
        channelAvatar: "https://api.dicebear.com/9.x/initials/svg?seed=TV&backgroundColor=ff0000",
        channelId: "ch1",
        duration: "24:15",
        watchedAt: "2026-03-09T20:00:00Z",
        watchedPercent: 85,
      },
      {
        id: "wh2",
        videoId: "v5",
        videoTitle: "The Mystery of Dark Matter Explained",
        videoThumbnail: "https://picsum.photos/seed/v5/640/360",
        channelName: "ScienceNow",
        channelAvatar: "https://api.dicebear.com/9.x/initials/svg?seed=SN&backgroundColor=059669",
        channelId: "ch5",
        duration: "21:08",
        watchedAt: "2026-03-09T18:30:00Z",
        watchedPercent: 100,
      },
      {
        id: "wh3",
        videoId: "v7",
        videoTitle: "Champions League Final Highlights 2026",
        videoThumbnail: "https://picsum.photos/seed/v7/640/360",
        channelName: "SportsCentral",
        channelAvatar: "https://api.dicebear.com/9.x/initials/svg?seed=SC&backgroundColor=dc2626",
        channelId: "ch7",
        duration: "10:15",
        watchedAt: "2026-03-08T22:15:00Z",
        watchedPercent: 60,
      },
      {
        id: "wh4",
        videoId: "v13",
        videoTitle: "Quantum Computing in 15 Minutes",
        videoThumbnail: "https://picsum.photos/seed/v13/640/360",
        channelName: "ScienceNow",
        channelAvatar: "https://api.dicebear.com/9.x/initials/svg?seed=SN&backgroundColor=059669",
        channelId: "ch5",
        duration: "15:44",
        watchedAt: "2026-03-08T19:00:00Z",
        watchedPercent: 100,
      },
      {
        id: "wh5",
        videoId: "v2",
        videoTitle: "Top 10 Games of the Year - You Won't Believe #1",
        videoThumbnail: "https://picsum.photos/seed/v2/640/360",
        channelName: "GamersHQ",
        channelAvatar: "https://api.dicebear.com/9.x/initials/svg?seed=GH&backgroundColor=7c3aed",
        channelId: "ch2",
        duration: "18:42",
        watchedAt: "2026-03-07T14:00:00Z",
        watchedPercent: 40,
      },
    ],
    channels: [
      {
        id: "uch1",
        accountId: "acc1",
        name: "Jhack",
        handle: "@jhack1684",
        avatar: "https://api.dicebear.com/9.x/initials/svg?seed=JH&backgroundColor=6366f1",
        banner: "https://picsum.photos/seed/ucbanner1/1200/200",
        description: "Mi canal personal de tecnología y gaming.",
        subscribersCount: 5,
        videosCount: 8,
        totalViews: 1240,
        createdAt: "2023-01-15",
      },
      {
        id: "uch2",
        accountId: "acc1",
        name: "test",
        handle: "@test_channel",
        avatar: "https://api.dicebear.com/9.x/initials/svg?seed=TC&backgroundColor=ea580c",
        description: "Canal de prueba.",
        subscribersCount: 0,
        videosCount: 2,
        totalViews: 15,
        createdAt: "2024-06-01",
      },
    ],
  },
];

export const MOCK_STUDIO_VIDEOS: Record<string, StudioVideo[]> = {
  uch1: [
    {
      id: "sv1",
      channelId: "uch1",
      title: "R Machine Learning",
      thumbnail: "https://picsum.photos/seed/sv1/640/360",
      duration: "0:56",
      visibility: "public",
      restriction: "none",
      publishedAt: "2024-11-12",
      views: 36,
      comments: 0,
      likes: 1,
      status: "published",
    },
    {
      id: "sv2",
      channelId: "uch1",
      title: "K",
      thumbnail: "https://picsum.photos/seed/sv2/640/360",
      duration: "0:39",
      visibility: "public",
      restriction: "copyright",
      publishedAt: "2024-11-06",
      views: 93,
      comments: 0,
      likes: 1,
      status: "published",
    },
    {
      id: "sv3",
      channelId: "uch1",
      title: "Encuentro de Ideas en Economía y Finanzas",
      thumbnail: "https://picsum.photos/seed/sv3/640/360",
      duration: "3:32:27",
      visibility: "private",
      restriction: "none",
      publishedAt: "2024-01-20",
      views: 1,
      comments: 0,
      likes: 0,
      status: "uploaded",
    },
    {
      id: "sv4",
      channelId: "uch1",
      title: "Parte 6",
      thumbnail: "https://picsum.photos/seed/sv4/640/360",
      duration: "3:36:23",
      visibility: "private",
      restriction: "copyright",
      publishedAt: "2024-01-20",
      views: 0,
      comments: 0,
      likes: 0,
      status: "uploaded",
    },
    {
      id: "sv5",
      channelId: "uch1",
      title: "Parte 5",
      thumbnail: "https://picsum.photos/seed/sv5/640/360",
      duration: "4:04:12",
      visibility: "private",
      restriction: "none",
      publishedAt: "2024-01-20",
      views: 0,
      comments: 0,
      likes: 0,
      status: "uploaded",
    },
    {
      id: "sv6",
      channelId: "uch1",
      title: "Parte 4",
      thumbnail: "https://picsum.photos/seed/sv6/640/360",
      duration: "1:25:18",
      visibility: "private",
      restriction: "none",
      publishedAt: "2024-01-20",
      views: 1,
      comments: 0,
      likes: 0,
      status: "uploaded",
    },
    {
      id: "sv7",
      channelId: "uch1",
      title: "Parte 3",
      thumbnail: "https://picsum.photos/seed/sv7/640/360",
      duration: "19:36",
      visibility: "private",
      restriction: "none",
      publishedAt: "2024-01-20",
      views: 0,
      comments: 0,
      likes: 0,
      status: "uploaded",
    },
    {
      id: "sv8",
      channelId: "uch1",
      title: "Parte 2",
      thumbnail: "https://picsum.photos/seed/sv8/640/360",
      duration: "21:03",
      visibility: "private",
      restriction: "copyright",
      publishedAt: "2024-01-20",
      views: 0,
      comments: 0,
      likes: 0,
      status: "uploaded",
    },
  ],
  uch2: [
    {
      id: "sv9",
      channelId: "uch2",
      title: "Video de prueba 1",
      thumbnail: "https://picsum.photos/seed/sv9/640/360",
      duration: "5:22",
      visibility: "private",
      restriction: "none",
      publishedAt: "2024-06-10",
      views: 8,
      comments: 0,
      likes: 0,
      status: "uploaded",
    },
    {
      id: "sv10",
      channelId: "uch2",
      title: "Video de prueba 2",
      thumbnail: "https://picsum.photos/seed/sv10/640/360",
      duration: "3:15",
      visibility: "private",
      restriction: "none",
      publishedAt: "2024-06-12",
      views: 7,
      comments: 0,
      likes: 0,
      status: "uploaded",
    },
  ],
};

