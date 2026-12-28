export type BrowserCinematicLightingState = {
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
	geometry?: BrowserCinematicLightingGeometry;
};

export type BrowserCinematicLightingPoint = {
	x: number;
	y: number;
};

export type BrowserCinematicLightingGeometry = {
	sourceWidth: number;
	sourceHeight: number;
	glowOffset: number;
	glowThickness: number;
	points: {
		center: BrowserCinematicLightingPoint;
		left: BrowserCinematicLightingPoint;
		right: BrowserCinematicLightingPoint;
		top: BrowserCinematicLightingPoint;
		bottom: BrowserCinematicLightingPoint;
		topLeft: BrowserCinematicLightingPoint;
		topRight: BrowserCinematicLightingPoint;
		bottomLeft: BrowserCinematicLightingPoint;
		bottomRight: BrowserCinematicLightingPoint;
	};
};

const CINEMATIC_SAMPLE_SIZE = 96;

type RgbColor = { red: number; green: number; blue: number };

function rgbToString({ red, green, blue }: RgbColor): string {
	return `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
}

export function createCinematicLightingGeometry(
	bounds: Pick<DOMRectReadOnly, "x" | "y" | "width" | "height">,
	glowOffset: number,
	glowThickness: number,
): BrowserCinematicLightingGeometry {
	const sourceWidth = window.innerWidth;
	const sourceHeight = window.innerHeight;
	const left = bounds.x;
	const right = bounds.x + bounds.width;
	const top = bounds.y;
	const bottom = bounds.y + bounds.height;
	const centerX = bounds.x + bounds.width / 2;
	const centerY = bounds.y + bounds.height / 2;

	return {
		sourceWidth,
		sourceHeight,
		glowOffset,
		glowThickness,
		points: {
			center: { x: centerX, y: centerY },
			left: { x: left - glowOffset, y: centerY },
			right: { x: right + glowOffset, y: centerY },
			top: { x: centerX, y: top - glowOffset },
			bottom: { x: centerX, y: bottom + glowOffset },
			topLeft: { x: left - glowOffset, y: top - glowOffset },
			topRight: { x: right + glowOffset, y: top - glowOffset },
			bottomLeft: { x: left - glowOffset, y: bottom + glowOffset },
			bottomRight: { x: right + glowOffset, y: bottom + glowOffset },
		},
	};
}

export function createCinematicLightingState(
	image: HTMLImageElement,
	geometry?: BrowserCinematicLightingGeometry,
): BrowserCinematicLightingState {
	if (!image.complete || image.naturalWidth === 0 || image.naturalHeight === 0) {
		throw new Error("La portada todavía no está disponible para analizar sus colores.");
	}

	const canvas = document.createElement("canvas");
	canvas.width = CINEMATIC_SAMPLE_SIZE;
	canvas.height = Math.max(1, Math.round(CINEMATIC_SAMPLE_SIZE * image.naturalHeight / image.naturalWidth));
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) throw new Error("No se pudo iniciar el muestreo de color de la portada.");

	context.drawImage(image, 0, 0, canvas.width, canvas.height);
	const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);

	function sample(xRatio: number, yRatio: number): RgbColor {
		const centerX = Math.round(xRatio * (width - 1));
		const centerY = Math.round(yRatio * (height - 1));
		const radius = 2;
		let red = 0;
		let green = 0;
		let blue = 0;
		let count = 0;

		for (let y = Math.max(0, centerY - radius); y <= Math.min(height - 1, centerY + radius); y += 1) {
			for (let x = Math.max(0, centerX - radius); x <= Math.min(width - 1, centerX + radius); x += 1) {
				const offset = (y * width + x) * 4;
				const opacity = data[offset + 3] / 255;
				red += data[offset] * opacity;
				green += data[offset + 1] * opacity;
				blue += data[offset + 2] * opacity;
				count += 1;
			}
		}

		return count > 0
			? { red: red / count, green: green / count, blue: blue / count }
			: { red: 24, green: 24, blue: 24 };
	}

	function average(colors: RgbColor[]): RgbColor {
		return {
			red: colors.reduce((sum, color) => sum + color.red, 0) / colors.length,
			green: colors.reduce((sum, color) => sum + color.green, 0) / colors.length,
			blue: colors.reduce((sum, color) => sum + color.blue, 0) / colors.length,
		};
	}

	const topLeftColor = sample(0.08, 0.08);
	const topColor = sample(0.5, 0.08);
	const topRightColor = sample(0.92, 0.08);
	const leftMiddleColor = sample(0.08, 0.5);
	const centerColor = sample(0.5, 0.5);
	const rightMiddleColor = sample(0.92, 0.5);
	const bottomLeftColor = sample(0.08, 0.92);
	const bottomColor = sample(0.5, 0.92);
	const bottomRightColor = sample(0.92, 0.92);
	const leftColor = average([topLeftColor, leftMiddleColor, bottomLeftColor]);
	const rightColor = average([topRightColor, rightMiddleColor, bottomRightColor]);

	return {
		enabled: true,
		mode: "anillo",
		centerColor: rgbToString(centerColor),
		leftColor: rgbToString(leftColor),
		rightColor: rgbToString(rightColor),
		topColor: rgbToString(topColor),
		bottomColor: rgbToString(bottomColor),
		topLeftColor: rgbToString(topLeftColor),
		topRightColor: rgbToString(topRightColor),
		bottomLeftColor: rgbToString(bottomLeftColor),
		bottomRightColor: rgbToString(bottomRightColor),
		geometry,
	};
}

export function syncCinematicLighting(
	state: BrowserCinematicLightingState,
	enabled = true,
): void {
	if (!enabled) {
		window.browserCinematicLighting?.setState(null);
		return;
	}

	window.browserCinematicLighting?.setState(state);
}

export function clearCinematicLighting(): void {
	window.browserCinematicLighting?.setState(null);
}
