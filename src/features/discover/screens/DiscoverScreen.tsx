import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Clock, Dices, Menu, Package, Search, Users, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Easing,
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
import { listDishes } from "@/db/repo";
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
    id: row.id,
    title: row.name,
    price: Number(row.budget || 0) || 0,
    description: categories.filter(Boolean).join(" • ") || "Saved family recipe",
    minutes: Number(row.cookTime || 0) || 0,
    prepMinutes: Number(row.prepTime || 0) || 0,
    servings: 1,
    category,
    mealTypes: ["Lunch", "Dinner"],
    image: row.coverUri || "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=80",
    pantryHave: 0,
    pantryTotal: ingredients.length,
    ingredients: ingredients.map((ing: any, idx: number) => ({
      id: `${row.id}-${idx}`,
      name: ing.name || "Ingredient",
      amount: ing.portion || "",
      price: 0,
      inStock: false,
    })),
    steps,
  };
}

// Dish data is shared from @/data/dishes

export default function DiscoverScreen() {
  const [dbDishes, setDbDishes] = useState<Dish[]>([]);
  const allDishes = useMemo(() => [...dbDishes, ...DISHES], [dbDishes]);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<Category>("All Ulam");
  const [featuredDish, setFeaturedDish] = useState<Dish>(DISHES[0]);
  const [randomModalVisible, setRandomModalVisible] = useState(false);
  const [randomPick, setRandomPick] = useState<Dish>(DISHES[0]);

  const loadDishes = useCallback(async () => {
    try {
      const rows = await listDishes();
      const mapped = rows.map(mapDishRow);
      setDbDishes(mapped);
      if (mapped[0]) {
        setFeaturedDish((prev) => (prev?.id === DISHES[0].id ? mapped[0] : prev));
        setRandomPick((prev) => (prev?.id === DISHES[0].id ? mapped[0] : prev));
      }
    } catch (e) {
      console.warn("Failed to load dishes", e);
    }
  }, []);

  useFocusEffect(useCallback(() => { loadDishes(); }, [loadDishes]));
  const [isSpinning, setIsSpinning] = useState(false);
  const spinValue = useMemo(() => new Animated.Value(0), []);
  const spinRotate = useMemo(
    () =>
      spinValue.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", "720deg"],
      }),
    [spinValue],
  );

  const filteredDishes = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return allDishes.filter((dish) => {
      const matchesCategory =
        activeCategory === "All Ulam" || dish.category === activeCategory;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        dish.title.toLowerCase().includes(normalizedQuery) ||
        dish.description.toLowerCase().includes(normalizedQuery);

      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, query, allDishes]);

  const pickRandomDish = () => {
    const pool = filteredDishes.length > 0 ? filteredDishes : allDishes;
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
      const pool = filteredDishes.length > 0 ? filteredDishes : allDishes;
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

        <View style={styles.searchBar}>
          <Search color={Colors.textMuted} size={20} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search dishes, ingredients, or cravings"
            placeholderTextColor={Colors.textMuted}
            style={styles.searchInput}
            returnKeyType="search"
          />
        </View>

        <View style={styles.randomCard}>
          <View style={styles.randomContent}>
            <Text style={styles.randomEyebrow}>Randomizer</Text>
            <Text style={styles.randomTitle}>Ano ulam mamaya?</Text>
            <Text style={styles.randomDescription}>
              Pick a dish that fits your pantry stock &amp; ₱200 meal budget.
            </Text>
            <Text style={styles.randomPick}>Try: {featuredDish.title}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Randomize dish"
            style={styles.diceButton}
            onPress={openRandomizer}
          >
            <Dices color={Colors.white} size={28} strokeWidth={2.2} />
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
          {filteredDishes.map((dish) => (
            <Pressable
              key={dish.id}
              style={styles.card}
              accessibilityRole="button"
              accessibilityLabel={`Open ${dish.title}`}
              onPress={() => router.push(`/dish/${dish.id}`)}
            >
              <View style={styles.imageWrap}>
                <Image
                  source={{ uri: dish.image }}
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
                        ? Colors.primary
                        : Colors.secondary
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
                    {dish.pantryHave}/{dish.pantryTotal} in stock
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
                    <Clock color={Colors.secondary} size={15} />
                    <Text style={styles.metaText}>{dish.minutes} min</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Users color={Colors.secondary} size={15} />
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
                    <Dices color={Colors.primary} size={20} />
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
                  <X color={Colors.text} size={22} />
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
                      <Dices color={Colors.white} size={56} strokeWidth={2.2} />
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
                    <Clock color={Colors.secondary} size={15} />
                    <Text style={styles.metaText}>
                      {randomPick.minutes} min to cook
                    </Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Users color={Colors.secondary} size={15} />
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
                    <Dices color={Colors.primary} size={18} />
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
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.surface,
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
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.text,
    paddingVertical: 0,
  },
  randomCard: {
    marginTop: 16,
    backgroundColor: Colors.primary,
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
    color: Colors.white,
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
    color: Colors.white,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 12,
  },
  diceButton: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: Colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryRow: {
    paddingVertical: 16,
    gap: 10,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  categoryChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: Colors.text,
  },
  categoryChipTextActive: {
    color: Colors.white,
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
    color: Colors.text,
  },
  sectionCount: {
    fontSize: 13,
    color: Colors.textMuted,
    fontWeight: "500",
  },
  cards: {
    gap: 14,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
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
    color: Colors.text,
  },
  cardPrice: {
    fontSize: 16,
    fontWeight: "800",
    color: Colors.tertiary,
  },
  cardDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textMuted,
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
    color: Colors.textMuted,
    fontWeight: "500",
  },
  pantryBadge: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#F0DEC8",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pantryBadgeComplete: {
    backgroundColor: "#E6F2F2",
    borderColor: "#BFDCDD",
  },
  pantryBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: Colors.secondary,
  },
  pantryBadgeTextComplete: {
    color: Colors.primary,
  },
  metaBadge: {
    marginLeft: "auto",
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  metaBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: Colors.primary,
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
    backgroundColor: Colors.white,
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
    color: Colors.text,
  },
  modalSubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 4,
  },
  modalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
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
    color: Colors.text,
  },
  modalDishPrice: {
    fontSize: 22,
    fontWeight: "800",
    color: Colors.tertiary,
  },
  modalMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
  },
  modalCategoryBadge: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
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
    borderColor: Colors.primary,
    backgroundColor: Colors.white,
  },
  spinAgainText: {
    fontSize: 15,
    fontWeight: "700",
    color: Colors.primary,
  },
  cookTodayButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.primary,
  },
  cookTodayText: {
    fontSize: 15,
    fontWeight: "700",
    color: Colors.white,
  },
  viewRecipeButton: {
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  viewRecipeText: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.secondary,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
