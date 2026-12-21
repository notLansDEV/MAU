import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import * as Notifications from "expo-notifications";
import {
  ALLERGY_OPTIONS,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from "@/features/settings/settingsStore";
import { isDishExcludedByHealth } from "@/features/settings/healthFilters";
import { BellRing, ChefHat, Clock, Settings, Package, Search, Users, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { type AppColors } from "@/constants/colors";
import { useTheme } from "@/theme/ThemeProvider";
import { CATEGORIES, DISHES, type Category, type Dish } from "@/data/dishes";
import { getHiddenBuiltinDishIds } from "@/features/dishes/builtinDishStore";
import { entriesStore } from "@/features/budget/entriesStore";
import { listDishes, listStockItems } from "@/db/repo";
import { applyPantryToDish, mapDishRowToDish } from "@/data/dishMapper";
import { DISH_PLACEHOLDER } from "@/constants/placeholders";
import { Skeleton } from "@/components/Skeleton";

// Dish data is shared from @/data/dishes

export default function DiscoverScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -10,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim]);
  const [dbDishes, setDbDishes] = useState<Dish[]>([]);
  const [hiddenBuiltinIds, setHiddenBuiltinIds] = useState<string[]>([]);
  const [pantryNames, setPantryNames] = useState<Set<string>>(new Set());
  const visibleBuiltinDishes = useMemo(
    () => DISHES.filter((d) => !hiddenBuiltinIds.includes(d.id)).map((d) => applyPantryToDish(d, pantryNames)),
    [hiddenBuiltinIds, pantryNames],
  );
  const allDishes = useMemo(() => {
    const merged = [...dbDishes, ...visibleBuiltinDishes];
    const seen = new Set<string>();
    return merged.filter((d) => {
      const key = d.title.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [dbDishes, visibleBuiltinDishes]);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<Category>("All Ulam");
  const [featuredDish, setFeaturedDish] = useState<Dish>(DISHES[0]);
  const [randomModalVisible, setRandomModalVisible] = useState(false);
  const [randomPick, setRandomPick] = useState<Dish>(DISHES[0]);
  const [setupStep, setSetupStep] = useState<"allergies" | "notification" | null>(null);
  const [setupAllergies, setSetupAllergies] = useState<string[]>([]);
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [savingSetup, setSavingSetup] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const initialLoadDone = useRef(false);

  const loadDishes = useCallback(async () => {
    try {
      const [rows, hiddenIds, stockRows] = await Promise.all([listDishes(), getHiddenBuiltinDishIds(), listStockItems()]);
      const pantryNames = new Set(stockRows.filter((s) => s.status !== "Out of Stock").map((s) => s.name));
      setPantryNames(pantryNames);
      const mapped = rows.map((r) => mapDishRowToDish(r, pantryNames));
      setDbDishes(mapped);
      setHiddenBuiltinIds(hiddenIds);
      const visibleBuiltins = DISHES.filter((d) => !hiddenIds.includes(d.id)).map((d) => applyPantryToDish(d, pantryNames));
      const first = mapped[0] ?? visibleBuiltins[0];
      if (first) {
        setFeaturedDish((prev) => {
          const next = [...mapped, ...visibleBuiltins].find((d) => d.id === prev?.id);
          return next ?? first;
        });
        setRandomPick((prev) => {
          const next = [...mapped, ...visibleBuiltins].find((d) => d.id === prev?.id);
          return next ?? first;
        });
      }
    } catch (e) {
      console.warn("Failed to load dishes", e);
    } finally {
      if (!initialLoadDone.current) {
        initialLoadDone.current = true;
        setInitialLoading(false);
      }
    }
  }, []);

  const [weeklyBudget, setWeeklyBudget] = useState(DEFAULT_SETTINGS.weeklyBudget);
  const totalSpent = useMemo(() => entriesStore.get().filter((e) => e.kind === "expense").reduce((sum, e) => sum + e.amount, 0), [entriesStore.get()]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [healthPrefs, setHealthPrefs] = useState({
    allergies: DEFAULT_SETTINGS.allergies,
    lowSodium: DEFAULT_SETTINGS.lowSodium,
    lowSugar: DEFAULT_SETTINGS.lowSugar,
    lowPurine: DEFAULT_SETTINGS.lowPurine,
    lowCholesterol: DEFAULT_SETTINGS.lowCholesterol,
    strictAllergens: DEFAULT_SETTINGS.strictAllergens,
  });
  const loadUserSettings = useCallback(async () => {
    try {
      const settings = await loadSettings();
      setWeeklyBudget(settings.weeklyBudget);
      setHealthPrefs({
        allergies: settings.allergies ?? [],
        lowSodium: settings.lowSodium,
        lowSugar: settings.lowSugar,
        lowPurine: settings.lowPurine,
        lowCholesterol: settings.lowCholesterol,
        strictAllergens: settings.strictAllergens,
      });
    } catch (e) {
      console.warn("Failed to load settings", e);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    void loadDishes();
    void loadUserSettings();
  }, [loadDishes, loadUserSettings]));
  const spinValue = useMemo(() => new Animated.Value(0), []);
  const spinRotate = useMemo(
    () =>
      spinValue.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", "720deg"],
      }),
    [spinValue],
  );

  const healthyDishes = useMemo(
    () => allDishes.filter((dish) => !isDishExcludedByHealth(dish, healthPrefs)),
    [allDishes, healthPrefs]
  );

  useEffect(() => {
    if (healthyDishes.length === 0) return;
    setFeaturedDish((prev) => (healthyDishes.some((d) => d.id === prev?.id) ? prev : healthyDishes[0]));
    setRandomPick((prev) => (healthyDishes.some((d) => d.id === prev?.id) ? prev : healthyDishes[0]));
  }, [healthyDishes]);

  const filteredDishes = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return healthyDishes.filter((dish) => {
      const matchesCategory =
        activeCategory === "All Ulam" || dish.category === activeCategory;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        dish.title.toLowerCase().includes(normalizedQuery) ||
        dish.description.toLowerCase().includes(normalizedQuery);

      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, query, healthyDishes]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const settings = await loadSettings();
        if (!cancelled && settings.hasOnboarded && !settings.hasSeenSetupPrompt) {
          setSetupAllergies(settings.allergies ?? []);
          setSetupStep("allergies");
        }
      } catch (e) {
        console.warn("Failed to load setup prompt state", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleSetupAllergy = (item: string) => {
    setSetupAllergies((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    );
  };

  const requestNotificationReminder = async () => {
    try {
      const result = await Notifications.requestPermissionsAsync();
      const granted = result.granted || result.status === "granted";
      setNotifStatus(granted ? "enabled" : "denied");
    } catch (e) {
      console.warn("Notification permission failed", e);
      setNotifStatus("unavailable");
    }
  };

  const finishAllergySetup = async (save: boolean) => {
    if (savingSetup) return;
    setSavingSetup(true);
    try {
      const current = await loadSettings();
      await saveSettings({
        ...current,
        allergies: save ? setupAllergies : current.allergies,
      });
      setSetupStep("notification");
    } catch (e) {
      console.warn("Failed to save allergies setup", e);
    } finally {
      setSavingSetup(false);
    }
  };

  const finishNotificationSetup = async () => {
    if (savingSetup) return;
    setSavingSetup(true);
    try {
      const current = await loadSettings();
      await saveSettings({
        ...current,
        hasSeenSetupPrompt: true,
      });
    } catch (e) {
      console.warn("Failed to save notification setup", e);
    } finally {
      setSavingSetup(false);
      setSetupStep(null);
    }
  };

  const pickRandomDish = () => {
    const pool = filteredDishes.length > 0 ? filteredDishes : healthyDishes.length > 0 ? healthyDishes : allDishes;
    const nextDish = pool[Math.floor(Math.random() * pool.length)];
    setFeaturedDish(nextDish);
    setRandomPick(nextDish);
    return nextDish;
  };

  const openRandomizer = () => {
    pickRandomDish();
    setRandomModalVisible(true);
  };

  const spinAgain = () => {
    if (isSpinning) return;

    setIsSpinning(true);
    spinValue.setValue(0);

    Animated.timing(spinValue, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      const pool = filteredDishes.length > 0 ? filteredDishes : healthyDishes.length > 0 ? healthyDishes : allDishes;
      let nextDish = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1) {
        let attempts = 0;
        while (nextDish.id === randomPick.id && attempts < 5) {
          nextDish = pool[Math.floor(Math.random() * pool.length)];
          attempts += 1;
        }
      }
      setFeaturedDish(nextDish);
      setRandomPick(nextDish);
      setIsSpinning(false);
    });
  };

  return (
    <>
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <View style={styles.brand}>
            <Text style={styles.logo}>MAU</Text>
            <Text style={styles.tagline}>Mau, Ano Ulam?</Text>
          </View>

          <View style={styles.topBarRight}>
            <View style={styles.budgetPill}>
              <Text style={styles.budgetLabel}>Weekly Budget</Text>
              <Text style={styles.budgetValue}>P {totalSpent}/{weeklyBudget}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open settings"
              style={styles.menuButton}
              hitSlop={8}
              onPress={() => router.push("/settings")}
            >
              <Settings color={colors.primary} size={28} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>

        <View style={styles.searchBar}>
          <Search color={colors.textMuted} size={20} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search dishes, ingredients, or cravings"
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            returnKeyType="search"
          />
        </View>

        <View style={styles.randomCard}>
          <View style={styles.randomContent}>
            <Text style={styles.randomEyebrow}>Ulam Picker</Text>
            <Text style={styles.randomTitle}>Ano ulam mamaya?</Text>
            <Text style={styles.randomDescription}>
              Answer a quick survey and get dishes that fit your budget, time, and vibe.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open ulam picker"
            style={styles.diceButton}
            onPress={() => router.push("/suggest" as any)}
          >
            <ChefHat color={colors.white} size={28} strokeWidth={2.2} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryRow}
        >
          {CATEGORIES.map((category) => {
            const active = category === activeCategory;
            return (
              <Pressable
                key={category}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setActiveCategory(category)}
                style={[styles.categoryChip, active && styles.categoryChipActive]}
              >
                <Text
                  style={[
                    styles.categoryChipText,
                    active && styles.categoryChipTextActive,
                  ]}
                >
                  {category}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Ready to Cook</Text>
          <Text style={styles.sectionCount}>{filteredDishes.length} dishes</Text>
        </View>

        <View style={styles.cards}>
          {initialLoading
            ? [0, 1, 2].map((i) => (
                <View key={`skeleton-${i}`} style={styles.card}>
                  <Skeleton height={180} radius={0} />
                  <View style={styles.cardBody}>
                    <View style={styles.cardTitleRow}>
                      <Skeleton width="62%" height={20} />
                      <Skeleton width={52} height={20} />
                    </View>
                    <Skeleton width="92%" height={13} style={{ marginTop: 6 }} />
                    <Skeleton width="74%" height={13} style={{ marginTop: 6 }} />
                    <View style={{ flexDirection: "row", gap: 14, marginTop: 10 }}>
                      <Skeleton width={72} height={14} />
                      <Skeleton width={90} height={14} />
                    </View>
                  </View>
                </View>
              ))
            : filteredDishes.map((dish) => (
            <Pressable
              key={dish.id}
              style={styles.card}
              accessibilityRole="button"
              accessibilityLabel={`Open ${dish.title}`}
              onPress={() => router.push(`/dish/${dish.id}`)}
            >
              <View style={styles.imageWrap}>
                <Image
                  source={dish.image ? { uri: dish.image } : DISH_PLACEHOLDER}
                  style={styles.cardImage}
                  contentFit="cover"
                />
                <View
                  style={[
                    styles.pantryBadge,
                    dish.pantryHave === dish.pantryTotal && styles.pantryBadgeComplete,
                  ]}
                >
                  <Package
                    color={
                      dish.pantryHave === dish.pantryTotal
                        ? colors.primary
                        : colors.secondary
                    }
                    size={14}
                  />
                  <Text
                    style={[
                      styles.pantryBadgeText,
                      dish.pantryHave === dish.pantryTotal &&
                        styles.pantryBadgeTextComplete,
                    ]}
                  >
                    {dish.pantryHave}/{dish.pantryTotal} In Stock
                  </Text>
                </View>
              </View>
              <View style={styles.cardBody}>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.cardTitle}>{dish.title}</Text>
                  <Text style={styles.cardPrice}>₱{dish.price}</Text>
                </View>
                <Text style={styles.cardDescription}>{dish.description}</Text>
                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Clock color={colors.secondary} size={15} />
                    <Text style={styles.metaText}>{dish.minutes + dish.prepMinutes} min</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Users color={colors.secondary} size={15} />
                    <Text style={styles.metaText}>{dish.servings} servings</Text>
                  </View>
                  <View style={styles.metaBadge}>
                    <Text style={styles.metaBadgeText}>{dish.category}</Text>
                  </View>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
        </ScrollView>

        <Animated.View
          style={[
            styles.suggestFabWrap,
            { bottom: Math.max(insets.bottom, 8) + 6, transform: [{ translateY: floatAnim }] },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open ulam picker suggestion"
            style={styles.suggestFab}
            onPress={() => router.push("/suggest" as any)}
          >
            <ChefHat color={colors.white} size={22} />
            <Text style={styles.suggestFabText}>Suggest</Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>

      {randomModalVisible ? (
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setRandomModalVisible(false)}
          />
          <View style={styles.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              <View style={styles.modalTopBar}>
                <View style={styles.modalHeading}>
                  <View style={styles.modalTitleRow}>
                    <ChefHat color={colors.primary} size={20} />
                    <Text style={styles.modalTitle}>Mau&apos;s pick</Text>
                  </View>
                  <Text style={styles.modalSubtitle}>
                    Match to your budget &amp; pantry
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close randomizer"
                  onPress={() => setRandomModalVisible(false)}
                  style={styles.modalCloseButton}
                  hitSlop={8}
                >
                  <X color={colors.text} size={22} />
                </Pressable>
              </View>

              <View style={styles.modalImageWrap}>
                <Image
                  source={{ uri: randomPick.image }}
                  style={styles.modalImage}
                  contentFit="cover"
                />
                {isSpinning ? (
                  <View style={styles.spinOverlay}>
                    <Animated.View
                      style={{
                        transform: [{ rotate: spinRotate }],
                      }}
                    >
                      <ChefHat color={colors.white} size={56} strokeWidth={2.2} />
                    </Animated.View>
                  </View>
                ) : null}
              </View>

              <View style={styles.modalBody}>
                <View style={styles.modalDishHeader}>
                  <Text style={styles.modalDishTitle}>{randomPick.title}</Text>
                  <Text style={styles.modalDishPrice}>₱{randomPick.price}</Text>
                </View>

                <View style={styles.modalMetaRow}>
                  <View style={styles.metaItem}>
                    <Clock color={colors.secondary} size={15} />
                    <Text style={styles.metaText}>
                      {randomPick.minutes + randomPick.prepMinutes} min total
                    </Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Users color={colors.secondary} size={15} />
                    <Text style={styles.metaText}>{randomPick.servings} servings</Text>
                  </View>
                  <View style={styles.modalCategoryBadge}>
                    <Text style={styles.metaBadgeText}>{randomPick.category}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.modalActions}>
                <View style={styles.modalActionRow}>
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.spinAgainButton, isSpinning && styles.buttonDisabled]}
                    onPress={spinAgain}
                    disabled={isSpinning}
                  >
                    <ChefHat color={colors.primary} size={18} />
                    <Text style={styles.spinAgainText}>
                      {isSpinning ? "Spinning..." : "Spin again"}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.cookTodayButton}
                    onPress={() => {
                      setRandomModalVisible(false);
                      router.push(`/dish/${randomPick.id}`);
                    }}
                  >
                    <Text style={styles.cookTodayText}>Cook today</Text>
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="button"
                  style={styles.viewRecipeButton}
                  onPress={() => {
                    setRandomModalVisible(false);
                    router.push(`/dish/${randomPick.id}`);
                  }}
                >
                  <Text style={styles.viewRecipeText}>
                    View Full Recipe &amp; Ingredients
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      ) : null}

      <Modal
        visible={setupStep === "allergies"}
        transparent
        animationType="slide"
        onRequestClose={() => void finishAllergySetup(false)}
      >
        <View style={styles.setupOverlay}>
          <Pressable style={styles.setupBackdrop} onPress={() => void finishAllergySetup(false)} />
          <View style={styles.setupSheet}>
            <View style={styles.setupHandle} />
            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              <Text style={styles.setupEyebrow}>1 OF 2 • ALLERGIES</Text>
              <Text style={styles.setupTitle}>Any allergies or food to avoid?</Text>
              <Text style={styles.setupBody}>
                Select what applies. Mau will avoid these when suggesting ulam.
              </Text>

              <View style={styles.setupSection}>
                <Text style={styles.setupSectionTitle}>Choose allergies</Text>
                <Text style={styles.setupSectionBody}>
                  You can update this anytime in Settings.
                </Text>
                <View style={styles.setupPillsWrap}>
                  {ALLERGY_OPTIONS.map((item) => {
                    const active = setupAllergies.includes(item);
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => toggleSetupAllergy(item)}
                        style={[styles.setupPill, active && styles.setupPillActive]}
                      >
                        <Text style={[styles.setupPillText, active && styles.setupPillTextActive]}>
                          {item}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.setupActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void finishAllergySetup(false)}
                  style={styles.setupSecondary}
                  disabled={savingSetup}
                >
                  <Text style={styles.setupSecondaryText}>Skip</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void finishAllergySetup(true)}
                  style={[styles.setupPrimary, savingSetup && styles.buttonDisabled]}
                  disabled={savingSetup}
                >
                  <Text style={styles.setupPrimaryText}>{savingSetup ? "Saving..." : "Save & continue"}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={setupStep === "notification"}
        transparent
        animationType="slide"
        onRequestClose={() => void finishNotificationSetup()}
      >
        <View style={styles.setupOverlay}>
          <Pressable style={styles.setupBackdrop} onPress={() => void finishNotificationSetup()} />
          <View style={styles.setupSheet}>
            <View style={styles.setupHandle} />
            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              <Text style={styles.setupEyebrow}>2 OF 2 • NOTIFICATIONS</Text>
              <Text style={styles.setupTitle}>Remind me to plan meals</Text>
              <Text style={styles.setupBody}>
                Get gentle reminders so you never get stuck on “ano ulam?” again.
              </Text>

              <View style={styles.setupSection}>
                <Text style={styles.setupSectionTitle}>Enable notifications</Text>
                <Text style={styles.setupSectionBody}>
                  Mau can remind you to plan meals and check your pantry.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Enable notifications"
                  onPress={() => void requestNotificationReminder()}
                  style={styles.notifButton}
                >
                  <BellRing color={colors.primary} size={18} />
                  <Text style={styles.notifButtonText}>
                    {notifStatus === "enabled"
                      ? "Notifications enabled"
                      : notifStatus === "denied"
                        ? "Permission denied (tap to try again)"
                        : notifStatus === "unavailable"
                          ? "Notifications unavailable"
                          : "Enable notifications"}
                  </Text>
                </Pressable>
                {Platform.OS === "android" ? (
                  <Text style={styles.notifHint}>Android will show a permission prompt.</Text>
                ) : null}
              </View>

              <View style={styles.setupActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void finishNotificationSetup()}
                  style={styles.setupSecondary}
                  disabled={savingSetup}
                >
                  <Text style={styles.setupSecondaryText}>Not now</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void finishNotificationSetup()}
                  style={[styles.setupPrimary, savingSetup && styles.buttonDisabled]}
                  disabled={savingSetup}
                >
                  <Text style={styles.setupPrimaryText}>{savingSetup ? "Saving..." : "Done"}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scroll: {
    flex: 1,
  },
  container: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 12,
    paddingBottom: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  brand: {
    flexShrink: 1,
  },
  logo: {
    fontSize: 32,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 1,
  },
  tagline: {
    fontSize: 13,
    color: colors.secondary,
    marginTop: 2,
    fontWeight: "500",
  },
  topBarRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  budgetPill: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "flex-end",
  },
  budgetLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: "500",
  },
  budgetValue: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.tertiary,
    marginTop: 1,
  },
  menuButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    paddingVertical: 0,
  },
  randomCard: {
    marginTop: 16,
    backgroundColor: colors.primary,
    borderRadius: 20,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  randomContent: {
    flex: 1,
  },
  randomEyebrow: {
    color: "#CFE3E4",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  randomTitle: {
    color: colors.white,
    fontSize: 24,
    fontWeight: "800",
    marginTop: 4,
  },
  randomDescription: {
    color: "#E4F0F0",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  randomPick: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 12,
  },
  diceButton: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  suggestFabWrap: {
    position: "absolute",
    right: 20,
    zIndex: 20,
  },
  suggestFab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 999,
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  suggestFabText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "800",
  },
  categoryRow: {
    paddingVertical: 16,
    gap: 10,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
  },
  categoryChipTextActive: {
    color: colors.white,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.text,
  },
  sectionCount: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: "500",
  },
  cards: {
    gap: 14,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  imageWrap: {
    position: "relative",
  },
  cardImage: {
    width: "100%",
    height: 180,
    backgroundColor: "#E8EFEF",
  },
  cardBody: {
    padding: 14,
  },
  cardTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  cardTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
  },
  cardPrice: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.tertiary,
  },
  cardDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
    marginTop: 6,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 12,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  metaText: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: "500",
  },
  pantryBadge: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.secondary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pantryBadgeComplete: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
  },
  pantryBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.secondary,
  },
  pantryBadgeTextComplete: {
    color: colors.primary,
  },
  metaBadge: {
    marginLeft: "auto",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  metaBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.primary,
  },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    padding: 20,
    zIndex: 1000,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 24,
    overflow: "hidden",
    maxWidth: 520,
    width: "100%",
    alignSelf: "center",
    maxHeight: "90%",
    elevation: 8,
  },
  modalTopBar: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: 18,
    paddingBottom: 14,
    gap: 12,
  },
  modalHeading: {
    flex: 1,
  },
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.text,
  },
  modalSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 4,
  },
  modalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  modalImageWrap: {
    position: "relative",
  },
  modalImage: {
    width: "100%",
    height: 220,
    backgroundColor: "#E8EFEF",
  },
  spinOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 81, 87, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalBody: {
    padding: 18,
  },
  modalDishHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  modalDishTitle: {
    flex: 1,
    fontSize: 24,
    fontWeight: "800",
    color: colors.text,
  },
  modalDishPrice: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.tertiary,
  },
  modalMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
  },
  modalCategoryBadge: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  modalActions: {
    padding: 18,
    paddingTop: 0,
    gap: 10,
  },
  modalActionRow: {
    flexDirection: "row",
    gap: 10,
  },
  spinAgainButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.white,
  },
  spinAgainText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.primary,
  },
  cookTodayButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  cookTodayText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.white,
  },
  viewRecipeButton: {
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  viewRecipeText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.secondary,
  },
  setupOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 23, 0.35)",
  },
  setupBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  setupSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: "88%",
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  setupHandle: {
    width: 44,
    height: 5,
    borderRadius: 999,
    backgroundColor: colors.border,
    alignSelf: "center",
    marginBottom: 16,
  },
  setupEyebrow: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: colors.secondary,
    marginBottom: 8,
  },
  setupTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800",
    color: colors.primary,
    marginBottom: 8,
  },
  setupBody: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textMuted,
    marginBottom: 18,
  },
  setupSection: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  setupSectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 4,
  },
  setupSectionBody: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textMuted,
    marginBottom: 14,
  },
  setupPillsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  setupPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  setupPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  setupPillText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  setupPillTextActive: {
    color: colors.white,
  },
  notifButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    alignSelf: "flex-start",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  notifButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },
  notifHint: {
    marginTop: 10,
    fontSize: 12,
    color: colors.textMuted,
  },
  setupActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
    marginBottom: 8,
  },
  setupSecondary: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  setupSecondaryText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
  },
  setupPrimary: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  setupPrimaryText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.white,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
}
