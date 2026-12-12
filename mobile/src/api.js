import { getSettings } from "./config";

function qs(params) {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

function base() {
  return getSettings().baseUrl.trim().replace(/\/+$/, "");
}

/** One long-lived MJPEG stream (server pushes frames). The key goes in the query string because an <img> can't send headers. */
export function streamUrl(
  cameraId,
  { width = 640, fps = 10, quality = 60 } = {},
) {
  const { apiKey } = getSettings();
  return `${base()}/cameras/${encodeURIComponent(cameraId)}/stream?${qs({ w: width, fps, q: quality, key: apiKey })}`;
}

async function request(path, options = {}, timeoutMs = 8000) {
  const { apiKey } = getSettings();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${base()}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (typeof body.detail === "string") detail = body.detail;
        else if (Array.isArray(body.detail))
          detail = body.detail.map((d) => d.msg).join(", ");
      } catch {
        // keep the generic message
      }
      throw new Error(detail);
    }
    return await res.json();
  } catch (e) {
    if (e.name === "AbortError") throw new Error("Server did not respond");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export const fetchCameras = () => request("/cameras");
export const saveZone = (cameraId, points) =>
  request(`/cameras/${encodeURIComponent(cameraId)}/zone`, {
    method: "PUT",
    body: JSON.stringify({ points }),
  });
export const registerDevice = (token) =>
  request("/devices", { method: "POST", body: JSON.stringify({ token }) });
export const fetchEvents = (after = 0) => request(`/events?after=${after}`);
export const sendTestNotification = () =>
  request("/test-notification", { method: "POST" });
