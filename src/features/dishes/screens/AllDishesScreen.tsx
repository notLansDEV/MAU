import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { ArrowLeft, Clock, Pencil, Plus, Search, Trash2, UtensilsCrossed, X } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { DISH_PLACEHOLDER } from "@/constants/placeholders";
import { type AppColors } from "@/constants/colors";
import { CATEGORIES, DISHES, type Dish } from "@/data/dishes";
import { mapDishRowToDish } from "@/data/dishMapper";
import { deleteDish, listDishes } from "@/db/repo";
import { useTheme } from "@/theme/ThemeProvider";
import { toast } from "sonner-native";

type DishListItem = Dish & { source: "built-in" | "custom" };

const FILTERS = ["All", ...CATEGORIES.filter((c) => c !== "All Ulam"), "Custom"] as const;

export default function AllDishesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<(typeof FILTERS)[number]>("All");
  const [customDishes, setCustomDishes] = useState<DishListItem[]>([]);
  const [pendingDelete, setPendingDelete] = useState<DishListItem | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = await listDishes();
      setCustomDishes(rows.map((row) => ({ ...mapDishRowToDish(row), source: "custom" as const })));
    } catch (e) {
      console.warn("Failed to load dishes", e);
      setCustomDishes([]);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const allItems = useMemo<DishListItem[]>(
    () => [
      ...customDishes,
      ...DISHES.map((dish) => ({ ...dish, source: "built-in" as const })),
    ],
    [customDishes],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((dish) => {
      const matchesSearch =
        !q ||
        dish.title.toLowerCase().includes(q) ||
        dish.description.toLowerCase().includes(q) ||
        dish.ingredients.some((ing) => ing.name.toLowerCase().includes(q));
      const matchesCategory =
        category === "All"
          ? true
          : category === "Custom"
            ? dish.source === "custom"
            : dish.category === category || (category === "Swak P150" && dish.category === "Swak P150") || (category === "Pantry Match" && dish.category === "Pantry Match");
      return matchesSearch && matchesCategory;
    });
  }, [allItems, search, category]);

  const handleDelete = (dish: DishListItem) => {
    if (dish.source !== "custom") {
      toast.error("Built-in dishes can’t be deleted");
      return;
    }
    setPendingDelete(dish);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const dish = pendingDelete;
    setPendingDelete(null);
    try {
      await deleteDish(dish.id);
      await load();
      toast.success("Dish deleted");
    } catch (e) {
      console.warn("Failed to delete dish", e);
      toast.error("Could not delete dish");
    }
  };

  const handleEdit = (dish: DishListItem) => {
    if (dish.source !== "custom") {
      toast.error("Built-in dishes can’t be edited");
      return;
    }
    router.push({ pathname: "/(tabs)/create", params: { editDishId: dish.id } } as any);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={8}
        >
          <ArrowLeft color={colors.text} size={22} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>All Dishes</Text>
          <Text style={styles.subtitle}>{filtered.length} dishes</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <View style={styles.searchBar}>
          <Search color={colors.textMuted} size={18} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search dishes or ingredients"
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
          {search ? (
            <Pressable onPress={() => setSearch("")} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
              <X color={colors.textMuted} size={16} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
          {FILTERS.map((item) => {
            const active = item === category;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setCategory(item)}
                style={[styles.categoryChip, active && styles.categoryChipActive]}
              >
                <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) + 96 }]}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length === 0 ? (
          <View style={styles.emptyState}>
            <UtensilsCrossed color={colors.textMuted} size={28} />
            <Text style={styles.emptyTitle}>No dishes found</Text>
            <Text style={styles.emptyText}>Try a different search or category.</Text>
          </View>
        ) : (
          filtered.map((dish) => {
            const totalMins = (dish.prepMinutes || 0) + (dish.minutes || 0);
            return (
              <Pressable
                key={`${dish.source}-${dish.id}`}
                style={styles.card}
                onPress={() => router.push(`/dish/${dish.id}` as any)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${dish.title}`}
              >
                <Image
                  source={dish.image ? { uri: dish.image } : DISH_PLACEHOLDER}
                  style={styles.cover}
                  contentFit="cover"
                />
                <View style={styles.cardBody}>
                  <View style={styles.cardTopRow}>
                    <Text style={styles.dishName} numberOfLines={1}>{dish.title}</Text>
                    <View style={[styles.badge, dish.source === "custom" ? styles.badgeCustom : styles.badgeBuiltIn]}>
                      <Text style={[styles.badgeText, dish.source === "custom" ? styles.badgeTextCustom : styles.badgeTextBuiltIn]}>
                        {dish.source === "custom" ? "Custom" : "Built-in"}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaRow}>
                    <Clock color={colors.textMuted} size={14} />
                    <Text style={styles.metaText}>
                      {totalMins > 0 ? `${totalMins} mins` : "Time not set"}
                      {dish.prepMinutes || dish.minutes
                        ? ` · Prep ${dish.prepMinutes || 0} + Cook ${dish.minutes || 0}`
                        : ""}
                    </Text>
                  </View>

                  <View style={styles.actions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${dish.title}`}
                      style={[styles.actionButton, dish.source !== "custom" && styles.actionButtonDisabled]}
                      onPress={(e) => {
                        e.stopPropagation();
                        handleEdit(dish);
                      }}
                      hitSlop={6}
                    >
                      <Pencil color={dish.source === "custom" ? colors.primary : colors.textMuted} size={16} />
                      <Text style={[styles.actionText, dish.source !== "custom" && styles.actionTextDisabled]}>Edit</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${dish.title}`}
                      style={[styles.actionButton, styles.deleteButton, dish.source !== "custom" && styles.actionButtonDisabled]}
                      onPress={(e) => {
                        e.stopPropagation();
                        handleDelete(dish);
                      }}
                      hitSlop={6}
                    >
                      <Trash2 color={dish.source === "custom" ? "#DC4A4A" : colors.textMuted} size={16} />
                      <Text style={[styles.actionText, styles.deleteText, dish.source !== "custom" && styles.actionTextDisabled]}>Delete</Text>
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add new dish"
        style={[styles.fab, { bottom: Math.max(insets.bottom, 16) + 16 }]}
        onPress={() => router.push("/(tabs)/create" as any)}
      >
        <Plus color={colors.white} size={28} />
      </Pressable>

      <Modal visible={!!pendingDelete} transparent animationType="fade" onRequestClose={() => setPendingDelete(null)}>
        <View style={styles.confirmOverlay}>
          <Pressable style={styles.confirmBackdrop} onPress={() => setPendingDelete(null)} />
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Delete dish</Text>
            <Text style={styles.confirmText}>
              {pendingDelete ? `Delete "${pendingDelete.title}"? This cannot be undone.` : ""}
            </Text>
            <View style={styles.confirmActions}>
              <Pressable style={styles.confirmCancel} onPress={() => setPendingDelete(null)}>
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.confirmDelete} onPress={() => void confirmDelete()}>
                <Text style={styles.confirmDeleteText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.surface },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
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
    headerText: { flex: 1 },
    title: { fontSize: 24, fontWeight: "800", color: colors.text },
    subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 2, fontWeight: "500" },
    controls: { paddingHorizontal: 20, gap: 12, paddingBottom: 8 },
    searchBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      paddingHorizontal: 12,
      height: 48,
    },
    searchInput: { flex: 1, fontSize: 14, color: colors.text, paddingVertical: 0 },
    categoryRow: { gap: 8, paddingVertical: 2 },
    categoryChip: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
    },
    categoryChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    categoryChipText: { fontSize: 13, fontWeight: "600", color: colors.text },
    categoryChipTextActive: { color: colors.white },
    scroll: { flex: 1 },
    content: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
    card: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 18,
      overflow: "hidden",
      flexDirection: "row",
      minHeight: 128,
    },
    cover: { width: 118, height: "100%", minHeight: 128, backgroundColor: colors.border },
    cardBody: { flex: 1, padding: 12, justifyContent: "space-between" },
    cardTopRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
    dishName: { flex: 1, fontSize: 16, fontWeight: "800", color: colors.text },
    badge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
    },
    badgeBuiltIn: { backgroundColor: colors.surface, borderColor: colors.border },
    badgeCustom: { backgroundColor: colors.surface, borderColor: colors.primary },
    badgeText: { fontSize: 10, fontWeight: "800" },
    badgeTextBuiltIn: { color: colors.textMuted },
    badgeTextCustom: { color: colors.primary },
    metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
    metaText: { flex: 1, fontSize: 12, color: colors.textMuted, fontWeight: "500" },
    actions: { flexDirection: "row", gap: 8, marginTop: 12 },
    actionButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    deleteButton: {},
    actionButtonDisabled: { opacity: 0.55 },
    actionText: { fontSize: 12, fontWeight: "700", color: colors.primary },
    deleteText: { color: "#DC4A4A" },
    actionTextDisabled: { color: colors.textMuted },
    emptyState: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 48,
      gap: 8,
    },
    emptyTitle: { fontSize: 17, fontWeight: "800", color: colors.text },
    emptyText: { fontSize: 13, color: colors.textMuted, textAlign: "center" },
    fab: {
      position: "absolute",
      right: 20,
      width: 58,
      height: 58,
      borderRadius: 29,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: "#000",
      shadowOpacity: 0.18,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 5,
    },
    confirmOverlay: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20 },
    confirmBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.45)" },
    confirmCard: { width: "100%", maxWidth: 420, backgroundColor: colors.white, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border },
    confirmTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
    confirmText: { fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 8 },
    confirmActions: { flexDirection: "row", gap: 10, marginTop: 18 },
    confirmCancel: { flex: 1, height: 46, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
    confirmCancelText: { fontSize: 14, fontWeight: "700", color: colors.text },
    confirmDelete: { flex: 1, height: 46, borderRadius: 12, backgroundColor: "#DC4A4A", alignItems: "center", justifyContent: "center" },
    confirmDeleteText: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
  });
}
