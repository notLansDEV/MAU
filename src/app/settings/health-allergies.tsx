import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, HeartPulse } from "lucide-react-native";
import {
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { type AppColors } from "@/constants/colors";
import { useTheme } from "@/theme/ThemeProvider";
import {
  ALLERGY_OPTIONS,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type AppSettings,
} from "@/features/settings/settingsStore";
import { toast } from "sonner-native";
import { Skeleton } from "@/components/Skeleton";

const isNewArchitecture = Boolean(
  (globalThis as { nativeFabricUIManager?: unknown }).nativeFabricUIManager,
);

if (
  Platform.OS === "android" &&
  !isNewArchitecture &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

function Radio({ checked }: { checked: boolean }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={[styles.radio, checked && styles.radioActive]}>
      {checked ? <View style={styles.radioDot} /> : null}
    </View>
  );
}

function RadioRow({
  title,
  description,
  checked,
  onPress,
}: {
  title: string;
  description: string;
  checked: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked }}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={onPress}
    >
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDescription}>{description}</Text>
      </View>
      <Radio checked={checked} />
    </Pressable>
  );
}

export default function HealthAllergiesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [customIngredient, setCustomIngredient] = useState("");
  const hydrated = useRef(false);
  const [initialLoading, setInitialLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = await loadSettings();
        if (cancelled) return;
        setSettings(loaded);
        hydrated.current = true;
      } finally {
        if (!cancelled) setInitialLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    void saveSettings(settings);
  }, [settings]);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const allOptions = useMemo(() => {
    const extras = [...(settings.customAllergies ?? []), ...settings.allergies].filter(
      (item) => !ALLERGY_OPTIONS.some((option) => option.toLowerCase() === item.toLowerCase())
    );
    const uniqueExtras = extras.filter(
      (item, index) => extras.findIndex((other) => other.toLowerCase() === item.toLowerCase()) === index
    );
    return [...ALLERGY_OPTIONS, ...uniqueExtras];
  }, [settings.allergies, settings.customAllergies]);

  const toggleAllergy = (option: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSettings((prev) => {
      const has = prev.allergies.some((item) => item.toLowerCase() === option.toLowerCase());
      return {
        ...prev,
        allergies: has
          ? prev.allergies.filter((item) => item.toLowerCase() !== option.toLowerCase())
          : [...prev.allergies, option],
      };
    });
  };

  const addCustomIngredient = () => {
    const trimmed = customIngredient.trim();
    if (!trimmed) return;

    const existing = allOptions.find(
      (option) => option.toLowerCase() === trimmed.toLowerCase()
    );
    const value = existing ?? trimmed;

    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSettings((prev) => {
      const alreadySelected = prev.allergies.some(
        (item) => item.toLowerCase() === value.toLowerCase()
      );
      const alreadySaved = (prev.customAllergies ?? []).some(
        (item) => item.toLowerCase() === value.toLowerCase()
      );
      const isBuiltIn = ALLERGY_OPTIONS.some(
        (option) => option.toLowerCase() === value.toLowerCase()
      );

      const next = {
        ...prev,
        allergies: alreadySelected ? prev.allergies : [...prev.allergies, value],
        customAllergies:
          alreadySaved || isBuiltIn
            ? prev.customAllergies ?? []
            : [...(prev.customAllergies ?? []), value],
      };

      void saveSettings(next);
      return next;
    });
    setCustomIngredient("");
    toast.success("Custom ingredient added");
  };

  const handleSavePreferences = async () => {
    await saveSettings(settings);
    toast.success("Preferences saved");
    router.back();
  };

  const selectedCount = settings.allergies.length;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.navBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backButton, pressed && styles.backButtonPressed]}
          onPress={() => router.back()}
          hitSlop={8}
        >
          <ChevronLeft color={colors.text} size={24} />
        </Pressable>
        <View style={styles.navTitleWrap}>
          <Text style={styles.navTitle}>Allergies &amp; Health</Text>
          <Text style={styles.navSubtitle}>Personalize your meal suggestions</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {initialLoading ? (
          <View style={{ gap: 14 }}>
            <Skeleton height={28} width="50%" radius={8} />
            <Skeleton height={220} radius={20} />
            <Skeleton height={28} width="40%" radius={8} />
            <Skeleton height={180} radius={20} />
          </View>
        ) : (
          <>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Food Allergies</Text>
          {selectedCount > 0 ? (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{selectedCount} selected</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <View style={styles.cardIntro}>
            <View style={styles.introIcon}>
              <HeartPulse color={colors.primary} size={20} />
            </View>
            <View style={styles.introTextWrap}>
              <Text style={styles.introTitle}>Ingredients to avoid</Text>
              <Text style={styles.introDescription}>
                Select anything you need to avoid. We’ll use this to filter dishes and highlight warnings.
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.chipSection}>
            <View style={styles.chipSectionHeader}>
              <Text style={styles.chipSectionTitle}>Common allergies</Text>
              {selectedCount > 0 ? (
                <Pressable
                  onPress={() => {
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                    update("allergies", []);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear all selected allergies"
                >
                  <Text style={styles.clearAllText}>Clear all</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.chipWrap}>
              {allOptions.map((option) => {
                const active = settings.allergies.some(
                  (item) => item.toLowerCase() === option.toLowerCase()
                );
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: active }}
                    accessibilityLabel={option}
                    style={({ pressed }) => [
                      styles.chip,
                      active && styles.chipActive,
                      pressed && styles.chipPressed,
                    ]}
                    onPress={() => toggleAllergy(option)}
                  >
                    {active ? (
                      <Check color={colors.white} size={14} strokeWidth={2.5} />
                    ) : null}
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                      numberOfLines={1}
                    >
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.addDivider} />

            <View style={styles.addRow}>
              <TextInput
                style={styles.addInput}
                value={customIngredient}
                onChangeText={setCustomIngredient}
                placeholder="Add custom ingredient to avoid"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={addCustomIngredient}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add custom ingredient"
                style={({ pressed }) => [
                  styles.addButton,
                  !customIngredient.trim() && styles.addButtonDisabled,
                  pressed && customIngredient.trim() && styles.addButtonPressed,
                ]}
                onPress={addCustomIngredient}
                disabled={!customIngredient.trim()}
              >
                <Text style={styles.addButtonText}>Add</Text>
              </Pressable>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Health Conditions &amp; Guide</Text>
        <View style={styles.card}>
          <RadioRow
            title="Low Sodium / High Blood"
            description="Flag salty sauces, patis, and processed meats."
            checked={settings.lowSodium}
            onPress={() => update("lowSodium", !settings.lowSodium)}
          />
          <View style={styles.divider} />
          <RadioRow
            title="Low Sugar / Diabetic-Friendly"
            description="Prioritize balanced, low-glycemic ulam."
            checked={settings.lowSugar}
            onPress={() => update("lowSugar", !settings.lowSugar)}
          />
          <View style={styles.divider} />
          <RadioRow
            title="Low Purine / Uric Acid"
            description="Avoid organ meats, sardinas, and rich broths."
            checked={settings.lowPurine}
            onPress={() => update("lowPurine", !settings.lowPurine)}
          />
          <View style={styles.divider} />
          <RadioRow
            title="Low Cholesterol / Heart-Healthy"
            description="Prefer fish, lean cuts, and steamed dishes."
            checked={settings.lowCholesterol}
            onPress={() => update("lowCholesterol", !settings.lowCholesterol)}
          />
        </View>

        <Text style={styles.sectionTitle}>Suggestion Behavior</Text>
        <View style={styles.card}>
          <RadioRow
            title="Strict allergen hide"
            description="Exclude matching dishes from all suggestions."
            checked={settings.strictAllergens}
            onPress={() => update("strictAllergens", !settings.strictAllergens)}
          />
          <View style={styles.divider} />
          <RadioRow
            title="Show ingredient warnings"
            description="Highlight flagged items inside recipe steps."
            checked={settings.showIngredientWarnings}
            onPress={() => update("showIngredientWarnings", !settings.showIngredientWarnings)}
          />
        </View>

        <View style={styles.noteContainer}>
          <Text style={styles.noteExclamation}>!</Text>
          <Text style={styles.noteText}>
            Not medical advice. Filters are for meal-planning convenience only—always check ingredient labels and consult your doctor or dietitian for allergies or health conditions.
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save preferences"
          style={({ pressed }) => [styles.saveButton, pressed && styles.saveButtonPressed]}
          onPress={handleSavePreferences}
        >
          <Check color={colors.white} size={18} strokeWidth={2.5} />
          <Text style={styles.saveButtonText}>Save Preferences</Text>
        </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backButtonPressed: {
    backgroundColor: colors.surface,
  },
  navTitleWrap: {
    flex: 1,
  },
  navTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
  },
  navSubtitle: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 36,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 8,
    marginLeft: 4,
    marginRight: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.3,
    color: colors.textMuted,
    marginBottom: 8,
    marginLeft: 4,
    textTransform: "uppercase",
  },
  countBadge: {
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginBottom: 22,
  },
  cardIntro: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 16,
  },
  introIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  introTextWrap: {
    flex: 1,
  },
  introTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  introDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textMuted,
    marginTop: 4,
  },
  chipSection: {
    padding: 16,
  },
  chipSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  chipSectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.2,
  },
  clearAllText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  addDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginTop: 16,
    marginBottom: 14,
  },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  addInput: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: 14,
    color: colors.text,
  },
  addButton: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  addButtonPressed: {
    opacity: 0.9,
  },
  addButtonDisabled: {
    opacity: 0.45,
  },
  addButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.white,
  },
  chip: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipPressed: {
    opacity: 0.85,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
  },
  chipTextActive: {
    color: colors.white,
    fontWeight: "700",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowPressed: {
    backgroundColor: colors.surface,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
  },
  rowDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
    marginTop: 3,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  radioActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.white,
  },
  noteContainer: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 16,
    borderRadius: 14,
  },
  noteExclamation: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.secondary,
    marginTop: 1,
  },
  noteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textMuted,
  },
  saveButton: {
    marginTop: 18,
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 20,
  },
  saveButtonPressed: {
    opacity: 0.92,
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.white,
  },
});
}
