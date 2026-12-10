import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { initDatabase } from "@/db";
import { seedDatabase } from "@/db/seed/seedDatabase";

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        initDatabase();
        await seedDatabase();
      } catch (e) {
        console.error("Database startup failed", e);
      } finally {
        setReady(true);
        SplashScreen.hideAsync().catch(() => {});
      }
    })();
  }, []);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: "#FBF6EE" }} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="dish/[id]" />
      <Stack.Screen name="budget-history" />
      <Stack.Screen name="health-allergies" />
    </Stack>
  );
}
