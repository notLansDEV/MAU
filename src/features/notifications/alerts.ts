import * as Notifications from "expo-notifications";
import { Platform, Vibration } from "react-native";

import { loadSettings } from "@/features/settings/settingsStore";

let channelReady = false;

async function ensureReminderChannel() {
  if (channelReady || Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync("reminders", {
      name: "Reminders",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      enableVibrate: true,
    });
    channelReady = true;
  } catch {
    // ignore
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.status === "granted") return true;
    const req = await Notifications.requestPermissionsAsync();
    return req.status === "granted";
  } catch {
    return false;
  }
}

type ReminderOptions = {
  title: string;
  body: string;
  /** When true, respect the user's vibrateOnAlert setting. Defaults to true. */
  vibrate?: boolean;
};

export async function sendReminderNotification(options: ReminderOptions) {
  const settings = await loadSettings().catch(() => null);
  const shouldVibrate = options.vibrate !== false && (settings?.vibrateOnAlert ?? true);

  if (shouldVibrate) {
    try {
      Vibration.vibrate([0, 250, 120, 250]);
    } catch {
      // ignore
    }
  }

  try {
    await ensureReminderChannel();
    const granted = await ensureNotificationPermission();
    if (!granted) return false;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: options.title,
        body: options.body,
        sound: "default",
        ...(Platform.OS === "android" ? { channelId: "reminders" } : {}),
      },
      trigger: null,
    });
    return true;
  } catch (e) {
    console.warn("Failed to send reminder notification", e);
    return false;
  }
}

export function vibrateAlert(enabled: boolean) {
  if (!enabled) return;
  try {
    Vibration.vibrate([0, 250, 120, 250]);
  } catch {
    // ignore
  }
}
