import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import {
  ChefHat,
  ChevronLeft,
  Clock,
  Minus,
  Pencil,
  Plus,
  ShoppingBasket,
  Users,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { toast } from "sonner-native";

import { type AppColors } from "@/constants/colors";
import { useTheme } from "@/theme/ThemeProvider";
import { getDishById } from "@/data/dishes";
import { getHiddenBuiltinDishIds } from "@/features/dishes/builtinDishStore";
import { db } from "@/db/client";
import { dishes } from "@/db/schema";
import { applyPantryToDish, mapDishRowToDish } from "@/data/dishMapper";
import { listStockItems } from "@/db/repo";
import { DISH_PLACEHOLDER } from "@/constants/placeholders";
import { syncMissingIngredientsToPalengke } from "@/features/pantry/pantryActions";
import { eq } from "drizzle-orm";
import { Skeleton } from "@/components/Skeleton";
import { DEFAULT_SETTINGS, loadSettings } from "@/features/settings/settingsStore";
import { getDishHealthConflicts, getFlaggedIngredientNames, formatConflictSummary } from "@/features/settings/healthFilters";

type DetailTab = "Ingredients" | "Steps";

export default function DishDetailScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [hiddenBuiltinIds, setHiddenBuiltinIds] = useState<string[]>([]);
  const [pantryNames, setPantryNames] = useState<Set<string>>(new Set());
  const staticDish = useMemo(() => {
    const dish = getDishById(typeof id === "string" ? id : "");
    if (!dish) return undefined;
    if (hiddenBuiltinIds.includes(dish.id)) return undefined;
    return applyPantryToDish(dish, pantryNames);
  }, [id, hiddenBuiltinIds, pantryNames]);
  const [dbDish, setDbDish] = useState(staticDish);
  const [loadingDish, setLoadingDish] = useState(!staticDish);
  const [dishSource, setDishSource] = useState<"builtin" | "custom" | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>("Ingredients");
  const [servings, setServings] = useState(staticDish?.servings ?? 1);
  const insets = useSafeAreaInsets();
  const [healthPrefs, setHealthPrefs] = useState({
    allergies: DEFAULT_SETTINGS.allergies,
    lowSodium: DEFAULT_SETTINGS.lowSodium,
    lowSugar: DEFAULT_SETTINGS.lowSugar,
    lowPurine: DEFAULT_SETTINGS.lowPurine,
    lowCholesterol: DEFAULT_SETTINGS.lowCholesterol,
    strictAllergens: DEFAULT_SETTINGS.strictAllergens,
    showIngredientWarnings: DEFAULT_SETTINGS.showIngredientWarnings,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await loadSettings();
        if (cancelled) return;
        setHealthPrefs({
          allergies: s.allergies ?? [],
          lowSodium: s.lowSodium,
          lowSugar: s.lowSugar,
          lowPurine: s.lowPurine,
          lowCholesterol: s.lowCholesterol,
          strictAllergens: s.strictAllergens,
          showIngredientWarnings: s.showIngredientWarnings,
        });
      } catch (e) {
        console.warn("Failed to load health settings", e);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [hidden, stockRows] = await Promise.all([getHiddenBuiltinDishIds(), listStockItems()]);
        if (cancelled) return;
        const pantry = new Set(stockRows.filter((s) => s.status !== "Out of Stock").map((s) => s.name));
        setHiddenBuiltinIds(hidden);
        setPantryNames(pantry);

        if (typeof id !== "string") { setLoadingDish(false); return; }
        const base = getDishById(id);
        if (base) {
          if (hidden.includes(base.id)) {
            setDbDish(undefined);
            setDishSource(null);
          } else {
            const mapped = applyPantryToDish(base, pantry);
            setDbDish(mapped);
            setDishSource("builtin");
            setServings(mapped.servings ?? 1);
          }
          setLoadingDish(false);
          return;
        }

        const rows = await db.select().from(dishes).where(eq(dishes.id, id)).limit(1);
        if (rows[0] && !cancelled) {
          const mapped = mapDishRowToDish(rows[0], pantry);
          setDbDish(mapped);
          setDishSource("custom");
          setServings(mapped.servings ?? 1);
        }
      } catch (e) {
        console.warn("Failed to load dish", e);
      } finally {
        if (!cancelled) setLoadingDish(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const dish = dbDish;
  const missingIngredients = useMemo(
    () => (dish?.ingredients ?? []).filter((i) => !i.inStock),
    [dish?.ingredients],
  );
  const canCook = !!dish && missingIngredients.length === 0;
  const healthConflicts = useMemo(
    () => (dish ? getDishHealthConflicts(dish, healthPrefs) : []),
    [dish, healthPrefs]
  );
  const flaggedIngredientNames = useMemo(
    () => (dish ? getFlaggedIngredientNames(dish, healthPrefs) : new Set<string>()),
    [dish, healthPrefs]
  );

  const handleAddMissingToPalengke = async () => {
    if (!dish) return;
    if (missingIngredients.length === 0) {
      toast.info("All ingredients are already in stock");
      return;
    }
    try {
      const result = await syncMissingIngredientsToPalengke(missingIngredients, dish.title, { force: true });
      if (result.added > 0) {
        toast.success(`Added ${result.added} missing ingredient${result.added === 1 ? "" : "s"} to Palengke`);
      } else {
        toast.info("Missing ingredients are already in your Palengke list");
      }
    } catch (e) {
      console.warn("Failed to add missing ingredients to palengke", e);
      toast.error("Could not add to Palengke list");
    }
  };

  if (loadingDish) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <View style={styles.navBar}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <ChevronLeft color={colors.text} size={24} />
          </Pressable>
          <Skeleton width={140} height={20} />
          <View style={styles.backButton} />
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }} showsVerticalScrollIndicator={false}>
          <Skeleton height={280} radius={0} />
          <View style={styles.content}>
            <View style={styles.titleRow}>
              <Skeleton width="65%" height={30} />
              <Skeleton width={72} height={30} />
            </View>
            <Skeleton width="95%" height={14} style={{ marginTop: 10 }} />
            <Skeleton width="80%" height={14} style={{ marginTop: 6 }} />
            <View style={[styles.statsRow, { marginTop: 18 }]}>
              <Skeleton width={90} height={18} />
              <Skeleton width={90} height={18} />
              <Skeleton width={90} height={18} />
            </View>
            <View style={[styles.section, { marginTop: 20 }]}>
              <Skeleton width={120} height={18} />
              <Skeleton width="100%" height={54} radius={14} style={{ marginTop: 12 }} />
              <Skeleton width="100%" height={54} radius={14} style={{ marginTop: 10 }} />
              <Skeleton width="100%" height={54} radius={14} style={{ marginTop: 10 }} />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!dish) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <View style={styles.navBar}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <ChevronLeft color={colors.text} size={24} />
          </Pressable>
          <Text style={styles.navTitle} numberOfLines={1}>Dish</Text>
          <View style={styles.backButton} />
        </View>
        <View style={styles.container}>
          <Text style={styles.notFound}>Dish not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.navBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={8}
        >
          <ChevronLeft color={colors.text} size={24} />
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          {dish.title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${dish.title}`}
          style={styles.backButton}
          onPress={() => {
            if (dishSource === "custom") {
              router.push({ pathname: "/(tabs)/create", params: { editDishId: dish.id, returnTo: "/(tabs)/" } } as any);
            } else {
              router.push({ pathname: "/(tabs)/create", params: { templateDishId: dish.id, returnTo: "/(tabs)/" } } as any);
            }
          }}
        >
          <Pencil color={colors.primary} size={20} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topCard}>
          <Image source={dish.image ? { uri: dish.image } : DISH_PLACEHOLDER} style={styles.coverImage} contentFit="cover" />
          <View style={styles.topCardBody}>
            <View style={styles.titleRow}>
              <Text style={styles.dishTitle}>{dish.title}</Text>
              <Text style={styles.dishPrice}>₱{dish.price}</Text>
            </View>

            <View style={styles.metaRow}>
              <View style={styles.metaPill}>
                <Clock color={colors.secondary} size={14} />
                <Text style={styles.metaPillText}>{dish.minutes} min cook</Text>
              </View>
              <View style={styles.metaPill}>
                <Clock color={colors.secondary} size={14} />
                <Text style={styles.metaPillText}>{dish.prepMinutes} min prep</Text>
              </View>
              <View style={styles.metaPill}>
                <Text style={styles.metaPillText}>{dish.category}</Text>
              </View>
            </View>

            {healthConflicts.length > 0 ? (
              <View style={styles.healthWarning}>
                <Text style={styles.healthWarningTitle}>Health / Allergy notice</Text>
                <Text style={styles.healthWarningText}>
                  {formatConflictSummary(healthConflicts)}. This dish may not match your current health preferences.
                </Text>
              </View>
            ) : null}

            <View style={styles.servingsRow}>
              <View style={styles.servingsLabel}>
                <Users color={colors.secondary} size={16} />
                <Text style={styles.servingsText}>Servings</Text>
              </View>
              <View style={styles.servingsControl}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Decrease servings"
                  style={styles.servingsButton}
                  onPress={() => setServings((value) => Math.max(1, value - 1))}
                >
                  <Minus color={colors.primary} size={16} />
                </Pressable>
                <TextInput
                  accessibilityLabel="Servings count"
                  style={styles.servingsValue}
                  value={servings === 0 ? "" : String(servings)}
                  onChangeText={(text) => {
                    const digits = text.replace(/[^0-9]/g, "");
                    if (digits === "") {
                      setServings(0);
                      return;
                    }
                    const next = Math.min(99, parseInt(digits, 10));
                    setServings(next);
                  }}
                  onBlur={() => {
                    setServings((value) => (value < 1 ? 1 : value));
                  }}
                  keyboardType="number-pad"
                  maxLength={2}
                  selectTextOnFocus
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Increase servings"
                  style={styles.servingsButton}
                  onPress={() => setServings((value) => Math.min(99, value + 1))}
                >
                  <Plus color={colors.primary} size={16} />
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.tabRow}>
          {(["Ingredients", "Steps"] as DetailTab[]).map((tab) => {
            const active = tab === activeTab;
            const label = tab === "Steps" ? `Steps (${dish.steps.length})` : tab;
            return (
              <Pressable
                key={tab}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.tabButton, active && styles.tabButtonActive]}
                onPress={() => setActiveTab(tab)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {activeTab === "Ingredients" ? (
          <View style={styles.listSection}>
            {dish.ingredients.map((ingredient) => {
              const isFlagged = flaggedIngredientNames.has(ingredient.name.toLowerCase().trim());
              return (
              <View key={ingredient.id} style={[styles.ingredientCard, isFlagged && styles.ingredientCardFlagged]}>
                <View style={styles.ingredientMain}>
                  <View style={styles.ingredientNameRow}>
                    <Text style={styles.ingredientName}>{ingredient.name}</Text>
                    {isFlagged ? (
                      <View style={styles.flaggedPill}>
                        <Text style={styles.flaggedPillText}>Health flag</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.ingredientMeta}>
                    {ingredient.amount}
                    {ingredient.pieces ? ` · ${ingredient.pieces}` : ""}
                  </Text>
                  <Text style={styles.ingredientPrice}>₱{ingredient.price}</Text>
                </View>
                <View
                  style={[
                    styles.stockBadge,
                    ingredient.inStock ? styles.inStockBadge : styles.toBuyBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.stockBadgeText,
                      ingredient.inStock ? styles.inStockText : styles.toBuyText,
                    ]}
                  >
                    {ingredient.inStock ? "In Stock" : "To Buy"}
                  </Text>
                </View>
              </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.listSection}>
            {dish.steps.map((step, index) => {
              const stepHay = step.text.toLowerCase();
              const stepFlagged =
                healthPrefs.showIngredientWarnings &&
                ([...flaggedIngredientNames].some((name) => stepHay.includes(name)) ||
                  healthConflicts.some((c) => c.matched.some((m) => stepHay.includes(m.toLowerCase()))));
              return (
              <View key={`${dish.id}-step-${index}`} style={[styles.stepCard, stepFlagged && styles.stepCardFlagged]}>
                <View style={styles.stepNumber}>
                  <Text style={styles.stepNumberText}>{index + 1}</Text>
                </View>
                <View style={styles.stepBodyWrap}>
                  <Text style={styles.stepText}>{step.text}</Text>
                  {stepFlagged ? <Text style={styles.flaggedText}>Contains an ingredient flagged by your health settings</Text> : null}
                  {step.durationMinutes ? (
                    <View style={styles.stepDurationPill}>
                      <Clock color={colors.textMuted} size={12} />
                      <Text style={styles.stepDurationText}>{step.durationMinutes} min</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              );
            })}
          </View>
        )}

      </ScrollView>

      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Let's Cook"
          accessibilityState={{ disabled: !canCook }}
          disabled={!canCook}
          style={[styles.primaryButton, !canCook && styles.primaryButtonDisabled]}
          onPress={() =>
            router.push({
              pathname: "/cook/[id]",
              params: { id: dish.id, servings: String(servings) },
            } as any)
          }
        >
          <ChefHat color={colors.white} size={18} />
          <Text style={styles.primaryButtonText}>Let's Cook</Text>
        </Pressable>
        {!canCook ? (
          <Text style={styles.cookHintText}>Complete your ingredients first to start cooking.</Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add missing ingredients to Palengke"
          style={styles.secondaryButton}
          onPress={() => void handleAddMissingToPalengke()}
        >
          <ShoppingBasket color={colors.primary} size={18} />
          <Text style={styles.secondaryButtonText}>Add Missing to Palengke</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
  },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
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
  navTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  notFound: {
    marginTop: 24,
    fontSize: 16,
    color: colors.textMuted,
  },
  topCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  coverImage: {
    width: "100%",
    height: 240,
    backgroundColor: "#E8EFEF",
  },
  topCardBody: {
    padding: 16,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    alignItems: "flex-start",
  },
  dishTitle: {
    flex: 1,
    fontSize: 24,
    fontWeight: "800",
    color: colors.text,
  },
  dishPrice: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.tertiary,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
  },
  servingsRow: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  servingsLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  servingsText: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
  },
  servingsControl: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  servingsButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  servingsValue: {
    minWidth: 32,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  healthWarning: {
    marginTop: 14,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FDBA74",
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  healthWarningTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#9A3412",
  },
  healthWarningText: {
    fontSize: 12,
    lineHeight: 18,
    color: "#9A3412",
  },
  tabRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
    marginBottom: 14,
  },
  tabButton: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  tabButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  tabTextActive: {
    color: colors.white,
  },
  listSection: {
    gap: 10,
  },
  ingredientCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
  },
  ingredientCardFlagged: {
    borderColor: "#FDBA74",
    backgroundColor: "#FFF7ED",
  },
  ingredientMain: {
    flex: 1,
  },
  ingredientNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  ingredientName: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
  },
  flaggedPill: {
    backgroundColor: "#FFEDD5",
    borderWidth: 1,
    borderColor: "#FDBA74",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  flaggedPillText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#C2410C",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  flaggedText: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: "700",
    color: "#C2410C",
  },
  ingredientMeta: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 4,
  },
  ingredientPrice: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.tertiary,
    marginTop: 6,
  },
  stockBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  inStockBadge: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
  },
  toBuyBadge: {
    backgroundColor: colors.surface,
    borderColor: colors.secondary,
  },
  stockBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  inStockText: {
    color: colors.primary,
  },
  toBuyText: {
    color: colors.secondary,
  },
  stepCard: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
  },
  stepCardFlagged: {
    borderColor: "#FDBA74",
    backgroundColor: "#FFF7ED",
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepNumberText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },
  stepBodyWrap: {
    flex: 1,
  },
  stepText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  stepDurationPill: {
    marginTop: 8,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stepDurationText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
  },
  stepTimerBlock: {
    marginTop: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
    gap: 10,
  },
  stepTimerMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stepTimerTime: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  stepTimerAssigned: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
  },
  stepTimerActions: {
    flexDirection: "row",
    gap: 8,
  },
  stepTimerButton: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  stepTimerButtonPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  stepTimerButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
  },
  stepTimerButtonPrimaryText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.white,
  },
  actions: {
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  primaryButton: {
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryButtonDisabled: {
    opacity: 0.45,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.white,
  },
  cookHintText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: -2,
  },
  secondaryButton: {
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.primary,
  },
});
}
