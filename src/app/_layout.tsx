import { Stack } from "expo-router";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { DeviceEventEmitter, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Toaster } from "sonner-native";

import { initDatabase } from "@/db";
import { seedDatabase } from "@/db/seed/seedDatabase";
import OnboardingScreen from "@/features/onboarding/screens/OnboardingScreen";
import { loadSettings } from "@/features/settings/settingsStore";
import { ThemeProvider, useTheme } from "@/theme/ThemeProvider";

void SplashScreen.preventAutoHideAsync().catch(() => {});

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

function RootNavigator() {
  const { colorScheme, colors } = useTheme();
  const [ready, setReady] = useState(false);
  const [hasOnboarded, setHasOnboarded] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        initDatabase();
        await seedDatabase();
        const settings = await loadSettings();
        setHasOnboarded(settings.hasOnboarded === true);
      } catch (e) {
        console.error("Database startup failed", e);
      } finally {
        setReady(true);
        SplashScreen.hideAsync().catch(() => {});
      }
    })();
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener("mau:onboarding-reset", () => {
      setHasOnboarded(false);
    });
    return () => sub.remove();
  }, []);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: colors.surface }} />;
  }

  if (!hasOnboarded) {
    return (
      <>
        <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
        <OnboardingScreen onDone={() => setHasOnboarded(true)} />
        <Toaster enableStacking />
      </>
    );
  }

  return (
    <>
      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.surface },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="dish/[id]" />
        <Stack.Screen name="cook/[id]" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="suggest" />
      </Stack>
      <Toaster enableStacking />
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <RootNavigator />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
