import { Image } from "expo-image";
import { ArrowLeftRight, Menu, Plus, ShoppingBasket } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Colors } from "@/constants/colors";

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
  const selectedDay = WEEK_PLANS.find((day) => day.key === selectedDayKey) ?? WEEK_PLANS[0];

  const meals = useMemo(() => {
    if (selectedDay.meals.length > 0) return selectedDay.meals;
    return MEAL_ORDER.map((meal) => ({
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
  }, [selectedDay]);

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
});
