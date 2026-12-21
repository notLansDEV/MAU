import { Image } from "expo-image";
import { router } from "expo-router";
import { ChevronLeft, Clock, Heart, Sparkles, Users, Wallet, X } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { toast } from "sonner-native";

import { type AppColors } from "@/constants/colors";
import { DISHES, type Dish } from "@/data/dishes";
import { applyPantryToDish, mapDishRowToDish } from "@/data/dishMapper";
import { listDishes, listStockItems } from "@/db/repo";
import { getHiddenBuiltinDishIds } from "@/features/dishes/builtinDishStore";
import { useTheme } from "@/theme/ThemeProvider";
import { DISH_PLACEHOLDER } from "@/constants/placeholders";
import { loadSettings, DEFAULT_SETTINGS } from "@/features/settings/settingsStore";
import { isDishExcludedByHealth } from "@/features/settings/healthFilters";

type MealChoice = "Breakfast" | "Lunch" | "Merienda" | "Dinner";
type KarneChoice = "Pork" | "Beef" | "Chicken" | "Fish" | "Seafood";
type VibeChoice = "Mabilis" | "Tipid" | "Prito" | "May sabaw";

const MEAL_CHOICES: MealChoice[] = ["Breakfast", "Lunch", "Dinner"];
const KARNE_CHOICES: KarneChoice[] = ["Pork", "Beef", "Chicken", "Fish", "Seafood"];
const VIBE_CHOICES: VibeChoice[] = ["Mabilis", "Tipid", "Prito", "May sabaw"];

const BUDGET_OPTIONS = [100, 150, 200, 300, 500];
const PREP_OPTIONS = [5, 10, 15, 30];
const COOK_OPTIONS = [10, 20, 30, 45, 60];
const SERVING_OPTIONS = [1, 2, 4, 6];

function matchesKarne(dish: Dish, karne: KarneChoice[]) {
  if (karne.length === 0) return true;
  const hay = `${dish.title} ${dish.description} ${dish.ingredients.map((i) => i.name).join(" ")}`.toLowerCase();
  return karne.some((k) => {
    if (k === "Pork") return /pork|baboy|liempo|ham|bacon|tocino|longganisa/.test(hay);
    if (k === "Beef") return /beef|baka/.test(hay);
    if (k === "Chicken") return /chicken|manok/.test(hay);
    if (k === "Fish") return /fish|isda|bangus|tilapia|galunggong|tuna/.test(hay);
    if (k === "Seafood") return /shrimp|hipon|seafood|squid|pusit|crab|alimango|mussel|tahong/.test(hay);
    return false;
  });
}

function matchesVibe(dish: Dish, vibes: VibeChoice[]) {
  if (vibes.length === 0) return true;
  const hay = `${dish.title} ${dish.description} ${(dish as any).tags?.join?.(" ") ?? ""}`.toLowerCase();
  return vibes.some((v) => {
    if (v === "Mabilis") return dish.minutes + dish.prepMinutes <= 25 || /mabilis|quick|easy/.test(hay);
    if (v === "Tipid") return dish.price <= 150 || /tipid|budget/.test(hay);
    if (v === "Prito") return /prito|fried|fry|crispy/.test(hay);
    if (v === "May sabaw") return /sabaw|soup|sinigang|nilaga|tinola|monggo|bulalo/.test(hay);
    return false;
  });
}

export default function UlamPickerScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();

  const [allDishes, setAllDishes] = useState<Dish[]>(DISHES);
  const [healthPrefs, setHealthPrefs] = useState({
    allergies: DEFAULT_SETTINGS.allergies,
    lowSodium: DEFAULT_SETTINGS.lowSodium,
    lowSugar: DEFAULT_SETTINGS.lowSugar,
    lowPurine: DEFAULT_SETTINGS.lowPurine,
    lowCholesterol: DEFAULT_SETTINGS.lowCholesterol,
    strictAllergens: DEFAULT_SETTINGS.strictAllergens,
  });
  const [budget, setBudget] = useState<number>(150);
  const [prepTime, setPrepTime] = useState<number>(15);
  const [cookTime, setCookTime] = useState<number>(30);
  const [servings, setServings] = useState<number>(4);
  const [meals, setMeals] = useState<MealChoice[]>(["Lunch"]);
  const [karne, setKarne] = useState<KarneChoice[]>([]);
  const [vibes, setVibes] = useState<VibeChoice[]>([]);

  const [results, setResults] = useState<Dish[]>([]);
  const [resultIndex, setResultIndex] = useState(0);
  const [showResults, setShowResults] = useState(false);

  const cardX = useRef(new Animated.Value(0)).current;
  const cardRotate = cardX.interpolate({
    inputRange: [-220, 0, 220],
    outputRange: ["-10deg", "0deg", "10deg"],
  });
  const likeOpacity = cardX.interpolate({ inputRange: [0, 90], outputRange: [0, 1], extrapolate: "clamp" });
  const passOpacity = cardX.interpolate({ inputRange: [-90, 0], outputRange: [1, 0], extrapolate: "clamp" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [rows, hiddenIds, stockRows, settings] = await Promise.all([
          listDishes(),
          getHiddenBuiltinDishIds(),
          listStockItems(),
          loadSettings(),
        ]);
        if (cancelled) return;
        const pantry = new Set(stockRows.filter((s) => s.status !== "Out of Stock").map((s) => s.name));
        const db = rows.map((r) => mapDishRowToDish(r, pantry));
        const builtin = DISHES.filter((d) => !hiddenIds.includes(d.id)).map((d) => applyPantryToDish(d, pantry));
        setAllDishes([...db, ...builtin]);
        setHealthPrefs({
          allergies: settings.allergies ?? [],
          lowSodium: settings.lowSodium,
          lowSugar: settings.lowSugar,
          lowPurine: settings.lowPurine,
          lowCholesterol: settings.lowCholesterol,
          strictAllergens: settings.strictAllergens,
        });
      } catch (e) {
        console.warn("Failed to load dishes for ulam picker", e);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const toggle = <T extends string>(list: T[], value: T, setter: (v: T[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const findMatches = () => {
    const healthy = allDishes.filter((dish) => !isDishExcludedByHealth(dish, healthPrefs));
    const filtered = healthy.filter((dish) => {
      if (dish.price > budget) return false;
      if (dish.prepMinutes > prepTime) return false;
      if (dish.minutes > cookTime) return false;
      if (dish.servings < servings) return false;
      if (meals.length > 0 && !dish.mealTypes.some((m) => meals.includes(m as MealChoice))) return false;
      if (!matchesKarne(dish, karne)) return false;
      if (!matchesVibe(dish, vibes)) return false;
      return true;
    });

    const ranked = [...filtered].sort((a, b) => {
      const aTime = a.prepMinutes + a.minutes;
      const bTime = b.prepMinutes + b.minutes;
      const aScore = (budget - a.price) / Math.max(budget, 1) + (servings > 0 ? Math.min(a.servings / servings, 1) : 0) - aTime / 120;
      const bScore = (budget - b.price) / Math.max(budget, 1) + (servings > 0 ? Math.min(b.servings / servings, 1) : 0) - bTime / 120;
      return bScore - aScore;
    });

    setResults(ranked.slice(0, 20));
    setResultIndex(0);
    cardX.setValue(0);
    setShowResults(true);
  };

  const current = results[resultIndex];

  const goNext = (liked: boolean) => {
    if (liked && current) {
      setShowResults(false);
      router.push({ pathname: "/dish/[id]", params: { id: current.id } } as any);
      return;
    }
    const next = resultIndex + 1;
    if (next >= results.length) {
      setShowResults(false);
      toast("No more suggestions");
      return;
    }
    setResultIndex(next);
    cardX.setValue(0);
  };

  const swipe = (liked: boolean) => {
    Animated.timing(cardX, {
      toValue: liked ? 500 : -500,
      duration: 220,
      useNativeDriver: true,
    }).start(() => goNext(liked));
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderMove: (_, g) => cardX.setValue(g.dx),
        onPanResponderRelease: (_, g) => {
          if (g.dx > 110) {
            swipe(true);
            return;
          }
          if (g.dx < -110) {
            swipe(false);
            return;
          }
          Animated.spring(cardX, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        },
      }),
    [resultIndex, results]
  );

  const selectedFilters = [
    `₱${budget} budget`,
    `${prepTime}m prep`,
    `${cookTime}m cook`,
    `${servings} pax`,
    ...meals,
    ...karne,
    ...vibes,
  ];

  if (showResults) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <View style={styles.resultsScreen}>
          <View style={styles.resultsHeader}>
            <Pressable onPress={() => setShowResults(false)} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Back to filters">
              <ChevronLeft color={colors.text} size={22} />
            </Pressable>
            <View style={styles.resultsHeaderText}>
              <Text style={styles.popupTitle}>Suggested for you</Text>
              <Text style={styles.popupHint}>
                {current ? "Swipe right to pick, left to pass" : "No dishes match your choices"}
              </Text>
            </View>
            <View style={{ width: 36 }} />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterSummary}
            contentContainerStyle={styles.filterSummaryContent}
          >
            {selectedFilters.map((label) => (
              <View key={label} style={styles.filterPill}>
                <Text style={styles.filterPillText}>{label}</Text>
              </View>
            ))}
          </ScrollView>

          {!current ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconWrap}>
                <Sparkles color={colors.primary} size={28} />
              </View>
              <Text style={styles.emptyTitle}>No matching ulam</Text>
              <Text style={styles.emptyDesc}>
                Nothing matched your selected categories. Try adjusting your budget, time, serving, or choices.
              </Text>
              <Pressable style={styles.emptyBtn} onPress={() => setShowResults(false)} accessibilityRole="button">
                <Text style={styles.emptyBtnText}>Change filters</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.cardStackArea}>
                {results[resultIndex + 2] ? (
                  <View style={[styles.stackCard, styles.stackCardBack2]}>
                    <Image source={results[resultIndex + 2].image ? { uri: results[resultIndex + 2].image } : DISH_PLACEHOLDER} style={styles.stackImage} contentFit="cover" />
                  </View>
                ) : null}
                {results[resultIndex + 1] ? (
                  <View style={[styles.stackCard, styles.stackCardBack1]}>
                    <Image source={results[resultIndex + 1].image ? { uri: results[resultIndex + 1].image } : DISH_PLACEHOLDER} style={styles.stackImage} contentFit="cover" />
                  </View>
                ) : null}

                <Animated.View
                  {...panResponder.panHandlers}
                  style={[styles.resultCard, { transform: [{ translateX: cardX }, { rotate: cardRotate }] }]}
                >
                  <Image source={current.image ? { uri: current.image } : DISH_PLACEHOLDER} style={styles.resultImage} contentFit="cover" />
                  <Animated.View style={[styles.badgeLike, { opacity: likeOpacity }]}>
                    <Text style={styles.badgeLikeText}>PICK</Text>
                  </Animated.View>
                  <Animated.View style={[styles.badgePass, { opacity: passOpacity }]}>
                    <Text style={styles.badgePassText}>PASS</Text>
                  </Animated.View>
                  <View style={styles.resultBody}>
                    <Text style={styles.resultTitle} numberOfLines={2}>{current.title}</Text>
                    <Text style={styles.resultDesc} numberOfLines={2}>{current.description}</Text>
                    <View style={styles.metaRow}>
                      <View style={styles.metaPill}><Wallet color={colors.primary} size={13} /><Text style={styles.metaPillText}>₱{current.price}</Text></View>
                      <View style={styles.metaPill}><Clock color={colors.primary} size={13} /><Text style={styles.metaPillText}>{current.prepMinutes + current.minutes} min</Text></View>
                      <View style={styles.metaPill}><Users color={colors.primary} size={13} /><Text style={styles.metaPillText}>{current.servings} pax</Text></View>
                    </View>
                  </View>
                </Animated.View>
              </View>

              <View style={styles.actionRow}>
                <Pressable style={[styles.actionBtn, styles.passBtn]} onPress={() => swipe(false)}>
                  <X color="#DC4A4A" size={22} />
                  <Text style={styles.passBtnText}>Pass</Text>
                </Pressable>
                <Pressable style={[styles.actionBtn, styles.pickBtn]} onPress={() => swipe(true)}>
                  <Heart color={colors.white} size={20} />
                  <Text style={styles.pickBtnText}>Pick</Text>
                </Pressable>
              </View>
              <Text style={styles.counterText}>{resultIndex + 1} / {results.length}</Text>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={styles.backButton} onPress={() => router.back()}>
          <ChevronLeft color={colors.text} size={24} />
        </Pressable>
        <View style={styles.headerTextWrap}>
          <Text style={styles.title}>Ulam Picker</Text>
          <Text style={styles.subtitle}>Answer a quick survey, get ulam suggestions</Text>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionLabel}>Budget</Text>
        <View style={styles.chipRow}>
          {BUDGET_OPTIONS.map((v) => (
            <Pressable key={v} style={[styles.chip, budget === v && styles.chipActive]} onPress={() => setBudget(v)}>
              <Text style={[styles.chipText, budget === v && styles.chipTextActive]}>₱{v}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Prep Time</Text>
        <View style={styles.chipRow}>
          {PREP_OPTIONS.map((v) => (
            <Pressable key={v} style={[styles.chip, prepTime === v && styles.chipActive]} onPress={() => setPrepTime(v)}>
              <Text style={[styles.chipText, prepTime === v && styles.chipTextActive]}>{v} min</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Cook Time</Text>
        <View style={styles.chipRow}>
          {COOK_OPTIONS.map((v) => (
            <Pressable key={v} style={[styles.chip, cookTime === v && styles.chipActive]} onPress={() => setCookTime(v)}>
              <Text style={[styles.chipText, cookTime === v && styles.chipTextActive]}>{v} min</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Serving</Text>
        <View style={styles.chipRow}>
          {SERVING_OPTIONS.map((v) => (
            <Pressable key={v} style={[styles.chip, servings === v && styles.chipActive]} onPress={() => setServings(v)}>
              <Text style={[styles.chipText, servings === v && styles.chipTextActive]}>{v} pax</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Meal</Text>
        <View style={styles.chipRow}>
          {MEAL_CHOICES.map((v) => {
            const active = meals.includes(v);
            return (
              <Pressable key={v} style={[styles.chip, active && styles.chipActive]} onPress={() => toggle(meals, v, setMeals)}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{v}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Karne</Text>
        <View style={styles.chipRow}>
          {KARNE_CHOICES.map((v) => {
            const active = karne.includes(v);
            return (
              <Pressable key={v} style={[styles.chip, active && styles.chipActive]} onPress={() => toggle(karne, v, setKarne)}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{v}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Ulam Vibe</Text>
        <View style={styles.chipRow}>
          {VIBE_CHOICES.map((v) => {
            const active = vibes.includes(v);
            return (
              <Pressable key={v} style={[styles.chip, active && styles.chipActive]} onPress={() => toggle(vibes, v, setVibes)}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{v}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable accessibilityRole="button" style={styles.findButton} onPress={findMatches}>
          <Sparkles color={colors.white} size={18} />
          <Text style={styles.findButtonText}>Find Ulam</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.surface },
    header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
    backButton: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
    headerTextWrap: { flex: 1 },
    title: { fontSize: 22, fontWeight: "800", color: colors.text },
    subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2, fontWeight: "600" },
    scroll: { flex: 1 },
    content: { padding: 20 },
    sectionLabel: { fontSize: 13, fontWeight: "800", color: colors.text, marginBottom: 10, marginTop: 14, textTransform: "uppercase", letterSpacing: 0.3 },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: 13, fontWeight: "700", color: colors.text },
    chipTextActive: { color: colors.white },
    findButton: { marginTop: 28, minHeight: 52, borderRadius: 14, backgroundColor: colors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
    findButtonText: { color: colors.white, fontSize: 15, fontWeight: "800" },

    resultsScreen: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
    resultsHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
    resultsHeaderText: { flex: 1, alignItems: "center" },
    popupTitle: { fontSize: 22, fontWeight: "800", color: colors.text },
    closeBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
    popupHint: { fontSize: 12, color: colors.textMuted, marginTop: 4, fontWeight: "600" },

    filterSummary: { flexGrow: 0, marginBottom: 6 },
    filterSummaryContent: { gap: 8, paddingVertical: 2, paddingRight: 4 },
    filterPill: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
    filterPillText: { fontSize: 11, fontWeight: "700", color: colors.text },

    emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, paddingBottom: 40 },
    emptyIconWrap: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", marginBottom: 16 },
    emptyTitle: { fontSize: 20, fontWeight: "800", color: colors.text, textAlign: "center" },
    emptyDesc: { fontSize: 13, lineHeight: 20, color: colors.textMuted, textAlign: "center", marginTop: 8, maxWidth: 280 },
    emptyBtn: { marginTop: 20, minHeight: 46, paddingHorizontal: 20, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
    emptyBtnText: { color: colors.white, fontSize: 14, fontWeight: "800" },

    cardStackArea: { flex: 1, alignItems: "center", justifyContent: "center", marginTop: 8, marginBottom: 8 },
    stackCard: { position: "absolute", width: "90%", height: "84%", borderRadius: 28, overflow: "hidden", backgroundColor: colors.border, borderWidth: 1, borderColor: colors.border },
    stackCardBack2: { transform: [{ scale: 0.92 }, { translateY: -10 }, { translateX: -18 }, { rotate: "-7deg" }], opacity: 0.55 },
    stackCardBack1: { transform: [{ scale: 0.96 }, { translateY: -2 }, { translateX: 16 }, { rotate: "5deg" }], opacity: 0.8 },
    stackImage: { width: "100%", height: "100%" },

    resultCard: { width: "94%", height: "88%", marginTop: 18, backgroundColor: colors.white, borderRadius: 28, borderWidth: 1, borderColor: colors.border, overflow: "hidden", shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
    resultImage: { width: "100%", height: "62%", backgroundColor: colors.border },
    badgeLike: { position: "absolute", top: 24, left: 20, borderWidth: 3, borderColor: "#2E9B5F", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6, transform: [{ rotate: "-12deg" }], backgroundColor: "rgba(255,255,255,0.75)" },
    badgeLikeText: { color: "#2E9B5F", fontSize: 22, fontWeight: "900" },
    badgePass: { position: "absolute", top: 24, right: 20, borderWidth: 3, borderColor: "#DC4A4A", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6, transform: [{ rotate: "12deg" }], backgroundColor: "rgba(255,255,255,0.75)" },
    badgePassText: { color: "#DC4A4A", fontSize: 22, fontWeight: "900" },
    resultBody: { padding: 18, flex: 1, justifyContent: "center" },
    resultTitle: { fontSize: 28, fontWeight: "800", color: colors.text },
    resultDesc: { fontSize: 13, lineHeight: 19, color: colors.textMuted, marginTop: 8 },
    metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
    metaPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
    metaPillText: { fontSize: 12, fontWeight: "700", color: colors.text },

    actionRow: { flexDirection: "row", gap: 12, marginTop: 8 },
    actionBtn: { flex: 1, minHeight: 52, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
    passBtn: { backgroundColor: colors.white, borderWidth: 1, borderColor: "#DC4A4A" },
    passBtnText: { color: "#DC4A4A", fontSize: 15, fontWeight: "800" },
    pickBtn: { backgroundColor: colors.primary },
    pickBtnText: { color: colors.white, fontSize: 15, fontWeight: "800" },
    counterText: { textAlign: "center", marginTop: 10, color: colors.textMuted, fontSize: 12, fontWeight: "700" },
  });
}
