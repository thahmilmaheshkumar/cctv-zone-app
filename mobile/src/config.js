import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "zone-guard-settings";

export const DEFAULTS = {
  baseUrl: "http://192.168.1.8:8000", // your PC / server running the FastAPI backend
  apiKey: "", // same value as the API_KEY env var on the backend (leave empty if unused)
};

let current = { ...DEFAULTS };

/** Loads saved settings. Resolves true if the user had saved settings before. */
export async function loadSettings() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      current = { ...DEFAULTS, ...JSON.parse(raw) };
      return true;
    }
  } catch {
    // fall through to defaults
  }
  return false;
}

export async function saveSettings(next) {
  current = { ...current, ...next };
  await AsyncStorage.setItem(KEY, JSON.stringify(current));
  return current;
}

export const getSettings = () => current;

export const theme = {
  bg: "#0b0f14",
  card: "#121923",
  border: "#1f2a37",
  text: "#e6edf3",
  muted: "#8b98a5",
  accent: "#3b82f6",
  ok: "#22c55e",
  danger: "#ef4444",
};
