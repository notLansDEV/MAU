import { Image } from "expo-image";
import { Clock, Dices, Menu, Package, Search, Users } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Colors } from "@/constants/colors";

type Category = "All Ulam" | "Swak P150" | "Pantry Match";

type Dish = {
  id: string;
  title: string;
  price: number;
  description: string;
  minutes: number;
  servings: number;
  category: "Ulam" | "Swak P150" | "Pantry Match";
  image: string;
  pantryHave: number;
  pantryTotal: number;
};

const CATEGORIES: Category[] = ["All Ulam", "Swak P150", "Pantry Match"];

const DISHES: Dish[] = [
  {
    id: "1",
    title: "Chicken Adobo",
    price: 180,
    description: "Classic soy-vinegar braised chicken with garlic and peppercorns.",
    minutes: 35,
    servings: 4,
    category: "Ulam",
    image:
      "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=900&q=80",
    pantryHave: 6,
    pantryTotal: 6,
  },
  {
    id: "2",
    title: "Ginisang Monggo",
    price: 120,
    description: "Hearty mung bean stew with leafy greens and savory aromatics.",
    minutes: 40,
    servings: 4,
    category: "Swak P150",
    image:
      "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80",
    pantryHave: 5,
    pantryTotal: 7,
  },
  {
    id: "3",
    title: "Tokwat Baboy",
    price: 145,
    description: "Crispy tofu and pork bites tossed in a tangy soy-vinegar sauce.",
    minutes: 25,
    servings: 3,
    category: "Pantry Match",
    image:
      "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
    pantryHave: 6,
    pantryTotal: 6,
  },
  {
    id: "4",
    title: "Pinakbet",
    price: 130,
    description: "Mixed local vegetables simmered in savory shrimp paste.",
    minutes: 30,
    servings: 4,
    category: "Swak P150",
    image:
      "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80",
    pantryHave: 4,
    pantryTotal: 8,
  },
];

export default function DiscoverScreen() {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<Category>("All Ulam");
  const [featuredDish, setFeaturedDish] = useState<Dish>(DISHES[0]);

  const filteredDishes = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return DISHES.filter((dish) => {
      const matchesCategory =
        activeCategory === "All Ulam" || dish.category === activeCategory;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        dish.title.toLowerCase().includes(normalizedQuery) ||
        dish.description.toLowerCase().includes(normalizedQuery);

      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, query]);

  const randomizeDish = () => {
    const pool = filteredDishes.length > 0 ? filteredDishes : DISHES;
    const nextDish = pool[Math.floor(Math.random() * pool.length)];
    setFeaturedDish(nextDish);
  };

  return (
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
            onPress={randomizeDish}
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
            <View key={dish.id} style={styles.card}>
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
                    {dish.pantryHave}/{dish.pantryTotal}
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
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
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
});
