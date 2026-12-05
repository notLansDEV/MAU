import { Stack } from "expo-router";
import { useEffect } from "react";

import { initDatabase } from "@/db";

export default function RootLayout() {
  useEffect(() => {
    initDatabase();
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="dish/[id]" />
      <Stack.Screen name="budget-history" />
    </Stack>
  );
}
