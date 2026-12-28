/**
 * Device Fingerprinting Utility
 * Generates a unique fingerprint for the device and collects device information
 * 
 * @deprecated Use hooks from @/hooks instead (useDeviceDetection, useIPDetection, useLocationDetection, getDeviceFingerprintAsync)
 */

export interface DeviceInfo {
  deviceName: string;
  deviceType: string;
  osName: string;
  osVersion: string;
  browserName: string;
  browserVersion: string;
  userAgent: string;
  ipAddress?: string;
  country?: string;
  countryCode?: string;
  city?: string;
  region?: string;
  timezone: string;
  latitude?: number;
  longitude?: number;
  screenResolution: string;
  language: string;
}

/**
 * Generate a device fingerprint based on browser characteristics
 */
export function generateDeviceFingerprint(): string {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  
  let fingerprint = '';
  
  // Canvas fingerprinting
  if (ctx) {
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillText('Device Fingerprint', 2, 2);
    fingerprint += canvas.toDataURL();
  }
  
  // Combine various browser properties
  const components = [
    navigator.userAgent,
    navigator.language,
    screen.colorDepth,
    screen.width,
    screen.height,
    new Date().getTimezoneOffset(),
    !!window.sessionStorage,
    !!window.localStorage,
  ];
  
  const componentString = components.join('|');
  
  // Simple hash function
  let hash = 0;
  for (let i = 0; i < componentString.length; i++) {
    const char = componentString.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  
  return `fp_${Math.abs(hash).toString(36)}_${Date.now()}`;
}

/**
 * Detect browser name and version
 */
function detectBrowser(): { name: string; version: string } {
  const ua = navigator.userAgent;
  
  if (ua.includes('Firefox/')) {
    const version = ua.match(/Firefox\/(\d+\.\d+)/)?.[1] || 'Unknown';
    return { name: 'Firefox', version };
  }
  
  if (ua.includes('Edg/')) {
    const version = ua.match(/Edg\/(\d+\.\d+)/)?.[1] || 'Unknown';
    return { name: 'Edge', version };
  }
  
  if (ua.includes('Chrome/') && !ua.includes('Edg/')) {
    const version = ua.match(/Chrome\/(\d+\.\d+)/)?.[1] || 'Unknown';
    return { name: 'Chrome', version };
  }
  
  if (ua.includes('Safari/') && !ua.includes('Chrome/')) {
    const version = ua.match(/Version\/(\d+\.\d+)/)?.[1] || 'Unknown';
    return { name: 'Safari', version };
  }
  
  return { name: 'Unknown', version: 'Unknown' };
}

/**
 * Detect OS name and version
 */
function detectOS(): { name: string; version: string } {
  const ua = navigator.userAgent;
  
  if (ua.includes('Windows NT 10.0')) return { name: 'Windows', version: '10' };
  if (ua.includes('Windows NT 6.3')) return { name: 'Windows', version: '8.1' };
  if (ua.includes('Windows NT 6.2')) return { name: 'Windows', version: '8' };
  if (ua.includes('Windows NT 6.1')) return { name: 'Windows', version: '7' };
  if (ua.includes('Windows')) return { name: 'Windows', version: 'Unknown' };
  
  if (ua.includes('Mac OS X')) {
    const version = ua.match(/Mac OS X (\d+[._]\d+)/)?.[1]?.replace('_', '.') || 'Unknown';
    return { name: 'macOS', version };
  }
  
  if (ua.includes('Android')) {
    const version = ua.match(/Android (\d+\.\d+)/)?.[1] || 'Unknown';
    return { name: 'Android', version };
  }
  
  if (ua.includes('iPhone') || ua.includes('iPad')) {
    const version = ua.match(/OS (\d+_\d+)/)?.[1]?.replace('_', '.') || 'Unknown';
    return { name: 'iOS', version };
  }
  
  if (ua.includes('Linux')) return { name: 'Linux', version: 'Unknown' };
  
  return { name: 'Unknown', version: 'Unknown' };
}

/**
 * Detect device type
 */
function detectDeviceType(): string {
  const ua = navigator.userAgent;
  
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
    return 'Tablet';
  }
  
  if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) {
    return 'Mobile';
  }
  
  return 'Desktop';
}

/**
 * Get geolocation (requires user permission)
 */
async function getGeolocation(): Promise<{ latitude?: number; longitude?: number }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({});
      return;
    }
    
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      () => {
        resolve({});
      },
      { timeout: 5000 }
    );
  });
}

/**
 * Collect comprehensive device information
 */
export async function collectDeviceInfo(): Promise<DeviceInfo> {
  const browser = detectBrowser();
  const os = detectOS();
  const deviceType = detectDeviceType();
  const geo = await getGeolocation();
  
  const deviceName = `${browser.name} on ${os.name}`;
  
  return {
    deviceName,
    deviceType,
    osName: os.name,
    osVersion: os.version,
    browserName: browser.name,
    browserVersion: browser.version,
    userAgent: navigator.userAgent,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screenResolution: `${screen.width}x${screen.height}`,
    language: navigator.language,
    ...geo,
  };
}

/**
 * Get device data for authentication
 * @deprecated Use getDeviceFingerprintAsync from @/hooks instead
 */
export async function getDeviceData(): Promise<{
  deviceFingerprint: string;
  deviceInfo: DeviceInfo;
}> {
  const deviceFingerprint = generateDeviceFingerprint();
  const deviceInfo = await collectDeviceInfo();
  
  return {
    deviceFingerprint,
    deviceInfo,
  };
}

/**
 * Get device data using new hooks (for compatibility)
 */
export async function getDeviceDataFromHooks(): Promise<{
  deviceFingerprint: string;
  deviceInfo: DeviceInfo;
}> {
  // Import dynamically to avoid circular dependencies
  const { useDeviceDetection } = await import('@/hooks/useDeviceDetection');
  const { getDeviceFingerprintAsync } = await import('@/hooks/generateDeviceFingerprint');
  
  const browserInfo = useDeviceDetection();
  const result = await getDeviceFingerprintAsync(browserInfo, null, null);
  
  return {
    deviceFingerprint: result.fingerprint,
    deviceInfo: result.deviceInfo as DeviceInfo,
  };
}
