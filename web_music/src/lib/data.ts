export interface Song {
	id: string;
	title: string;
	artist: string;
	album: string;
	cover: string;
	duration: string;
	durationSeconds: number;
	audioUrl?: string;
}

export interface Playlist {
	id: string;
	title: string;
	description: string;
	cover: string;
	songCount: number;
}

export interface Artist {
	id: string;
	name: string;
	image: string;
	subscribers: string;
}

const COVERS = [
	"https://picsum.photos/seed/song1/300/300",
	"https://picsum.photos/seed/song2/300/300",
	"https://picsum.photos/seed/song3/300/300",
	"https://picsum.photos/seed/song4/300/300",
	"https://picsum.photos/seed/song5/300/300",
	"https://picsum.photos/seed/song6/300/300",
	"https://picsum.photos/seed/song7/300/300",
	"https://picsum.photos/seed/song8/300/300",
	"https://picsum.photos/seed/song9/300/300",
	"https://picsum.photos/seed/song10/300/300",
	"https://picsum.photos/seed/song11/300/300",
	"https://picsum.photos/seed/song12/300/300",
];

const ARTIST_IMAGES = [
	"https://picsum.photos/seed/artist1/300/300",
	"https://picsum.photos/seed/artist2/300/300",
	"https://picsum.photos/seed/artist3/300/300",
	"https://picsum.photos/seed/artist4/300/300",
	"https://picsum.photos/seed/artist5/300/300",
	"https://picsum.photos/seed/artist6/300/300",
];

export const quickPickSongs: Song[] = [
	{ id: "0", title: "Good Looking", artist: "Suki Waterhouse", album: "Good Looking", cover: "https://picsum.photos/seed/goodlooking/300/300", duration: "3:25", durationSeconds: 205, audioUrl: "/music/Good Looking.m4a" },
	{ id: "1", title: "Blinding Lights", artist: "The Weeknd", album: "After Hours", cover: COVERS[0], duration: "3:20", durationSeconds: 200 },
	{ id: "2", title: "Levitating", artist: "Dua Lipa", album: "Future Nostalgia", cover: COVERS[1], duration: "3:23", durationSeconds: 203 },
	{ id: "3", title: "Save Your Tears", artist: "The Weeknd", album: "After Hours", cover: COVERS[2], duration: "3:35", durationSeconds: 215 },
	{ id: "4", title: "Stay", artist: "The Kid LAROI & Justin Bieber", album: "F*CK LOVE 3", cover: COVERS[3], duration: "2:21", durationSeconds: 141 },
	{ id: "5", title: "Heat Waves", artist: "Glass Animals", album: "Dreamland", cover: COVERS[4], duration: "3:58", durationSeconds: 238 },
	{ id: "6", title: "Peaches", artist: "Justin Bieber", album: "Justice", cover: COVERS[5], duration: "3:18", durationSeconds: 198 },
];

export const trendingSongs: Song[] = [
	{ id: "7", title: "As It Was", artist: "Harry Styles", album: "Harry's House", cover: COVERS[6], duration: "2:47", durationSeconds: 167 },
	{ id: "8", title: "About Damn Time", artist: "Lizzo", album: "Special", cover: COVERS[7], duration: "3:13", durationSeconds: 193 },
	{ id: "9", title: "Running Up That Hill", artist: "Kate Bush", album: "Hounds of Love", cover: COVERS[8], duration: "4:58", durationSeconds: 298 },
	{ id: "10", title: "Bad Habit", artist: "Steve Lacy", album: "Gemini Rights", cover: COVERS[9], duration: "3:52", durationSeconds: 232 },
	{ id: "11", title: "Unholy", artist: "Sam Smith & Kim Petras", album: "Gloria", cover: COVERS[10], duration: "2:36", durationSeconds: 156 },
	{ id: "12", title: "Anti-Hero", artist: "Taylor Swift", album: "Midnights", cover: COVERS[11], duration: "3:20", durationSeconds: 200 },
];

export const newReleaseSongs: Song[] = [
	{ id: "13", title: "Flowers", artist: "Miley Cyrus", album: "Endless Summer Vacation", cover: "https://picsum.photos/seed/new1/300/300", duration: "3:20", durationSeconds: 200 },
	{ id: "14", title: "Kill Bill", artist: "SZA", album: "SOS", cover: "https://picsum.photos/seed/new2/300/300", duration: "2:33", durationSeconds: 153 },
	{ id: "15", title: "Calm Down", artist: "Rema & Selena Gomez", album: "Rave & Roses", cover: "https://picsum.photos/seed/new3/300/300", duration: "3:59", durationSeconds: 239 },
	{ id: "16", title: "Creepin'", artist: "Metro Boomin & The Weeknd", album: "Heroes & Villains", cover: "https://picsum.photos/seed/new4/300/300", duration: "3:41", durationSeconds: 221 },
	{ id: "17", title: "Boy's a Liar Pt. 2", artist: "PinkPantheress & Ice Spice", album: "Single", cover: "https://picsum.photos/seed/new5/300/300", duration: "1:57", durationSeconds: 117 },
	{ id: "18", title: "Die For You", artist: "The Weeknd & Ariana Grande", album: "Starboy", cover: "https://picsum.photos/seed/new6/300/300", duration: "4:01", durationSeconds: 241 },
];

export const featuredPlaylists: Playlist[] = [
	{ id: "p1", title: "Today's Hits", description: "The biggest songs right now", cover: "https://picsum.photos/seed/pl1/300/300", songCount: 50 },
	{ id: "p2", title: "Chill Vibes", description: "Kick back and relax", cover: "https://picsum.photos/seed/pl2/300/300", songCount: 40 },
	{ id: "p3", title: "Workout Energy", description: "Power up your workout", cover: "https://picsum.photos/seed/pl3/300/300", songCount: 35 },
	{ id: "p4", title: "Late Night Drive", description: "Perfect for the road", cover: "https://picsum.photos/seed/pl4/300/300", songCount: 30 },
	{ id: "p5", title: "Indie Discovery", description: "Fresh indie tracks", cover: "https://picsum.photos/seed/pl5/300/300", songCount: 45 },
	{ id: "p6", title: "Throwback Jams", description: "Hits from the past", cover: "https://picsum.photos/seed/pl6/300/300", songCount: 60 },
];

export const featuredArtists: Artist[] = [
	{ id: "a1", name: "The Weeknd", image: ARTIST_IMAGES[0], subscribers: "72M" },
	{ id: "a2", name: "Dua Lipa", image: ARTIST_IMAGES[1], subscribers: "45M" },
	{ id: "a3", name: "Harry Styles", image: ARTIST_IMAGES[2], subscribers: "38M" },
	{ id: "a4", name: "Taylor Swift", image: ARTIST_IMAGES[3], subscribers: "55M" },
	{ id: "a5", name: "Bad Bunny", image: ARTIST_IMAGES[4], subscribers: "62M" },
	{ id: "a6", name: "SZA", image: ARTIST_IMAGES[5], subscribers: "28M" },
];
