import "server-only";

const DEFAULT_NGINX_ORIGIN = "http://127.0.0.1:8081";

export function resolveNginxBackendUrl(path: string) {
  const nginxOrigin = process.env.NGINX_API_URL || DEFAULT_NGINX_ORIGIN;
  const baseUrl = new URL(nginxOrigin);

  if (
    !["http:", "https:"].includes(baseUrl.protocol) ||
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.pathname !== "/" ||
    baseUrl.search ||
    baseUrl.hash ||
    !path.startsWith("/api/") ||
    path.includes("\\") ||
    path.includes("?") ||
    path.includes("#") ||
    path.split("/").some((segment) => /^\.{1,2}$/.test(segment) || /^%2e(?:%2e)?$/i.test(segment))
  ) {
    throw new Error("NGINX_API_URL o la ruta del backend no es válida.");
  }

  return new URL(`/bak${path}`, baseUrl.origin);
}
