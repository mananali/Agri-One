const configuredApiBase = process.env.NEXT_PUBLIC_API_URL?.trim();
const fallbackApiBase = "https://agri-one-5mrb.onrender.com/api/v1";

function normalizeApiBase(value?: string) {
  const candidate = value?.trim();
  if (!candidate) return fallbackApiBase;
  if (candidate.startsWith("/")) return candidate.replace(/\/$/, "");
  try {
    const url = new URL(candidate);
    if (["http:", "https:"].includes(url.protocol)) return url.toString().replace(/\/$/, "");
  } catch { /* Try a host value without a URL scheme below. */ }
  try {
    const protocol = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(?:\/|$)/i.test(candidate) ? "http" : "https";
    return new URL(`${protocol}://${candidate}`).toString().replace(/\/$/, "");
  } catch { return fallbackApiBase; }
}

function isLoopback(hostname: string) {
  return ["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(hostname.toLowerCase());
}

export function getApiBase() {
  const fallback = normalizeApiBase(configuredApiBase);
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") return fallback;

  const pageHost = window.location.hostname;
  if (!configuredApiBase) return `${window.location.protocol}//${pageHost}:3001/api/v1`;

  try {
    const configured = new URL(fallback, window.location.origin);
    if (isLoopback(configured.hostname) && !isLoopback(pageHost)) {
      configured.hostname = pageHost;
      return configured.toString().replace(/\/$/, "");
    }
  } catch { return fallback; }
  return fallback;
}

export function getApiOrigin() {
  const base = getApiBase();
  const pageOrigin = typeof window === "undefined" ? fallbackApiBase : window.location.origin;
  try { return new URL(base, pageOrigin).origin; }
  catch { return new URL(fallbackApiBase).origin; }
}
