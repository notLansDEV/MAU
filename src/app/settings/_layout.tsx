import { Stack } from "expo-router";

import { useTheme } from "@/theme/ThemeProvider";

export default function SettingsLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="health-allergies" />
      <Stack.Screen name="all-dishes" />
      <Stack.Screen name="changelog" />
    </Stack>
  );
}
