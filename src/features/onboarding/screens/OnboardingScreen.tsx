import {
  BellRing,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Minus,
  Package,
  Plus,
  ShoppingBasket,
  Sparkles,
  Trash2,
  Users,
  UtensilsCrossed,
  Wallet,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { type AppColors } from "@/constants/colors";
import { upsertStockItem } from "@/db/repo";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from "@/features/settings/settingsStore";
import { useTheme } from "@/theme/ThemeProvider";

type Props = {
  onDone: () => void;
};

const TOTAL_STEPS = 5;

const SUGGESTED_INGREDIENTS = [
  "Itlog",
  "Sibuyas",
  "Bawang",
  "Kamatis",
  "Manok",
  "Baboy",
  "Kanin",
  "Toyo",
  "Suka",
  "Mantika",
  "Patatas",
  "Talong",
];

const FEATURE_ITEMS = [
  {
    icon: UtensilsCrossed,
    title: "Create Your Own Dishes",
    description:
      "Add custom ulam with ingredients, cooking time, and estimated ₱ cost so MAU can suggest them anytime.",
  },
  {
    icon: Package,
    title: "Add Items to Stock",
    description:
      "Log what you have on hand with quantities and expiry reminders so nothing goes to waste.",
  },
  {
    icon: ShoppingBasket,
    title: "Plan Your Palengke Run",
    description:
      "Add market items with quantities and estimated prices before you head out to buy.",
  },
  {
    icon: Trash2,
    title: "Clean Up Pantry & Palengke",
    description:
      "Remove used-up stock or unwanted market items anytime with a tap on the delete icon.",
  },
  {
    icon: Wallet,
    title: "Stay Swak Sa Budget",
    description:
      "Watch your weekly spending ring update as you log market runs and plan meals.",
  },
];

function makeStockId(name: string) {
  return `onboard-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`;
}

export default function OnboardingScreen({ onDone }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [step, setStep] = useState(0);
  const [servings, setServings] = useState(DEFAULT_SETTINGS.defaultServings);
  const [selectedIngredients, setSelectedIngredients] = useState<string[]>([
    "Itlog",
    "Sibuyas",
    "Bawang",
    "Kamatis",
  ]);
  const [kusinaName, setKusinaName] = useState(DEFAULT_SETTINGS.kusinaName);
  const [saving, setSaving] = useState(false);

  const progress = (step + 1) / TOTAL_STEPS;

  const toggleIngredient = (name: string) => {
    setSelectedIngredients((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );
  };

  const goBack = () => setStep((s) => Math.max(0, s - 1));
  const goNext = () => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));

  const finish = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const current = await loadSettings();
      const finalName = kusinaName.trim() || DEFAULT_SETTINGS.kusinaName;
      await saveSettings({
        ...current,
        kusinaName: finalName,
        defaultServings: servings,
        hasOnboarded: true,
        // Keep hasSeenSetupPrompt as-is so replaying walkthrough doesn't force
        // the allergies/notification prompts again.
        hasSeenSetupPrompt: current.hasSeenSetupPrompt ?? false,
      });

      // Seed selected ingredients into pantry so the app feels ready.
      const now = new Date();
      for (const name of selectedIngredients) {
        await upsertStockItem({
          id: makeStockId(name),
          name,
          status: "In Stock",
          count: 1,
          unit: "pcs",
          category: "Pantry",
          location: "Pantry",
          expiry: "",
          imageUri: "",
          amount: 0,
          amountUnit: "g",
          plannedDish: "",
          createdAt: now,
          updatedAt: now,
        });
      }
    } catch (e) {
      console.warn("Failed to finish onboarding", e);
    } finally {
      setSaving(false);
      onDone();
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
          <View style={styles.progressMeta}>
            <Text style={styles.progressStep}>
              Step {step + 1} of {TOTAL_STEPS}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip intro"
              onPress={finish}
              hitSlop={8}
            >
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 0 && <StepIntro styles={styles} colors={colors} />}
          {step === 1 && (
            <StepServings
              styles={styles}
              colors={colors}
              servings={servings}
              setServings={setServings}
            />
          )}
          {step === 2 && (
            <StepPantry
              styles={styles}
              colors={colors}
              selected={selectedIngredients}
              onToggle={toggleIngredient}
            />
          )}
          {step === 3 && <StepFeatures styles={styles} colors={colors} />}
          {step === 4 && (
            <StepKusina
              styles={styles}
              colors={colors}
              kusinaName={kusinaName}
              setKusinaName={setKusinaName}
            />
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={goBack}
            disabled={step === 0}
            style={[styles.backButton, step === 0 && styles.backButtonHidden]}
          >
            <ChevronLeft color={colors.primary} size={20} />
            <Text style={styles.backText}>Back</Text>
          </Pressable>

          {step < TOTAL_STEPS - 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next"
              onPress={goNext}
              style={styles.nextButton}
            >
              <Text style={styles.nextText}>Next</Text>
              <ChevronRight color={colors.white} size={20} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Let's cook"
              onPress={finish}
              disabled={saving}
              style={[styles.nextButton, saving && styles.buttonDisabled]}
            >
              <ChefHat color={colors.white} size={20} />
              <Text style={styles.nextText}>{saving ? "Setting up..." : "Let's cook"}</Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type Styles = ReturnType<typeof createStyles>;

function StepIntro({ styles, colors }: { styles: Styles; colors: AppColors }) {
  return (
    <View style={styles.stepBlock}>
      <View style={styles.heroIconWrap}>
        <View style={styles.heroIconCircle}>
          <ChefHat color={colors.primary} size={56} strokeWidth={1.8} />
        </View>
        <View style={styles.heroSparkle}>
          <Sparkles color={colors.secondary} size={22} />
        </View>
      </View>

      <Text style={styles.eyebrow}>WELCOME TO MAU</Text>
      <Text style={styles.heroTitle}>Ano ulam natin{"\n"}ngayon?</Text>
      <Text style={styles.heroBody}>
        I&apos;m Mau. I help you pick and suggest ulam that fits your kusina — based on
        what you have, how many you&apos;re feeding, and your budget.
      </Text>

      <View style={styles.heroCard}>
        <View style={styles.heroCardRow}>
          <View style={styles.heroCardDot} />
          <Text style={styles.heroCardText}>Smart ulam suggestions</Text>
        </View>
        <View style={styles.heroCardRow}>
          <View style={styles.heroCardDot} />
          <Text style={styles.heroCardText}>Pantry-aware meal picks</Text>
        </View>
        <View style={styles.heroCardRow}>
          <View style={styles.heroCardDot} />
          <Text style={styles.heroCardText}>Budget-friendly planning</Text>
        </View>
      </View>
    </View>
  );
}

function StepServings({
  styles,
  colors,
  servings,
  setServings,
}: {
  styles: Styles;
  colors: AppColors;
  servings: number;
  setServings: (n: number) => void;
}) {
  const presets = [1, 2, 4, 6];
  return (
    <View style={styles.stepBlock}>
      <View style={styles.stepIconCircle}>
        <Users color={colors.primary} size={32} />
      </View>
      <Text style={styles.eyebrow}>STEP 2</Text>
      <Text style={styles.stepTitle}>How many are eating?</Text>
      <Text style={styles.stepBody}>
        This helps Mau size recipes and estimate costs for your household.
      </Text>

      <View style={styles.counterCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease servings"
          onPress={() => setServings(Math.max(1, servings - 1))}
          style={styles.counterButton}
        >
          <Minus color={colors.primary} size={24} />
        </Pressable>
        <View style={styles.counterCenter}>
          <Text style={styles.counterValue}>{servings}</Text>
          <Text style={styles.counterLabel}>{servings === 1 ? "person" : "people"}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase servings"
          onPress={() => setServings(Math.min(20, servings + 1))}
          style={styles.counterButton}
        >
          <Plus color={colors.primary} size={24} />
        </Pressable>
      </View>

      <View style={styles.presetRow}>
        {presets.map((n) => {
          const active = servings === n;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`${n} people`}
              onPress={() => setServings(n)}
              style={[styles.presetChip, active && styles.presetChipActive]}
            >
              <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.hintText}>You can change this anytime in Settings.</Text>
    </View>
  );
}

function StepPantry({
  styles,
  colors,
  selected,
  onToggle,
}: {
  styles: Styles;
  colors: AppColors;
  selected: string[];
  onToggle: (name: string) => void;
}) {
  return (
    <View style={styles.stepBlock}>
      <View style={styles.stepIconCircle}>
        <Package color={colors.primary} size={32} />
      </View>
      <Text style={styles.eyebrow}>STEP 3</Text>
      <Text style={styles.stepTitle}>What&apos;s at home?</Text>
      <Text style={styles.stepBody}>
        Pick a few ingredients you already have. Mau will use this to suggest dishes you
        can cook right now.
      </Text>

      <View style={styles.pillsWrap}>
        {SUGGESTED_INGREDIENTS.map((name) => {
          const active = selected.includes(name);
          return (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityLabel={name}
              accessibilityState={{ selected: active }}
              onPress={() => onToggle(name)}
              style={[styles.ingredientPill, active && styles.ingredientPillActive]}
            >
              <Text
                style={[
                  styles.ingredientPillText,
                  active && styles.ingredientPillTextActive,
                ]}
              >
                {name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.hintText}>
        {selected.length === 0
          ? "No worries — you can add stock later."
          : `${selected.length} item${selected.length === 1 ? "" : "s"} selected. We'll add them to your pantry.`}
      </Text>
    </View>
  );
}

function StepFeatures({ styles, colors }: { styles: Styles; colors: AppColors }) {
  return (
    <View style={styles.stepBlock}>
      <View style={styles.stepIconCircle}>
        <Sparkles color={colors.primary} size={32} />
      </View>
      <Text style={styles.eyebrow}>STEP 4</Text>
      <Text style={styles.stepTitle}>What you can do with Mau</Text>
      <Text style={styles.stepBody}>
        Everything you need to plan meals, shop smart, and keep your kusina organized.
      </Text>

      <View style={styles.featureList}>
        {FEATURE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <View key={item.title} style={styles.featureCard}>
              <View style={styles.featureIconWrap}>
                <Icon color={colors.primary} size={22} />
              </View>
              <View style={styles.featureTextWrap}>
                <Text style={styles.featureTitle}>{item.title}</Text>
                <Text style={styles.featureDescription}>{item.description}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function StepKusina({
  styles,
  colors,
  kusinaName,
  setKusinaName,
}: {
  styles: Styles;
  colors: AppColors;
  kusinaName: string;
  setKusinaName: (v: string) => void;
}) {
  return (
    <View style={styles.stepBlock}>
      <View style={styles.stepIconCircle}>
        <ChefHat color={colors.primary} size={32} />
      </View>
      <Text style={styles.eyebrow}>STEP 5</Text>
      <Text style={styles.stepTitle}>Name your kusina</Text>
      <Text style={styles.stepBody}>
        Give your kitchen a name. Mau will use it around the app to make it feel like home.
      </Text>

      <View style={styles.nameCard}>
        <Text style={styles.inputLabel}>Kusina name</Text>
        <TextInput
          value={kusinaName}
          onChangeText={setKusinaName}
          placeholder="e.g. Kusina ni Mau"
          placeholderTextColor={colors.textMuted}
          style={styles.nameInput}
          autoCapitalize="words"
          returnKeyType="done"
          maxLength={40}
        />
        <Text style={styles.namePreview}>
          Looks good, {kusinaName.trim() || "chef"}!
        </Text>
      </View>

      <View style={styles.readyNote}>
        <BellRing color={colors.secondary} size={18} />
        <Text style={styles.readyNoteText}>
          You can set up allergies and reminders anytime from Settings and the Discover page.
        </Text>
      </View>
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    flex: {
      flex: 1,
    },
    header: {
      paddingHorizontal: 24,
      paddingTop: 10,
      paddingBottom: 8,
      gap: 10,
    },
    progressTrack: {
      height: 6,
      backgroundColor: colors.border,
      borderRadius: 999,
      overflow: "hidden",
      width: "100%",
    },
    progressFill: {
      height: "100%",
      backgroundColor: colors.primary,
      borderRadius: 999,
    },
    progressMeta: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    progressStep: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.textMuted,
      letterSpacing: 0.3,
    },
    skipText: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.secondary,
    },
    content: {
      paddingHorizontal: 24,
      paddingTop: 16,
      paddingBottom: 24,
      flexGrow: 1,
      justifyContent: "center",
    },
    stepBlock: {
      flex: 1,
      minHeight: 420,
      justifyContent: "center",
      alignItems: "center",
    },
    eyebrow: {
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 1.4,
      color: colors.secondary,
      marginBottom: 10,
      textAlign: "center",
    },
    heroIconWrap: {
      alignSelf: "center",
      marginBottom: 28,
      marginTop: 12,
    },
    heroIconCircle: {
      width: 112,
      height: 112,
      borderRadius: 56,
      backgroundColor: colors.white,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    heroSparkle: {
      position: "absolute",
      right: -4,
      top: -4,
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    heroTitle: {
      fontSize: 38,
      lineHeight: 44,
      fontWeight: "800",
      color: colors.primary,
      marginBottom: 16,
      letterSpacing: -0.5,
      textAlign: "center",
    },
    heroBody: {
      fontSize: 16,
      lineHeight: 25,
      color: colors.textMuted,
      maxWidth: 340,
      marginBottom: 28,
      textAlign: "center",
    },
    heroCard: {
      backgroundColor: colors.white,
      borderRadius: 20,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 14,
      width: "100%",
      maxWidth: 360,
    },
    heroCardRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    heroCardDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.secondary,
    },
    heroCardText: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },
    stepIconCircle: {
      width: 64,
      height: 64,
      borderRadius: 20,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 20,
      marginTop: 8,
    },
    stepTitle: {
      fontSize: 30,
      lineHeight: 36,
      fontWeight: "800",
      color: colors.primary,
      marginBottom: 12,
      letterSpacing: -0.3,
      textAlign: "center",
    },
    stepBody: {
      fontSize: 15,
      lineHeight: 24,
      color: colors.textMuted,
      marginBottom: 24,
      maxWidth: 340,
      textAlign: "center",
    },
    counterCard: {
      backgroundColor: colors.white,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 20,
      paddingHorizontal: 20,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 20,
      width: "100%",
      maxWidth: 360,
    },
    counterButton: {
      width: 52,
      height: 52,
      borderRadius: 16,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    counterCenter: {
      alignItems: "center",
      minWidth: 100,
    },
    counterValue: {
      fontSize: 44,
      lineHeight: 50,
      fontWeight: "800",
      color: colors.primary,
    },
    counterLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.textMuted,
      marginTop: 2,
    },
    presetRow: {
      flexDirection: "row",
      gap: 10,
      marginBottom: 16,
      width: "100%",
      maxWidth: 360,
    },
    presetChip: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 14,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
    },
    presetChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    presetChipText: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.text,
    },
    presetChipTextActive: {
      color: colors.white,
    },
    hintText: {
      fontSize: 13,
      lineHeight: 20,
      color: colors.textMuted,
      textAlign: "center",
    },
    pillsWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      marginBottom: 20,
      justifyContent: "center",
      width: "100%",
      maxWidth: 360,
    },
    ingredientPill: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
    },
    ingredientPillActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    ingredientPillText: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.text,
    },
    ingredientPillTextActive: {
      color: colors.white,
    },
    featureList: {
      gap: 12,
      width: "100%",
      maxWidth: 420,
    },
    featureCard: {
      flexDirection: "row",
      gap: 14,
      padding: 16,
      backgroundColor: colors.white,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
    },
    featureIconWrap: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    featureTextWrap: {
      flex: 1,
      gap: 4,
    },
    featureTitle: {
      fontSize: 15,
      fontWeight: "800",
      color: colors.text,
    },
    featureDescription: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.textMuted,
    },
    nameCard: {
      backgroundColor: colors.white,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      gap: 10,
      marginBottom: 20,
      width: "100%",
      maxWidth: 360,
    },
    inputLabel: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.text,
    },
    nameInput: {
      height: 52,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      fontSize: 16,
      color: colors.text,
    },
    namePreview: {
      fontSize: 13,
      color: colors.secondary,
      fontWeight: "600",
      marginTop: 4,
    },
    readyNote: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      padding: 14,
      backgroundColor: colors.white,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      width: "100%",
      maxWidth: 360,
    },
    readyNoteText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 19,
      color: colors.textMuted,
    },
    footer: {
      paddingHorizontal: 24,
      paddingTop: 12,
      paddingBottom: 8,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    backButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 14,
      paddingHorizontal: 8,
      minWidth: 90,
    },
    backButtonHidden: {
      opacity: 0,
    },
    backText: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.primary,
    },
    nextButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.primary,
      paddingVertical: 14,
      paddingHorizontal: 24,
      borderRadius: 16,
      minWidth: 140,
      justifyContent: "center",
    },
    nextText: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.white,
    },
    buttonDisabled: {
      opacity: 0.6,
    },
  });
}
