const configuredApiBase = process.env.NEXT_PUBLIC_API_URL?.trim();
const fallbackApiBase = "http://localhost:3001/api/v1";

function isLoopback(hostname: string) {
  return ["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(hostname.toLowerCase());
}

export function getApiBase() {
  const fallback = configuredApiBase || fallbackApiBase;
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") return fallback;

  const pageHost = window.location.hostname;
  if (!configuredApiBase) return `${window.location.protocol}//${pageHost}:3001/api/v1`;

  try {
    const configured = new URL(configuredApiBase);
    if (isLoopback(configured.hostname) && !isLoopback(pageHost)) {
      configured.hostname = pageHost;
      return configured.toString().replace(/\/$/, "");
    }
  } catch {
    return fallback;
  }
  return configuredApiBase;
}

export function getApiOrigin() {
  return new URL(getApiBase()).origin;
}
