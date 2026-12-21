import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Appearance, Platform, useColorScheme } from "react-native";
import * as ScreenOrientation from "expo-screen-orientation";

import { DarkColors, LightColors, type AppColors } from "@/constants/colors";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type ThemeMode,
} from "@/features/settings/settingsStore";

type ThemeContextValue = {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  colorScheme: "light" | "dark";
  colors: AppColors;
  isDark: boolean;
  autoRotate: boolean;
  setAutoRotate: (value: boolean) => void;
  ready: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

async function applyAutoRotate(enabled: boolean) {
  try {
    if (enabled) {
      await ScreenOrientation.unlockAsync();
    } else {
      await ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.PORTRAIT_UP,
      );
    }
  } catch (error) {
    console.warn("Failed to apply screen orientation", error);
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>(
    DEFAULT_SETTINGS.themeMode,
  );
  const [autoRotate, setAutoRotateState] = useState<boolean>(
    DEFAULT_SETTINGS.autoRotate,
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const settings = await loadSettings();
      if (cancelled) return;
      setThemeModeState(settings.themeMode ?? DEFAULT_SETTINGS.themeMode);
      setAutoRotateState(settings.autoRotate ?? DEFAULT_SETTINGS.autoRotate);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // Only force native scheme for explicit modes. On Android (especially Expo Go),
    // resetting with null can trigger a native crash in Appearance.setColorScheme.
    // System mode is still resolved in JS via useColorScheme().
    if (themeMode === "system") {
      if (Platform.OS !== "android") {
        try {
          (Appearance.setColorScheme as (scheme: "light" | "dark" | null) => void)(null);
        } catch (error) {
          console.warn("Failed to reset native color scheme", error);
        }
      }
      return;
    }

    try {
      Appearance.setColorScheme(themeMode);
    } catch (error) {
      console.warn("Failed to apply native color scheme", error);
    }
  }, [themeMode]);

  useEffect(() => {
    void applyAutoRotate(autoRotate);
  }, [autoRotate]);

  const persistPatch = useCallback(
    async (patch: Partial<{ themeMode: ThemeMode; autoRotate: boolean }>) => {
      try {
        const current = await loadSettings();
        await saveSettings({ ...current, ...patch });
      } catch (error) {
        console.warn("Failed to persist theme settings", error);
      }
    },
    [],
  );

  const setThemeMode = useCallback(
    (mode: ThemeMode) => {
      setThemeModeState(mode);
      void persistPatch({ themeMode: mode });
    },
    [persistPatch],
  );

  const setAutoRotate = useCallback(
    (value: boolean) => {
      setAutoRotateState(value);
      void persistPatch({ autoRotate: value });
      void applyAutoRotate(value);
    },
    [persistPatch],
  );

  const colorScheme: "light" | "dark" =
    themeMode === "system"
      ? systemScheme === "dark"
        ? "dark"
        : "light"
      : themeMode;

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeMode,
      setThemeMode,
      colorScheme,
      colors: colorScheme === "dark" ? DarkColors : LightColors,
      isDark: colorScheme === "dark",
      autoRotate,
      setAutoRotate,
      ready,
    }),
    [themeMode, setThemeMode, colorScheme, autoRotate, setAutoRotate, ready],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
