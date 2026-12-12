import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { registerDevice } from "./api";

// Show alerts even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const CHANNEL = "alerts";

/**
 * Asks for permission and registers this phone's Expo push token with the backend.
 * Returns { ok, denied, reason }.
 */
export async function registerForPush() {
  if (Platform.OS === "android") {
    // Best effort: some devices/Expo Go builds reject channel creation. Alerts still work
    // on the default channel, so never let this stop the rest of the setup.
    try {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: "Zone alerts",
        importance: Notifications.AndroidImportance.MAX,
      });
    } catch {
      // ignore
    }
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== "granted") {
    return {
      ok: false,
      denied: true,
      reason:
        "Notification permission was denied. Enable it in phone settings.",
    };
  }
  if (!Device.isDevice) {
    return {
      ok: false,
      denied: false,
      reason:
        "Push needs a real phone. Showing in-app alerts while the app is open.",
    };
  }

  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    await registerDevice(data);
    return { ok: true, denied: false, reason: "Push notifications are on." };
  } catch (e) {
    return {
      ok: false,
      denied: false,
      reason: `Push unavailable (${e?.message || e}). Showing in-app alerts while the app is open. Use a development build for background push.`,
    };
  }
}

/** Local notification, used as the fallback when remote push isn't available (e.g. Expo Go). */
export async function showLocalAlert(event) {
  return Notifications.scheduleNotificationAsync({
    content: { title: "Person in zone", body: event.message, sound: "default" },
    trigger: Platform.OS === "android" ? { channelId: CHANNEL } : null,
  });
}
