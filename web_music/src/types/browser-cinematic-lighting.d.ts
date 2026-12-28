type BrowserCinematicLightingState = {
	enabled: boolean;
	mode: "off" | "segmentado" | "anillo" | "pegado";
	centerColor: string;
	leftColor: string;
	rightColor: string;
	topColor: string;
	bottomColor: string;
	topLeftColor: string;
	topRightColor: string;
	bottomLeftColor: string;
	bottomRightColor: string;
};

declare global {
	interface Window {
		browserCinematicLighting?: {
			setState: (state: BrowserCinematicLightingState | null) => void;
		};
	}
}

export {};
