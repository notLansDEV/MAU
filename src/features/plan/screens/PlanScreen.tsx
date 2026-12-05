import { Image } from "expo-image";
import {
  ArrowLeftRight,
  Check,
  Dices,
  Menu,
  Plus,
  Search,
  ShoppingBasket,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Colors } from "@/constants/colors";
import { CATEGORIES, DISHES, type Category, type Dish } from "@/data/dishes";
import { listDishes, listPlannedMeals, upsertPlannedMeal } from "@/db/repo";
import type { DishRow } from "@/db/schema";

function mapDishRow(row: DishRow): Dish {
  let categories: string[] = [];
  let ingredients: any[] = [];
  let steps: string[] = [];
  try { categories = JSON.parse(row.categoriesJson || "[]"); } catch {}
  try { ingredients = JSON.parse(row.ingredientsJson || "[]"); } catch {}
  try { steps = JSON.parse(row.stepsJson || "[]"); } catch {}
  const category = (categories.includes("Swak P150") ? "Swak P150" : categories.includes("Pantry Match") ? "Pantry Match" : "Ulam") as Dish["category"];
  return {
    id: row.id, title: row.name, price: Number(row.budget || 0) || 0,
    description: categories.filter(Boolean).join(" • ") || "Saved family recipe",
    minutes: Number(row.cookTime || 0) || 0, prepMinutes: Number(row.prepTime || 0) || 0,
    servings: 1, category, mealTypes: ["Lunch", "Dinner"],
    image: row.coverUri || "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=80",
    pantryHave: 0, pantryTotal: ingredients.length,
    ingredients: ingredients.map((ing: any, idx: number) => ({ id: `${row.id}-${idx}`, name: ing.name || "Ingredient", amount: ing.portion || "", price: 0, inStock: false })),
    steps,
  };
}

type MealType = "Breakfast" | "Lunch" | "Merienda" | "Dinner";

type MealBadge = "In Stock" | "Needs Kangkong" | "Optional";

type PlannedMeal = {
  id: string;
  meal: MealType;
  title: string;
  price: number;
  prepMinutes: number;
  cookMinutes: number;
  image: string;
  badges: MealBadge[];
  empty?: boolean;
};

type DayPlan = {
  key: string;
  short: string;
  label: string;
  date: string;
  budget: number;
  meals: PlannedMeal[];
};

const WEEK_PLANS: DayPlan[] = [
  {
    key: "mon",
    short: "Mon",
    label: "Monday",
    date: "Dec 1",
    budget: 325,
    meals: [
      {
        id: "mon-breakfast",
        meal: "Breakfast",
        title: "Tapsilog",
        price: 95,
        prepMinutes: 10,
        cookMinutes: 15,
        image:
          "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80",
        badges: ["In Stock"],
      },
      {
        id: "mon-lunch",
        meal: "Lunch",
        title: "Chicken Adobo",
        price: 180,
        prepMinutes: 10,
        cookMinutes: 35,
        image:
          "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=900&q=80",
        badges: ["In Stock", "Optional"],
      },
      {
        id: "mon-merienda",
        meal: "Merienda",
        title: "",
        price: 0,
        prepMinutes: 0,
        cookMinutes: 0,
        image: "",
        badges: [],
        empty: true,
      },
      {
        id: "mon-dinner",
        meal: "Dinner",
        title: "Ginisang Monggo",
        price: 120,
        prepMinutes: 10,
        cookMinutes: 40,
        image:
          "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80",
        badges: ["Needs Kangkong"],
      },
    ],
  },
  {
    key: "tue",
    short: "Tue",
    label: "Tuesday",
    date: "Dec 2",
    budget: 300,
    meals: [
      {
        id: "tue-breakfast",
        meal: "Breakfast",
        title: "Champorado",
        price: 75,
        prepMinutes: 5,
        cookMinutes: 20,
        image:
          "https://images.unsplash.com/photo-1517673400267-0251440c45dc?auto=format&fit=crop&w=900&q=80",
        badges: ["In Stock"],
      },
      {
        id: "tue-lunch",
        meal: "Lunch",
        title: "Pinakbet",
        price: 130,
        prepMinutes: 15,
        cookMinutes: 30,
        image:
          "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80",
        badges: ["Needs Kangkong", "Optional"],
      },
      {
        id: "tue-merienda",
        meal: "Merienda",
        title: "Turon",
        price: 60,
        prepMinutes: 10,
        cookMinutes: 10,
        image:
          "https://images.unsplash.com/photo-1505253758473-96b7015fcd40?auto=format&fit=crop&w=900&q=80",
        badges: ["In Stock"],
      },
      {
        id: "tue-dinner",
        meal: "Dinner",
        title: "Tokwat Baboy",
        price: 145,
        prepMinutes: 15,
        cookMinutes: 25,
        image:
          "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
        badges: ["In Stock"],
      },
    ],
  },
  { key: "wed", short: "Wed", label: "Wednesday", date: "Dec 3", budget: 350, meals: [] },
  { key: "thu", short: "Thu", label: "Thursday", date: "Dec 4", budget: 350, meals: [] },
  { key: "fri", short: "Fri", label: "Friday", date: "Dec 5", budget: 350, meals: [] },
  { key: "sat", short: "Sat", label: "Saturday", date: "Dec 6", budget: 400, meals: [] },
  { key: "sun", short: "Sun", label: "Sunday", date: "Dec 7", budget: 400, meals: [] },
];

const MEAL_ORDER: MealType[] = ["Breakfast", "Lunch", "Merienda", "Dinner"];

function mealMeta(meal: PlannedMeal) {
  const totalMinutes = meal.prepMinutes + meal.cookMinutes;
  const status = meal.badges[0] ?? "Planned";
  return `₱${meal.price} • ${totalMinutes}m • ${status}`;
}

export default function PlanScreen() {
  const [selectedDayKey, setSelectedDayKey] = useState("mon");
  const [dbDishes, setDbDishes] = useState<Dish[]>([]);
  const allDishes = useMemo(() => [...dbDishes, ...DISHES], [dbDishes]);
  const [plannedOverrides, setPlannedOverrides] = useState<Record<string, PlannedMeal>>({});
  const selectedDay = WEEK_PLANS.find((day) => day.key === selectedDayKey) ?? WEEK_PLANS[0];
  const [swapVisible, setSwapVisible] = useState(false);
  const [swapMeal, setSwapMeal] = useState<PlannedMeal | null>(null);
  const [swapSearch, setSwapSearch] = useState("");
  const [swapCategory, setSwapCategory] = useState<Category>("All Ulam");
  const [selectedSwapDishId, setSelectedSwapDishId] = useState<string | null>(null);
  const swapAnim = useMemo(() => new Animated.Value(0), []);
  const dragY = useMemo(() => new Animated.Value(0), []);
  const swapTranslate = useMemo(
    () =>
      swapAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [700, 0],
      }),
    [swapAnim],
  );

  const meals = useMemo(() => {
    const base = selectedDay.meals.length > 0 ? selectedDay.meals : MEAL_ORDER.map((meal) => ({
      id: `${selectedDay.key}-${meal.toLowerCase()}`,
      meal,
      title: "",
      price: 0,
      prepMinutes: 0,
      cookMinutes: 0,
      image: "",
      badges: [] as MealBadge[],
      empty: meal === "Merienda",
    }));
    return base.map((m) => plannedOverrides[`${selectedDay.key}-${m.meal}`] ?? m);
  }, [selectedDay, plannedOverrides]);

  const swapOptions = useMemo(() => {
    const normalized = swapSearch.trim().toLowerCase();
    return allDishes.filter((dish) => {
      const matchesMeal =
        swapMeal?.meal === "Merienda"
          ? dish.mealTypes.includes("Merienda")
          : !dish.mealTypes.includes("Merienda");
      const matchesCategory = swapCategory === "All Ulam" || dish.category === swapCategory;
      const matchesSearch =
        normalized.length === 0 ||
        dish.title.toLowerCase().includes(normalized) ||
        dish.description.toLowerCase().includes(normalized);
      return matchesMeal && matchesCategory && matchesSearch;
    });
  }, [swapCategory, swapMeal, swapSearch, allDishes]);

  const loadPlanData = useCallback(async () => {
    try {
      const [dishRows, plannedRows] = await Promise.all([listDishes(), listPlannedMeals()]);
      setDbDishes(dishRows.map(mapDishRow));
      const map: Record<string, PlannedMeal> = {};
      for (const row of plannedRows) {
        map[`${row.day}-${row.dishName ? "" : ""}`] = map[`${row.day}`] ?? undefined as any;
      }
      // rebuild by day+meal key from stored day+name convention: id `${day}-${meal}`
      const overrides: Record<string, PlannedMeal> = {};
      for (const row of plannedRows) {
        // row.day stores selectedDayKey; row.id stores meal key like `${day}-${meal}`
        const mealName = row.id.split("-").slice(1).join("-"); // e.g. Lunch
        const mealLabel = mealName.charAt(0).toUpperCase() + mealName.slice(1);
        overrides[`${row.day}-${mealLabel}`] = {
          id: row.id,
          meal: mealLabel as any,
          title: row.dishName,
          price: row.cost,
          prepMinutes: 0,
          cookMinutes: 0,
          image: row.imageUri,
          badges: [],
          empty: false,
        };
      }
      setPlannedOverrides(overrides);
    } catch (e) {
      console.warn("Failed to load plan data", e);
    }
  }, []);

  useFocusEffect(useCallback(() => { loadPlanData(); }, [loadPlanData]));

  const applySwap = async () => {
    if (!swapMeal) { closeSwapModal(); return; }
    const chosen = allDishes.find((d) => d.id === selectedSwapDishId);
    if (!chosen) { closeSwapModal(); return; }
    const key = `${selectedDay.key}-${swapMeal.meal}`;
    const next: PlannedMeal = {
      id: key,
      meal: swapMeal.meal,
      title: chosen.title,
      price: chosen.price,
      prepMinutes: chosen.prepMinutes,
      cookMinutes: chosen.minutes,
      image: chosen.image,
      badges: swapMeal.badges ?? [],
      empty: false,
    };
    setPlannedOverrides((prev) => ({ ...prev, [key]: next }));
    try {
      const now = new Date();
      await upsertPlannedMeal({
        id: key,
        day: selectedDay.key,
        dishId: chosen.id,
        dishName: chosen.title,
        cost: chosen.price,
        servings: chosen.servings || 1,
        imageUri: chosen.image,
        createdAt: now,
        updatedAt: now,
      });
    } catch (e) {
      console.warn("Failed to save planned meal", e);
    }
    closeSwapModal();
  };

  const openSwapModal = (meal: PlannedMeal) => {
    setSwapMeal(meal);
    setSwapSearch("");
    setSwapCategory("All Ulam");
    setSelectedSwapDishId(null);
    setSwapVisible(true);
    swapAnim.setValue(0);
    dragY.setValue(0);
    Animated.timing(swapAnim, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const closeSwapModal = () => {
    Animated.parallel([
      Animated.timing(swapAnim, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(dragY, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setSwapVisible(false);
    });
  };

  const sheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          gestureState.dy > 6 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dy > 0) {
            dragY.setValue(gestureState.dy);
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 120 || gestureState.vy > 1.2) {
            Animated.timing(dragY, {
              toValue: 700,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              dragY.setValue(0);
              setSwapVisible(false);
            });
            return;
          }
          Animated.spring(dragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(dragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [dragY],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.content}>
        <View style={styles.topBar}>
          <View style={styles.brand}>
            <Text style={styles.logo}>MAU</Text>
            <Text style={styles.tagline}>Mau, Ano Ulam?</Text>
          </View>

          <View style={styles.topBarRight}>
            <View style={styles.budgetPill}>
              <Text style={styles.budgetLabel}>Budget for today</Text>
              <Text style={styles.budgetValue}>P 10,000</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open menu"
              style={styles.menuButton}
              hitSlop={8}
            >
              <Menu color={Colors.primary} size={28} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>

        <View style={styles.topCard}>
          <View style={styles.topCardHeader}>
            <View style={styles.topCardHeaderLeft}>
              <Text style={styles.weekRange}>Dec 1 - Dec 7 · 12 Planned</Text>
              <Text style={styles.weekCost}>₱2,450</Text>
              <Text style={styles.weekCostLabel}>Total planned cost for whole week</Text>
            </View>
            <Pressable accessibilityRole="button" style={styles.palengkeButton}>
              <ShoppingBasket color={Colors.white} size={18} />
              <Text style={styles.palengkeButtonText}>Palengke List</Text>
            </Pressable>
          </View>
          <Text style={styles.missingText}>5 Ingredients missing across this week&apos;s menu</Text>
        </View>

        <View style={styles.dayRow}>
          {WEEK_PLANS.map((day) => {
            const active = day.key === selectedDayKey;
            return (
              <Pressable
                key={day.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setSelectedDayKey(day.key)}
                style={[styles.dayButton, active && styles.dayButtonActive]}
              >
                <Text style={[styles.dayButtonShort, active && styles.dayButtonTextActive]}>
                  {day.short}
                </Text>
                <Text style={[styles.dayButtonDate, active && styles.dayButtonTextActive]}>
                  {day.date.replace("Dec ", "")}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.dayHeader}>
          <Text style={styles.dayLabel}>
            {selectedDay.label}, {selectedDay.date}
          </Text>
          <Text style={styles.dayBudget}>₱{selectedDay.budget}/today</Text>
        </View>

        <View style={styles.mealSections}>
          {MEAL_ORDER.map((mealType) => {
            const meal =
              meals.find((item) => item.meal === mealType) ??
              ({
                id: `${selectedDay.key}-${mealType.toLowerCase()}`,
                meal: mealType,
                title: "",
                price: 0,
                prepMinutes: 0,
                cookMinutes: 0,
                image: "",
                badges: [] as MealBadge[],
                empty: true,
              } as PlannedMeal);

            return (
              <View key={mealType} style={styles.mealSection}>
                <Text style={styles.sectionLabel}>{mealType}</Text>
                <View style={styles.mealRow}>
                  {meal.empty ? (
                    <View style={styles.emptyThumb}>
                      <Plus color={Colors.textMuted} size={20} />
                    </View>
                  ) : (
                    <Image
                      source={{ uri: meal.image }}
                      style={styles.thumbnail}
                      contentFit="cover"
                    />
                  )}

                  <View style={styles.mealContent}>
                    <Text style={styles.mealTitle} numberOfLines={1}>
                      {meal.empty ? "No dish planned" : meal.title}
                    </Text>
                    <Text style={styles.mealMeta} numberOfLines={1}>
                      {meal.empty ? "Tap to pick a dish" : mealMeta(meal)}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={meal.empty ? `Pick ${meal.meal}` : `Swap ${meal.title}`}
                    style={styles.trailingButton}
                    onPress={() => openSwapModal(meal)}
                  >
                    {meal.empty ? (
                      <Plus color={Colors.primary} size={20} />
                    ) : (
                      <ArrowLeftRight color={Colors.primary} size={20} />
                    )}
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {swapVisible && swapMeal ? (
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeSwapModal} />
          <Animated.View
            style={[
              styles.swapSheet,
              { transform: [{ translateY: swapTranslate }, { translateY: dragY }] },
            ]}
          >
            <View style={styles.dragHandleArea} {...sheetPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.swapHeader} {...sheetPanResponder.panHandlers}>
              <View style={styles.swapHeaderText}>
                <Text style={styles.swapTitle}>Swap {swapMeal.meal}</Text>
                <Text style={styles.swapSubtitle}>
                  {selectedDay.label}, {selectedDay.date}
                </Text>
                <Text style={styles.swapReplacing}>
                  Replacing {swapMeal.empty ? "No dish planned" : swapMeal.title}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close swap modal"
                style={styles.closeButton}
                onPress={closeSwapModal}
              >
                <X color={Colors.text} size={20} />
              </Pressable>
            </View>

            <View style={styles.swapSearchBar}>
              <Search color={Colors.textMuted} size={18} />
              <TextInput
                value={swapSearch}
                onChangeText={setSwapSearch}
                placeholder="Search dishes"
                placeholderTextColor={Colors.textMuted}
                style={styles.swapSearchInput}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.swapCategoryRow}
            >
              {CATEGORIES.map((category) => {
                const active = category === swapCategory;
                return (
                  <Pressable
                    key={category}
                    accessibilityRole="button"
                    onPress={() => setSwapCategory(category)}
                    style={[styles.swapCategoryChip, active && styles.swapCategoryChipActive]}
                  >
                    <Text
                      style={[
                        styles.swapCategoryText,
                        active && styles.swapCategoryTextActive,
                      ]}
                    >
                      {category}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView style={styles.swapList} showsVerticalScrollIndicator={false}>
              {swapOptions.map((dish) => {
                const selected = selectedSwapDishId === dish.id;
                return (
                  <Pressable
                    key={dish.id}
                    accessibilityRole="button"
                    style={[styles.swapOption, selected && styles.swapOptionSelected]}
                    onPress={() => setSelectedSwapDishId(dish.id)}
                  >
                    <Image source={{ uri: dish.image }} style={styles.swapOptionImage} contentFit="cover" />
                    <View style={styles.swapOptionContent}>
                      <Text style={styles.swapOptionTitle} numberOfLines={1}>
                        {dish.title}
                      </Text>
                      <Text style={styles.swapOptionMeta}>
                        ₱{dish.price} · {dish.prepMinutes + dish.minutes} mins
                      </Text>
                      <Text style={styles.swapOptionStock}>
                        {dish.pantryHave}/{dish.pantryTotal} In Stock
                      </Text>
                    </View>
                    <View style={[styles.radio, selected && styles.radioSelected]}>
                      {selected ? <Check color={Colors.white} size={14} strokeWidth={3} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.swapActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.spinSecondaryButton}
                onPress={() => {
                  if (swapOptions.length === 0) return;
                  const random = swapOptions[Math.floor(Math.random() * swapOptions.length)];
                  setSelectedSwapDishId(random.id);
                }}
              >
                <Dices color={Colors.primary} size={18} />
                <Text style={styles.spinSecondaryText}>Spin</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.swapPrimaryButton}
                onPress={applySwap}
              >
                <Text style={styles.swapPrimaryText}>Swap {swapMeal.meal}</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 4,
    paddingTop: 12,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    gap: 12,
  },
  brand: {
    flexShrink: 1,
  },
  logo: {
    fontSize: 32,
    fontWeight: "800",
    color: Colors.primary,
    letterSpacing: 1,
  },
  tagline: {
    fontSize: 13,
    color: Colors.secondary,
    marginTop: 2,
    fontWeight: "500",
  },
  topBarRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  budgetPill: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "flex-end",
  },
  budgetLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: "500",
  },
  budgetValue: {
    fontSize: 16,
    fontWeight: "700",
    color: Colors.tertiary,
    marginTop: 1,
  },
  menuButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  topCard: {
    backgroundColor: Colors.primary,
    borderRadius: 16,
    padding: 14,
  },
  topCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  topCardHeaderLeft: {
    flex: 1,
  },
  weekRange: {
    color: "#D3E7E8",
    fontSize: 12,
    fontWeight: "600",
  },
  weekCost: {
    color: Colors.white,
    fontSize: 24,
    fontWeight: "800",
    marginTop: 2,
  },
  weekCostLabel: {
    color: "#E4F0F0",
    fontSize: 12,
    marginTop: 1,
  },
  palengkeButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.secondary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  palengkeButtonText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: "700",
  },
  missingText: {
    marginTop: 8,
    color: "#EAF4F4",
    fontSize: 12,
  },
  dayRow: {
    flexDirection: "row",
    gap: 6,
    paddingVertical: 10,
  },
  dayButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
  },
  dayButtonActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  dayButtonShort: {
    fontSize: 13,
    fontWeight: "700",
    color: Colors.text,
  },
  dayButtonDate: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  dayButtonTextActive: {
    color: Colors.white,
  },
  dayHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  dayLabel: {
    fontSize: 22,
    fontWeight: "800",
    color: Colors.text,
    flex: 1,
  },
  dayBudget: {
    fontSize: 14,
    fontWeight: "700",
    color: Colors.tertiary,
  },
  mealSections: {
    flex: 1,
    gap: 8,
  },
  mealSection: {
    flex: 1,
    gap: 4,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: Colors.secondary,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  mealRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  thumbnail: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: "#E8EFEF",
  },
  emptyThumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  mealContent: {
    flex: 1,
    minWidth: 0,
  },
  mealTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: Colors.text,
  },
  mealMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  trailingButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "flex-end",
    zIndex: 1000,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  swapSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
    maxHeight: "88%",
  },
  dragHandleArea: {
    alignItems: "center",
    paddingVertical: 8,
    marginBottom: 4,
  },
  dragHandle: {
    width: 44,
    height: 5,
    borderRadius: 999,
    backgroundColor: Colors.border,
  },
  swapHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 14,
  },
  swapHeaderText: {
    flex: 1,
  },
  swapTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: Colors.text,
  },
  swapSubtitle: {
    fontSize: 14,
    color: Colors.textMuted,
    marginTop: 4,
  },
  swapReplacing: {
    fontSize: 13,
    color: Colors.secondary,
    fontWeight: "600",
    marginTop: 4,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  swapSearchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
  },
  swapSearchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.text,
    paddingVertical: 0,
  },
  swapCategoryRow: {
    gap: 8,
    paddingVertical: 12,
  },
  swapCategoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  swapCategoryChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  swapCategoryText: {
    fontSize: 12,
    fontWeight: "600",
    color: Colors.text,
  },
  swapCategoryTextActive: {
    color: Colors.white,
  },
  swapList: {
    maxHeight: 320,
  },
  swapOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  swapOptionSelected: {
    backgroundColor: "#F3F9F9",
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  swapOptionImage: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: "#E8EFEF",
  },
  swapOptionContent: {
    flex: 1,
  },
  swapOptionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: Colors.text,
  },
  swapOptionMeta: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  swapOptionStock: {
    fontSize: 12,
    fontWeight: "600",
    color: Colors.primary,
    marginTop: 2,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  swapActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  spinSecondaryButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  spinSecondaryText: {
    fontSize: 15,
    fontWeight: "700",
    color: Colors.primary,
  },
  swapPrimaryButton: {
    flex: 1.4,
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  swapPrimaryText: {
    fontSize: 15,
    fontWeight: "700",
    color: Colors.white,
  },
});
