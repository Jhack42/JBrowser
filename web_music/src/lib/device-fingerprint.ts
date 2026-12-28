export async function getDeviceData(): Promise<{
	deviceFingerprint: string;
	deviceInfo: Record<string, string>;
}> {
	const components = [
		navigator.userAgent,
		navigator.language,
		screen.colorDepth,
		screen.width,
		screen.height,
		new Date().getTimezoneOffset(),
	].join("|");

	let hash = 0;
	for (let index = 0; index < components.length; index += 1) {
		hash = (hash << 5) - hash + components.charCodeAt(index);
		hash &= hash;
	}

	return {
		deviceFingerprint: `fp_${Math.abs(hash).toString(36)}_${Date.now()}`,
		deviceInfo: {
			userAgent: navigator.userAgent,
			language: navigator.language,
			timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
			screenResolution: `${screen.width}x${screen.height}`,
		},
	};
}