import { Apple, Banknote, Bus, Car, ChevronDown, CirclePlus, Clock, Coffee, Coins, CreditCard, Droplet, Flame, Fish, Gift, GraduationCap, Heart, Home, Leaf, Lightbulb, Settings, Minus, Pencil, Phone, PiggyBank, Pill, Pizza, Plus, Receipt, ShoppingBag, ShoppingBasket, Smartphone, Target, Trash2, Utensils, Wallet, Wifi, Wrench, X } from "lucide-react-native";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G, Line } from "react-native-svg";

import { type AppColors } from "@/constants/colors";
import { useTheme } from "@/theme/ThemeProvider";
import { toast } from "sonner-native";
import { sendReminderNotification } from "@/features/notifications/alerts";

import type { Entry, EntryChange, MarketSection } from "@/features/budget/types";
import { entriesStore } from "@/features/budget/entriesStore";
import { DISH_PLACEHOLDER } from "@/constants/placeholders";
import { createCustomCategory, listCustomCategories, listPlannedMeals } from "@/db/repo";
import {
  ADD_CATEGORIES,
  BUDGET_ICONS,
  COLOR_OPTIONS,
  MINUS_CATEGORIES,
  PRESET_LIMITS,
  SECTION_META,
} from "@/features/budget/constants";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, setSetting } from "@/features/settings/settingsStore";
import { Skeleton } from "@/components/Skeleton";

export default function BudgetScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const [weeklyBudget, setWeeklyBudget] = useState(DEFAULT_SETTINGS.weeklyBudget);
  const [initialLoading, setInitialLoading] = useState(true);
  const initialLoadDone = useRef(false);
  const [entries, setEntriesLocal] = useState<Entry[]>(entriesStore.get());
  useEffect(() => { const unsub = entriesStore.subscribe(() => { setEntriesLocal(entriesStore.get()); }); return () => { unsub(); }; }, []);
  const setEntries = (next: Entry[] | ((prev: Entry[]) => Entry[])) => entriesStore.set(next);
  const [entriesVisible, setEntriesVisible] = useState(false);
  const entriesAnim = useMemo(() => new Animated.Value(0), []);
  const entriesDragY = useMemo(() => new Animated.Value(0), []);
  const entriesTranslate = useMemo(() => entriesAnim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }), [entriesAnim]);
  const [entryChanges] = useState<EntryChange[]>([]);
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);
  const [showFullHistory, setShowFullHistory] = useState(false);
  const [targetVisible, setTargetVisible] = useState(false);
  const [targetDraft, setTargetDraft] = useState(String(DEFAULT_SETTINGS.weeklyBudget));
  const [editingTarget, setEditingTarget] = useState(false);

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [addCategory, setAddCategory] = useState("income");
  const [addAmount, setAddAmount] = useState("");
  const [addDesc, setAddDesc] = useState("");
  const [addColor, setAddColor] = useState(COLOR_OPTIONS[0]);
  const [addCustomColors, setAddCustomColors] = useState<string[]>([]);
  const [addHex, setAddHex] = useState("#");
  const [addIconId, setAddIconId] = useState("wallet");
  const [addEmoji, setAddEmoji] = useState("");
  const addAnim = useMemo(() => new Animated.Value(0), []);
  const addDragY = useMemo(() => new Animated.Value(0), []);
  const addTranslate = useMemo(() => addAnim.interpolate({ inputRange: [0, 1], outputRange: [600, 0] }), [addAnim]);

  const [minusModalVisible, setMinusModalVisible] = useState(false);
  const [minusCategory, setMinusCategory] = useState("gulay");
  const [minusAmount, setMinusAmount] = useState("");
  const [minusDesc, setMinusDesc] = useState("");
  const [minusColor, setMinusColor] = useState(COLOR_OPTIONS[2]);
  const [minusCustomColors, setMinusCustomColors] = useState<string[]>([]);
  const [minusHex, setMinusHex] = useState("#");
  const [minusIconId, setMinusIconId] = useState("cart");
  const [minusEmoji, setMinusEmoji] = useState("");
  const minusAnim = useMemo(() => new Animated.Value(0), []);
  const minusDragY = useMemo(() => new Animated.Value(0), []);
  const minusTranslate = useMemo(() => minusAnim.interpolate({ inputRange: [0, 1], outputRange: [600, 0] }), [minusAnim]);

  const [customizeVisible, setCustomizeVisible] = useState(false);
  const [customizeTarget, setCustomizeTarget] = useState<"add" | "minus">("add");
  const [iconPickerVisible, setIconPickerVisible] = useState(false);
  const [iconSearch, setIconSearch] = useState("");
  const [emojiModalVisible, setEmojiModalVisible] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState("");
  const [customAddCategories, setCustomAddCategories] = useState<{ id: string; label: string; icon: typeof Wallet; color: string; emoji?: string }[]>([]);
  const [customMinusCategories, setCustomMinusCategories] = useState<{ id: string; label: string; icon: typeof Wallet; color: string; emoji?: string }[]>([]);
  const [plannedWeekDishes, setPlannedWeekDishes] = useState<{ id: string; name: string; cost: number; image: string; day: string; servings: number }[]>([]);
  const budgetAlertShownRef = useRef(false);

  const loadCustomCategories = useCallback(async () => {
    try {
      const rows = await listCustomCategories();
      const mapRow = (r: any) => ({
        id: r.id,
        label: r.label,
        icon: BUDGET_ICONS.find((i) => i.id === r.iconId)?.icon ?? Wallet,
        color: r.color,
        emoji: r.emoji ?? undefined,
      });
      setCustomAddCategories(rows.filter((r: any) => r.scope === "add").map(mapRow));
      setCustomMinusCategories(rows.filter((r: any) => r.scope === "minus").map(mapRow));
    } catch (e) {
      console.warn("Failed to load custom categories", e);
    }
  }, []);

  const loadPlannedWeek = useCallback(async () => {
    try {
      const rows = await listPlannedMeals();
      const dayOrder: Record<string, number> = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
      const dayLabel: Record<string, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
      setPlannedWeekDishes(
        rows
          .map((r: any) => ({
            id: r.id as string,
            name: String(r.dishName ?? ""),
            cost: Number(r.cost) || 0,
            image: String(r.imageUri ?? ""),
            day: dayLabel[r.day] ?? String(r.day ?? ""),
            servings: Number(r.servings) || 1,
            _day: dayOrder[r.day] ?? 99,
          }))
          .sort((a: any, b: any) => a._day - b._day || a.name.localeCompare(b.name))
          .map(({ _day, ...rest }: any) => rest),
      );
    } catch (e) {
      console.warn("Failed to load planned meals", e);
      setPlannedWeekDishes([]);
    }
  }, []);

  const loadWeeklyBudget = useCallback(async () => {
    try {
      const settings = await loadSettings();
      setWeeklyBudget(settings.weeklyBudget);
    } catch (e) {
      console.warn("Failed to load weekly budget", e);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void (async () => {
      try {
        await Promise.all([entriesStore.load(), loadCustomCategories(), loadPlannedWeek(), loadWeeklyBudget()]);
      } finally {
        if (!initialLoadDone.current) {
          initialLoadDone.current = true;
          setInitialLoading(false);
        }
      }
    })();
  }, [loadCustomCategories, loadPlannedWeek, loadWeeklyBudget]));
  const customizeAnim = useMemo(() => new Animated.Value(0), []);
  const customizeDragY = useMemo(() => new Animated.Value(0), []);
  const customizeTranslate = useMemo(() => customizeAnim.interpolate({ inputRange: [0, 1], outputRange: [600, 0] }), [customizeAnim]);

  const iconPickerAnim = useMemo(() => new Animated.Value(0), []);
  const iconPickerDragY = useMemo(() => new Animated.Value(0), []);
  const iconPickerTranslate = useMemo(() => iconPickerAnim.interpolate({ inputRange: [0, 1], outputRange: [600, 0] }), [iconPickerAnim]);
  const emojiModalAnim = useMemo(() => new Animated.Value(0), []);
  const emojiModalDragY = useMemo(() => new Animated.Value(0), []);
  const emojiModalTranslate = useMemo(() => emojiModalAnim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }), [emojiModalAnim]);

  const [colorModalVisible, setColorModalVisible] = useState(false);
  const colorModalAnim = useMemo(() => new Animated.Value(0), []);
  const colorModalDragY = useMemo(() => new Animated.Value(0), []);
  const colorModalTranslate = useMemo(() => colorModalAnim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }), [colorModalAnim]);

  const targetAnim = useMemo(() => new Animated.Value(0), []);
  const targetDragY = useMemo(() => new Animated.Value(0), []);
  const targetTranslate = useMemo(
    () => targetAnim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }),
    [targetAnim],
  );

  useEffect(() => {
    if (!targetVisible) return;
    targetAnim.setValue(0);
    targetDragY.setValue(0);
    Animated.timing(targetAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [targetVisible, targetAnim, targetDragY]);

  useEffect(() => {
    if (!entriesVisible) return;
    entriesAnim.setValue(0);
    entriesDragY.setValue(0);
    Animated.timing(entriesAnim, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [entriesVisible, entriesAnim, entriesDragY]);

  const openTargetModal = () => {
    setTargetDraft(String(weeklyBudget));
    setEditingTarget(false);
    setTargetVisible(true);
  };

  const closeTargetModal = () => {
    Animated.parallel([
      Animated.timing(targetAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(targetDragY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setTargetVisible(false);
    });
  };

  const closeEntriesModal = () => {
    Animated.parallel([
      Animated.timing(entriesAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(entriesDragY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) setEntriesVisible(false); });
  };

  const entriesPanResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => { if (g.dy > 0) entriesDragY.setValue(g.dy); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 1.2) { closeEntriesModal(); return; }
      Animated.spring(entriesDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(entriesDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
  }), [entriesAnim, entriesDragY]);

  const targetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 2,
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) targetDragY.setValue(g.dy);
          else targetDragY.setValue(0);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 120 || g.vy > 1.2) {
            Animated.timing(targetDragY, {
              toValue: 700,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              targetDragY.setValue(0);
              targetAnim.setValue(0);
              setTargetVisible(false);
            });
            return;
          }
          Animated.spring(targetDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(targetDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [targetAnim, targetDragY],
  );

  const parsedTarget = Math.max(0, parseInt(targetDraft.replace(/[^0-9]/g, ""), 10) || 0);
  const adjustTargetDraft = (delta: number) => {
    setTargetDraft(String(Math.max(0, parsedTarget + delta)));
  };
  const saveTarget = async () => {
    const next = parsedTarget;
    setWeeklyBudget(next);
    closeTargetModal();
    try {
      const current = await loadSettings();
      await saveSettings({ ...current, weeklyBudget: next });
      await setSetting("weeklyBudget", String(next));
    } catch (e) {
      console.warn("Failed to save weekly budget", e);
    }
  };

  useEffect(() => {
    if (!addModalVisible) return;
    addAnim.setValue(0); addDragY.setValue(0);
    Animated.timing(addAnim, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [addModalVisible, addAnim, addDragY]);

  useEffect(() => {
    if (!minusModalVisible) return;
    minusAnim.setValue(0); minusDragY.setValue(0);
    Animated.timing(minusAnim, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [minusModalVisible, minusAnim, minusDragY]);

  useEffect(() => {
    if (!customizeVisible) return;
    customizeAnim.setValue(0); customizeDragY.setValue(0);
    Animated.timing(customizeAnim, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [customizeVisible, customizeAnim, customizeDragY]);

  useEffect(() => {
    if (!colorModalVisible) return;
    colorModalAnim.setValue(0); colorModalDragY.setValue(0);
    Animated.timing(colorModalAnim, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [colorModalVisible, colorModalAnim, colorModalDragY]);

  useEffect(() => {
    if (!iconPickerVisible) return;
    iconPickerAnim.setValue(0); iconPickerDragY.setValue(0);
    Animated.timing(iconPickerAnim, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [iconPickerVisible, iconPickerAnim, iconPickerDragY]);

  useEffect(() => {
    if (!emojiModalVisible) return;
    emojiModalAnim.setValue(0); emojiModalDragY.setValue(0);
    Animated.timing(emojiModalAnim, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [emojiModalVisible, emojiModalAnim, emojiModalDragY]);

  const closeAddModal = () => {
    Animated.parallel([
      Animated.timing(addAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(addDragY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) setAddModalVisible(false); });
  };
  const closeMinusModal = () => {
    Animated.parallel([
      Animated.timing(minusAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(minusDragY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) setMinusModalVisible(false); });
  };

  const closeCustomizeModal = () => {
    Animated.parallel([
      Animated.timing(customizeAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(customizeDragY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) { setCustomizeVisible(false); } });
  };

  const closeColorModal = () => {
    Animated.parallel([
      Animated.timing(colorModalAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(colorModalDragY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) setColorModalVisible(false); });
  };

  const closeIconPicker = () => {
    Animated.parallel([
      Animated.timing(iconPickerAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(iconPickerDragY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) { setIconPickerVisible(false); setIconSearch(""); } });
  };

  const closeEmojiModal = () => {
    Animated.parallel([
      Animated.timing(emojiModalAnim, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(emojiModalDragY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) setEmojiModalVisible(false); });
  };

  const addPanResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => { if (g.dy > 0) addDragY.setValue(g.dy); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 1.2) { closeAddModal(); return; }
      Animated.spring(addDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(addDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
  }), [addAnim, addDragY]);

  const minusPanResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => { if (g.dy > 0) minusDragY.setValue(g.dy); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 1.2) { closeMinusModal(); return; }
      Animated.spring(minusDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(minusDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
  }), [minusAnim, minusDragY]);

  const customizePanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 2 || Math.abs(g.dx) > 2,
    onPanResponderMove: (_, g) => { if (g.dy > 0) customizeDragY.setValue(g.dy); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 1.2) { closeCustomizeModal(); return; }
      Animated.spring(customizeDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(customizeDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
    onPanResponderTerminationRequest: () => false,
  }), [customizeAnim, customizeDragY]);

  const colorModalPanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 2 || Math.abs(g.dx) > 2,
    onPanResponderMove: (_, g) => { if (g.dy > 0) colorModalDragY.setValue(g.dy); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 1.2) { closeColorModal(); return; }
      Animated.spring(colorModalDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(colorModalDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
    onPanResponderTerminationRequest: () => false,
  }), [colorModalAnim, colorModalDragY]);

  const iconPickerPanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 2 || Math.abs(g.dx) > 2,
    onPanResponderMove: (_, g) => { if (g.dy > 0) iconPickerDragY.setValue(g.dy); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 1.2) { closeIconPicker(); return; }
      Animated.spring(iconPickerDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(iconPickerDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
    onPanResponderTerminationRequest: () => false,
  }), [iconPickerAnim, iconPickerDragY]);

  const emojiModalPanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 2 || Math.abs(g.dx) > 2,
    onPanResponderMove: (_, g) => { if (g.dy > 0) emojiModalDragY.setValue(g.dy); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 1.2) { closeEmojiModal(); return; }
      Animated.spring(emojiModalDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(emojiModalDragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
    onPanResponderTerminationRequest: () => false,
  }), [emojiModalAnim, emojiModalDragY]);

  const openCustomizeModal = (target: "add" | "minus") => {
    setCustomizeTarget(target);
    setCustomCategoryName("");
    setCustomizeVisible(true);
  };

  const saveCustomCategory = () => {
    const name = customCategoryName.trim();
    if (!name) { closeCustomizeModal(); return; }
    const isAdd = customizeTarget === "add";
    const color = isAdd ? addColor : minusColor;
    const iconId = isAdd ? addIconId : minusIconId;
    const emoji = isAdd ? addEmoji : minusEmoji;
    const icon = BUDGET_ICONS.find((i) => i.id === iconId)?.icon ?? Wallet;
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const item = { id, label: name, icon, color, emoji: emoji || undefined };
    if (isAdd) {
      setCustomAddCategories((prev) => [...prev, item]);
      setAddCategory(id);
    } else {
      setCustomMinusCategories((prev) => [...prev, item]);
      setMinusCategory(id);
    }
    createCustomCategory({
      id,
      scope: isAdd ? "add" : "minus",
      label: name,
      color,
      iconId,
      emoji: emoji || null,
      createdAt: new Date(),
    }).catch((e) => console.warn("Failed to save custom category", e));
    setCustomCategoryName("");
    closeCustomizeModal();
  };

  const formatDateLabel = (d: Date) => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${days[d.getDay()]} ${d.getDate()}, ${months[d.getMonth()]}`;
  };
  const formatMonthLabel = (d: Date) => {
    const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    return `${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const saveAdd = () => {
    const amount = Math.max(0, parseInt(addAmount.replace(/[^0-9]/g, ""), 10) || 0);
    if (!amount) return;
    const cat = ADD_CATEGORIES.find((c) => c.id === addCategory);
    const customCat = customAddCategories.find((c) => c.id === addCategory);
    const section = (customCat?.label ?? cat?.label ?? "Other") as string;
    const now = new Date();
    setEntries((prev) => [
      ...prev,
      { id: `be-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: addDesc.trim() || section, amount, section, kind: "add", date: formatDateLabel(now), month: formatMonthLabel(now), createdAt: now },
    ]);
    setBudget((b) => b + amount);
    setAddAmount(""); setAddDesc(""); setAddCategory("income");
    closeAddModal();
    toast.success("Budget added");
  };

  const saveMinus = () => {
    const amount = Math.max(0, parseInt(minusAmount.replace(/[^0-9]/g, ""), 10) || 0);
    if (!amount) return;
    const builtin = MINUS_CATEGORIES.find((c) => c.id === minusCategory);
    const customCat = customMinusCategories.find((c) => c.id === minusCategory);
    const label = customCat?.label ?? builtin?.label ?? "Other";
    const now = new Date();
    setEntries((prev) => [
      ...prev,
      { id: `be-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: minusDesc.trim() || label, amount, section: label, kind: "expense", date: formatDateLabel(now), month: formatMonthLabel(now), createdAt: now },
    ]);
    setMinusAmount(""); setMinusDesc(""); setMinusCategory("gulay");
    closeMinusModal();
    toast.success("Spending added");
  };

  const expenseEntriesTotal = useMemo(() => entries.filter((e) => e.kind === "expense").reduce((sum, e) => sum + e.amount, 0), [entries]);
  const addedTotal = useMemo(() => entries.filter((e) => e.kind === "add").reduce((sum, e) => sum + e.amount, 0), [entries]);
  const dishesTotal = useMemo(() => plannedWeekDishes.reduce((s, d) => s + d.cost, 0), [plannedWeekDishes]);
  const totalSpent = useMemo(() => expenseEntriesTotal + dishesTotal, [expenseEntriesTotal, dishesTotal]);
  const remaining = Math.max(0, weeklyBudget - totalSpent);
  const progress = weeklyBudget > 0 ? Math.min(totalSpent / weeklyBudget, 1) : 0;

  useEffect(() => {
    const check = async () => {
      try {
        const settings = await loadSettings();
        const enabled = settings.budgetAlert ?? true;
        if (!enabled) return;
        if (weeklyBudget > 0 && totalSpent >= weeklyBudget * 0.8 && !budgetAlertShownRef.current) {
          budgetAlertShownRef.current = true;
          await sendReminderNotification({
            title: "Budget alert",
            body: "You've used 80% of your weekly budget.",
          });
        }
        if (weeklyBudget > 0 && totalSpent < weeklyBudget * 0.8) {
          budgetAlertShownRef.current = false;
        }
      } catch {}
    };
    void check();
  }, [totalSpent, weeklyBudget]);
  const [displayAddedTotal, setDisplayAddedTotal] = useState(0);
  const addedAnimFromRef = useRef(0);
  const addedAnimFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const from = addedAnimFromRef.current;
    const to = addedTotal;
    if (from === to) {
      setDisplayAddedTotal(to);
      return;
    }
    if (addedAnimFrameRef.current != null) cancelAnimationFrame(addedAnimFrameRef.current);
    const duration = 650;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayAddedTotal(Math.round(from + (to - from) * eased));
      if (t < 1) {
        addedAnimFrameRef.current = requestAnimationFrame(tick);
      } else {
        addedAnimFromRef.current = to;
        addedAnimFrameRef.current = null;
      }
    };
    addedAnimFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (addedAnimFrameRef.current != null) cancelAnimationFrame(addedAnimFrameRef.current);
      addedAnimFromRef.current = to;
    };
  }, [addedTotal]);

  const sectionTotals = useMemo(() => {
    const totals: Record<MarketSection, number> = {
      Condiments: 0,
      Gulay: 0,
      Karne: 0,
      Isda: 0,
      Seafood: 0,
    };
    for (const e of entries) {
      if (e.kind === "expense" && e.section in totals) {
        totals[e.section as MarketSection] += e.amount;
      }
    }
    return totals;
  }, [entries]);

  const size = 220;
  const stroke = 16;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  const svgPad = 72;
  const svgSize = size + svgPad * 2;

  // segment ring by section (includes planned dishes total so ring matches spending total)
  const baseSegments = (Object.keys(SECTION_META) as MarketSection[]).map((section) => {
    const value = sectionTotals[section];
    return { section, value, color: SECTION_META[section].color, isPlanned: false as const };
  });
  const segments = [
    ...baseSegments,
    { section: "Planned Dishes" as const, value: dishesTotal, color: "#8B8FA3", isPlanned: true as const },
  ];
  const totalForRing = Math.max(totalSpent, 1);
  let offsetAcc = 0;
  const segmentRender = segments.map((seg) => {
    const visibleSegAngle = totalSpent > 0 ? (seg.value / totalForRing) * 360 * progress : 0;
    const segLen = (visibleSegAngle / 360) * circumference;
    const dashArray = `${segLen} ${circumference - segLen}`;
    const dashOffset = -offsetAcc;
    const item = { ...seg, segLen, dashArray, dashOffset };
    offsetAcc += segLen;
    return item;
  });

  const premadeSlots: { section: MarketSection; angle: number }[] = [
    { section: "Condiments", angle: -140 },
    { section: "Gulay", angle: -40 },
    { section: "Karne", angle: 25 },
    { section: "Isda", angle: 90 },
    { section: "Seafood", angle: 155 },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topBar}>
          <View style={styles.brand}>
            <Text style={styles.logo}>MAU</Text>
            <Text style={styles.tagline}>Mau, Ano Ulam?</Text>
          </View>
          <View style={styles.topBarRight}>
            <View style={styles.budgetPill}>
              <Text style={styles.budgetLabel}>Weekly Budget</Text>
              <Text style={styles.budgetValue}>₱{totalSpent.toLocaleString("en-PH")}/{weeklyBudget.toLocaleString("en-PH")}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Open settings" style={styles.menuButton} onPress={() => router.push("/settings")}>
              <Settings color={colors.primary} size={28} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>

        {initialLoading ? (
          <View style={{ gap: 16, marginTop: 4 }}>
            <View style={styles.progressCard}>
              <Skeleton width={90} height={34} radius={17} style={{ alignSelf: "flex-end" }} />
              <View style={{ alignItems: "center", marginTop: 10 }}>
                <Skeleton width={220} height={220} radius={110} />
              </View>
              <View style={{ flexDirection: "row", justifyContent: "center", gap: 10, marginTop: 18 }}>
                <Skeleton width={90} height={36} radius={18} />
                <Skeleton width={90} height={36} radius={18} />
              </View>
            </View>
            <Skeleton height={96} radius={20} />
            <Skeleton height={140} radius={20} />
          </View>
        ) : (
          <>
        <View style={styles.progressCard}>
          <Pressable style={styles.targetButton} accessibilityRole="button" accessibilityLabel="Set budget target" onPress={openTargetModal}>
            <Target color={colors.primary} size={16} />
            <Text style={styles.targetButtonText}>Target</Text>
          </Pressable>

          <View style={[styles.ringWrap, { width: svgSize, height: svgSize }]}>
            <Svg width={svgSize} height={svgSize}>
              <G x={svgPad} y={svgPad}>
                <Circle
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke="#E7EFEF"
                  strokeWidth={stroke}
                  fill="none"
                />
                {segmentRender.map((seg) => {
                  if (seg.segLen <= 0) return null;
                  return (
                    <Circle
                      key={seg.section}
                      cx={center}
                      cy={center}
                      r={radius}
                      stroke={seg.color}
                      strokeWidth={stroke}
                      fill="none"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      strokeLinecap="butt"
                      rotation="-90"
                      origin={`${center}, ${center}`}
                    />
                  );
                })}
                {premadeSlots.map((slot) => {
                  const value = sectionTotals[slot.section];
                  if (value <= 0) return null;
                  const rad = (slot.angle * Math.PI) / 180;
                  const iconRadius = radius + 52;
                  const x1 = center + (radius + stroke / 2 + 2) * Math.cos(rad);
                  const y1 = center + (radius + stroke / 2 + 2) * Math.sin(rad);
                  const x2 = center + (iconRadius - 16) * Math.cos(rad);
                  const y2 = center + (iconRadius - 16) * Math.sin(rad);
                  return <Line key={`line-${slot.section}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={SECTION_META[slot.section].color} strokeWidth={2} strokeLinecap="round" />;
                })}
              </G>
            </Svg>

            {premadeSlots.map((slot) => {
              const meta = SECTION_META[slot.section];
              const Icon = meta.icon;
              const value = sectionTotals[slot.section];
              const rad = (slot.angle * Math.PI) / 180;
              const iconRadius = radius + 52;
              const cx = svgPad + center + iconRadius * Math.cos(rad);
              const cy = svgPad + center + iconRadius * Math.sin(rad);
              const cos = Math.cos(rad);
              const textAlign = cos > 0.2 ? "left" : cos < -0.2 ? "right" : "center";
              const labelWidth = 72;
              const labelLeft = cos > 0.2 ? cx - 10 : cos < -0.2 ? cx - labelWidth + 10 : cx - labelWidth / 2;
              const hasSpending = value > 0;
              return (
                <View key={slot.section} pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <View style={[styles.cornerIcon, { position: "absolute", left: cx - 14, top: cy - 14, backgroundColor: meta.color, borderColor: meta.color, opacity: hasSpending ? 1 : 0.45 }]}>
                    <Icon color={colors.white} size={14} />
                  </View>
                  <View style={{ position: "absolute", left: labelLeft, top: cy + 16, width: labelWidth }}>
                    <Text style={[styles.cornerLabel, { textAlign, color: hasSpending ? colors.text : colors.textMuted }]} numberOfLines={1}>{slot.section}</Text>
                    <Text style={[styles.cornerValue, { color: meta.color, textAlign, opacity: hasSpending ? 1 : 0.55 }]}>₱{Number(value).toLocaleString("en-PH")}</Text>
                  </View>
                </View>
              );
            })}

            <View style={styles.ringCenter}>
              {addedTotal > 0 ? <Text style={styles.addedCenter}>+₱{displayAddedTotal.toLocaleString("en-PH")}</Text> : null}
              <Text style={styles.ringAmount}>₱{totalSpent.toLocaleString("en-PH")}</Text>
              <Text style={styles.ringLabel}>spent this week</Text>
            </View>
          </View>
        </View>

        <Pressable style={styles.entriesCard} onPress={() => setEntriesVisible(true)}>
          <View style={styles.entriesTop}>
            <Text style={styles.entriesLabel}>Current week budget</Text>
            <Pressable style={styles.entriesDropdown} onPress={() => setEntriesVisible(true)}>
              <Text style={styles.entriesDropdownText}>{entries.length} entries</Text>
              <ChevronDown color={colors.text} size={16} />
            </Pressable>
          </View>

          <View style={styles.totalBadge}>
            <Text style={styles.totalBadgeLabel}>Total Spent</Text>
            <Text style={styles.totalBadgeValue}>₱{totalSpent.toLocaleString("en-PH")}</Text>
          </View>

          <View style={styles.budgetRow}>
            <Pressable
              style={styles.bigAdjustBtn}
              onPress={() => setMinusModalVisible(true)}
              accessibilityLabel="Add expense"
            >
              <Minus color={colors.primary} size={28} />
            </Pressable>
            <Pressable
              style={[styles.bigAdjustBtn, styles.bigAdjustBtnPrimary]}
              onPress={() => setAddModalVisible(true)}
              accessibilityLabel="Add budget"
            >
              <Plus color={colors.white} size={28} />
            </Pressable>
          </View>
        </Pressable>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Dishes Plan This Week</Text>
          <Text style={styles.sectionCount}>{plannedWeekDishes.length} dishes</Text>
        </View>

        <View style={styles.dishList}>
          <View style={styles.dishListHeader}>
            <Text style={styles.dishListHeaderText}>Cost per Dish</Text>
            <Text style={styles.dishListHeaderText}>Price</Text>
          </View>
          {plannedWeekDishes.length === 0 ? (
            <View style={styles.emptyDishState}>
              <Text style={styles.emptyDishText}>No dishes planned for this week yet.</Text>
            </View>
          ) : (
            plannedWeekDishes.map((dish) => (
              <View key={dish.id} style={styles.dishRow}>
                <Image source={dish.image ? { uri: dish.image } : DISH_PLACEHOLDER} style={styles.dishImage} contentFit="cover" />
                <View style={styles.dishInfo}>
                  <Text style={styles.dishName}>{dish.name}</Text>
                  <Text style={styles.dishMeta}>{dish.day} · {dish.servings} serving{dish.servings === 1 ? "" : "s"}</Text>
                </View>
                <Text style={styles.dishCost}>₱{dish.cost.toLocaleString("en-PH")}</Text>
              </View>
            ))
          )}
          <View style={styles.dishTotalRow}>
            <Text style={styles.dishTotalLabel}>Total</Text>
            <Text style={styles.dishTotalValue}>₱{dishesTotal.toLocaleString("en-PH")}</Text>
          </View>
        </View>
          </>
        )}
      </ScrollView>

      <Modal visible={addModalVisible} transparent animationType="none" onRequestClose={closeAddModal}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeAddModal} />
          <Pressable style={styles.modalDismissArea} onPress={closeAddModal} />
          <Animated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: addTranslate }, { translateY: addDragY }] }]}>
            <View style={styles.dragHandleArea} {...addPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>What was it?</Text>
                <Text style={styles.sheetSubtitle}>Add to your budget</Text>
              </View>
              <Pressable style={styles.closeButton} onPress={closeAddModal}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.categoryGrid}>
              {[...ADD_CATEGORIES.filter((c) => c.id !== "add"), ...customAddCategories.map((c) => ({ ...c, isCustom: true as const })), ADD_CATEGORIES.find((c) => c.id === "add")!].map((cat: any) => {
                const Icon = cat.icon;
                const active = addCategory === cat.id;
                const isAdd = cat.id === "add";
                const catColor = cat.color || colors.primary;
                return (
                  <Pressable
                    key={cat.id}
                    style={[
                      styles.categoryChip,
                      !isAdd && { backgroundColor: catColor, borderColor: catColor },
                      active && !isAdd && styles.categoryChipSelected,
                      isAdd && styles.categoryChipDashed,
                    ]}
                    onPress={() => { if (isAdd) { openCustomizeModal("add"); return; } setAddCategory(cat.id); }}
                  >
                    {cat.emoji ? <Text style={{ fontSize: 18 }}>{cat.emoji}</Text> : <Icon color={isAdd ? colors.textMuted : colors.white} size={18} />}
                    <Text style={[styles.categoryChipText, !isAdd && { color: colors.white }, isAdd && { color: colors.textMuted }]} numberOfLines={1}>{cat.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Amount</Text>
            <TextInput value={addAmount} onChangeText={(v) => setAddAmount(v.replace(/[^0-9.]/g, ""))} placeholder="₱0" placeholderTextColor={colors.textMuted} keyboardType="numeric" style={styles.input} />
            <Text style={styles.fieldLabel}>Description (optional)</Text>
            <TextInput value={addDesc} onChangeText={setAddDesc} placeholder="e.g. Extra allowance" placeholderTextColor={colors.textMuted} style={styles.input} />

            <View style={styles.sheetActions}>
              <Pressable style={styles.secondaryBtn} onPress={closeAddModal}><Text style={styles.secondaryBtnText}>Cancel</Text></Pressable>
              <Pressable style={styles.primaryBtn} onPress={saveAdd}><Text style={styles.primaryBtnText}>Save</Text></Pressable>
            </View>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={minusModalVisible} transparent animationType="none" onRequestClose={closeMinusModal}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeMinusModal} />
          <Pressable style={styles.modalDismissArea} onPress={closeMinusModal} />
          <Animated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: minusTranslate }, { translateY: minusDragY }] }]}>
            <View style={styles.dragHandleArea} {...minusPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>What was it?</Text>
                <Text style={styles.sheetSubtitle}>Log your spending</Text>
              </View>
              <Pressable style={styles.closeButton} onPress={closeMinusModal}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.categoryGrid}>
              {[...MINUS_CATEGORIES.filter((c) => c.id !== "add"), ...customMinusCategories.map((c) => ({ ...c, isCustom: true as const })), MINUS_CATEGORIES.find((c) => c.id === "add")!].map((cat: any) => {
                const Icon = cat.icon;
                const active = minusCategory === cat.id;
                const isAdd = cat.id === "add";
                const catColor = cat.color || colors.primary;
                return (
                  <Pressable
                    key={cat.id}
                    style={[
                      styles.categoryChip,
                      !isAdd && { backgroundColor: catColor, borderColor: catColor },
                      active && !isAdd && styles.categoryChipSelected,
                      isAdd && styles.categoryChipDashed,
                    ]}
                    onPress={() => { if (isAdd) { openCustomizeModal("minus"); return; } setMinusCategory(cat.id); }}
                  >
                    {cat.emoji ? <Text style={{ fontSize: 18 }}>{cat.emoji}</Text> : <Icon color={isAdd ? colors.textMuted : colors.white} size={18} />}
                    <Text style={[styles.categoryChipText, !isAdd && { color: colors.white }, isAdd && { color: colors.textMuted }]} numberOfLines={1}>{cat.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Amount</Text>
            <TextInput value={minusAmount} onChangeText={(v) => setMinusAmount(v.replace(/[^0-9.]/g, ""))} placeholder="₱0" placeholderTextColor={colors.textMuted} keyboardType="numeric" style={styles.input} />
            <Text style={styles.fieldLabel}>Description (optional)</Text>
            <TextInput value={minusDesc} onChangeText={setMinusDesc} placeholder="e.g. Bought kangkong" placeholderTextColor={colors.textMuted} style={styles.input} />

            <View style={styles.sheetActions}>
              <Pressable style={styles.secondaryBtn} onPress={closeMinusModal}><Text style={styles.secondaryBtnText}>Cancel</Text></Pressable>
              <Pressable style={styles.primaryBtn} onPress={saveMinus}><Text style={styles.primaryBtnText}>Save</Text></Pressable>
            </View>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={targetVisible} transparent animationType="none" onRequestClose={closeTargetModal}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeTargetModal} />
          <Pressable style={styles.modalDismissArea} onPress={closeTargetModal} />
          <Animated.View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: targetTranslate }, { translateY: targetDragY }] },
            ]}
          >
            <View style={styles.dragHandleArea} {...targetPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Set Weekly Target</Text>
                <Text style={styles.sheetSubtitle}>Adjust your weekly kusina budget limit</Text>
              </View>
              <Pressable style={styles.closeButton} onPress={closeTargetModal}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>

            <View style={styles.limitCard}>
              <Text style={styles.limitLabel}>Weekly Limit</Text>
              <View style={styles.limitRow}>
                <Pressable style={styles.limitAdjustBtn} onPress={() => adjustTargetDraft(-100)}>
                  <Minus color={colors.primary} size={22} />
                </Pressable>
                <Pressable style={styles.limitValueWrap} onPress={() => setEditingTarget(true)}>
                  {editingTarget ? (
                    <TextInput
                      value={targetDraft}
                      onChangeText={(v) => setTargetDraft(v.replace(/[^0-9]/g, ""))}
                      keyboardType="numeric"
                      autoFocus
                      onBlur={() => setEditingTarget(false)}
                      style={styles.limitInput}
                      selectionColor={colors.primary}
                    />
                  ) : (
                    <Text style={styles.limitValue}>P {parsedTarget.toLocaleString()}</Text>
                  )}
                </Pressable>
                <Pressable style={[styles.limitAdjustBtn, styles.limitAdjustBtnPrimary]} onPress={() => adjustTargetDraft(100)}>
                  <Plus color={colors.white} size={22} />
                </Pressable>
              </View>
            </View>

            <Text style={styles.presetsLabel}>Quick Presets</Text>
            <View style={styles.presetsRow}>
              {PRESET_LIMITS.map((amount) => {
                const active = parsedTarget === amount;
                const label = amount === 1500 ? "₱1.5k" : amount === 2000 ? "₱2k" : amount === 2500 ? "₱2.5k" : "₱3.5k";
                return (
                  <Pressable
                    key={amount}
                    style={[styles.presetChip, active && styles.presetChipActive]}
                    onPress={() => {
                      setTargetDraft(String(amount));
                      setEditingTarget(false);
                    }}
                  >
                    <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.sheetActions}>
              <Pressable style={styles.secondaryBtn} onPress={closeTargetModal}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.primaryBtn} onPress={saveTarget}>
                <Text style={styles.primaryBtnText}>Save Target</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={customizeVisible} transparent animationType="none" onRequestClose={closeCustomizeModal}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeCustomizeModal} />
          <Pressable style={styles.modalDismissArea} onPress={closeCustomizeModal} />
          <Animated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: customizeTranslate }, { translateY: customizeDragY }] }]}>
            <View style={styles.dragHandleArea} {...customizePanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Add Category</Text>
                <Text style={styles.sheetSubtitle}>Pick color and icon</Text>
              </View>
              <Pressable style={styles.closeButton} onPress={closeCustomizeModal}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {(() => {
                const isAdd = customizeTarget === "add";
                const color = isAdd ? addColor : minusColor;
                const setColor = isAdd ? setAddColor : setMinusColor;
                const customColors = isAdd ? addCustomColors : minusCustomColors;
                const hex = isAdd ? addHex : minusHex;
                const iconId = isAdd ? addIconId : minusIconId;
                const setIconId = isAdd ? setAddIconId : setMinusIconId;
                const emoji = isAdd ? addEmoji : minusEmoji;
                const setEmoji = isAdd ? setAddEmoji : setMinusEmoji;
                const PreviewIcon = BUDGET_ICONS.find((i) => i.id === iconId)?.icon ?? Wallet;
                return (
                  <>
                    <View style={styles.previewTop}>
                      <Pressable style={[styles.previewBig, { backgroundColor: color }]} onPress={() => setIconPickerVisible(true)}>
                        {emoji ? <Text style={styles.previewBigEmoji}>{emoji}</Text> : <PreviewIcon color={colors.white} size={24} />}
                      </Pressable>
                      <Text style={styles.previewLabel}>Tap icon to change</Text>
                    </View>

                    <Text style={styles.fieldLabel}>Color</Text>
                    <View style={styles.colorRow}>
                      {[...COLOR_OPTIONS, ...customColors].map((c) => (
                        <Pressable key={c} onPress={() => setColor(c)} style={[styles.colorDot, { backgroundColor: c }, color === c && styles.colorDotActive]} />
                      ))}
                      <Pressable style={styles.colorAddDot} onPress={() => setColorModalVisible(true)}>
                        <Plus color={colors.textMuted} size={14} />
                      </Pressable>
                    </View>

                    <Text style={styles.fieldLabel}>Name</Text>
                    <TextInput
                      value={customCategoryName}
                      onChangeText={(v) => setCustomCategoryName(v.slice(0, 16))}
                      placeholder="Category name"
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                      maxLength={16}
                    />

                  </>
                );
              })()}
              <View style={styles.sheetActions}>
                <Pressable style={styles.secondaryBtn} onPress={closeCustomizeModal}><Text style={styles.secondaryBtnText}>Cancel</Text></Pressable>
                <Pressable style={styles.primaryBtn} onPress={saveCustomCategory}><Text style={styles.primaryBtnText}>Done</Text></Pressable>
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={colorModalVisible} transparent animationType="none" onRequestClose={closeColorModal}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeColorModal} />
          <Pressable style={styles.modalDismissArea} onPress={closeColorModal} />
          <Animated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: colorModalTranslate }, { translateY: colorModalDragY }] }]}>
            <View style={styles.dragHandleArea} {...colorModalPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Add Color</Text>
                <Text style={styles.sheetSubtitle}>Enter a hex color code</Text>
              </View>
              <Pressable style={styles.closeButton} onPress={closeColorModal}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            {(() => {
              const isAdd = customizeTarget === "add";
              const hex = isAdd ? addHex : minusHex;
              const setHex = isAdd ? setAddHex : setMinusHex;
              const customColors = isAdd ? addCustomColors : minusCustomColors;
              const setCustomColors = isAdd ? setAddCustomColors : setMinusCustomColors;
              const setColor = isAdd ? setAddColor : setMinusColor;
              const preview = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/.test(hex.trim()) ? hex.trim() : "#D1D5DB";
              return (
                <>
                  <Text style={styles.fieldLabel}>Hex color</Text>
                  <View style={styles.hexRow}>
                    <TextInput value={hex} onChangeText={setHex} placeholder="#ffffff" placeholderTextColor={colors.textMuted} style={styles.hexInput} autoCapitalize="none" />
                    <View style={[styles.colorPreview, { backgroundColor: preview }]} />
                  </View>
                  <View style={styles.sheetActions}>
                    <Pressable style={styles.secondaryBtn} onPress={closeColorModal}><Text style={styles.secondaryBtnText}>Cancel</Text></Pressable>
                    <Pressable
                      style={styles.primaryBtn}
                      onPress={() => {
                        const val = hex.trim();
                        if (!/^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/.test(val)) return;
                        if (![...COLOR_OPTIONS, ...customColors].includes(val)) setCustomColors((prev) => [...prev, val]);
                        setColor(val);
                        setHex("#");
                        closeColorModal();
                      }}
                    >
                      <Text style={styles.primaryBtnText}>Save Color</Text>
                    </Pressable>
                  </View>
                </>
              );
            })()}
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={iconPickerVisible} transparent animationType="none" onRequestClose={closeIconPicker}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeIconPicker} />
          <Pressable style={styles.modalDismissArea} onPress={closeIconPicker} />
          <Animated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: iconPickerTranslate }, { translateY: iconPickerDragY }] }]}>
            <View style={styles.dragHandleArea} {...iconPickerPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Choose Icon</Text>
                <Text style={styles.sheetSubtitle}>Most common budget icons</Text>
              </View>
              <Pressable style={styles.closeButton} onPress={closeIconPicker}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            {(() => {
              const isAdd = customizeTarget === "add";
              const color = isAdd ? addColor : minusColor;
              const iconId = isAdd ? addIconId : minusIconId;
              const setIconId = isAdd ? setAddIconId : setMinusIconId;
              const setEmoji = isAdd ? setAddEmoji : setMinusEmoji;
              const q = iconSearch.trim().toLowerCase();
              const filtered = BUDGET_ICONS.filter((i) => i.id.includes(q));
              return (
                <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                  <TextInput value={iconSearch} onChangeText={setIconSearch} placeholder="Search icon..." placeholderTextColor={colors.textMuted} style={styles.input} />
                  <View style={[styles.iconGrid, { marginTop: 12 }]}>
                    {filtered.map((item) => {
                      const Icon = item.icon;
                      const active = iconId === item.id;
                      return (
                        <Pressable
                          key={item.id}
                          style={[
                            styles.iconPick,
                            { backgroundColor: color, borderColor: active ? colors.text : color },
                            active && styles.iconPickActive,
                          ]}
                          onPress={() => { setIconId(item.id); setEmoji(""); closeIconPicker(); }}
                        >
                          <Icon color={colors.white} size={26} />
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable style={styles.emojiInsteadTextBtn} onPress={() => { closeIconPicker(); setTimeout(() => setEmojiModalVisible(true), 220); }}>
                    <Text style={styles.emojiInsteadTextLink}>Use Emoji Instead</Text>
                  </Pressable>
                </ScrollView>
              );
            })()}
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={emojiModalVisible} transparent animationType="none" onRequestClose={closeEmojiModal}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeEmojiModal} />
          <Pressable style={styles.modalDismissArea} onPress={closeEmojiModal} />
          <Animated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: emojiModalTranslate }, { translateY: emojiModalDragY }] }]}>
            <View style={styles.dragHandleArea} {...emojiModalPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Use Emoji Instead</Text>
                <Text style={styles.sheetSubtitle}>Use emoji as icon (max 3)</Text>
              </View>
              <Pressable style={styles.closeButton} onPress={closeEmojiModal}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            {(() => {
              const isAdd = customizeTarget === "add";
              const emoji = isAdd ? addEmoji : minusEmoji;
              const setEmoji = isAdd ? setAddEmoji : setMinusEmoji;
              return (
                <>
                  <Text style={styles.fieldLabel}>Emoji</Text>
                  <TextInput value={emoji} onChangeText={(v) => setEmoji(Array.from(v).slice(0, 3).join(""))} placeholder="Type emoji..." placeholderTextColor={colors.textMuted} style={styles.input} />
                  <View style={styles.sheetActions}>
                    <Pressable style={styles.secondaryBtn} onPress={closeEmojiModal}><Text style={styles.secondaryBtnText}>Cancel</Text></Pressable>
                    <Pressable style={styles.primaryBtn} onPress={closeEmojiModal}><Text style={styles.primaryBtnText}>Done</Text></Pressable>
                  </View>
                </>
              );
            })()}
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={entriesVisible} transparent animationType="none" onRequestClose={closeEntriesModal}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeEntriesModal} />
          <Pressable style={styles.modalDismissArea} onPress={closeEntriesModal} />
          <Animated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: entriesTranslate }, { translateY: entriesDragY }] }]}>
            <View style={styles.dragHandleArea} {...entriesPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Budget Entries</Text>
                <Text style={styles.sheetSubtitle}>Current week spending</Text>
              </View>
              <Pressable style={styles.closeButton} onPress={closeEntriesModal}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.entriesDateLabel}>Recent entries</Text>
              {entries.length === 0 ? (
                <Text style={styles.entryDetailEmpty}>No budget entries yet.</Text>
              ) : entries.map((entry) => {
                const isAdd = entry.kind === "add";
                const addMeta = ADD_CATEGORIES.find((c) => c.label === entry.section);
                const customAddMeta = customAddCategories.find((c) => c.label === entry.section);
                const customMinusMeta = customMinusCategories.find((c) => c.label === entry.section);
                const meta = !isAdd ? SECTION_META[entry.section as MarketSection] : null;
                const Icon = isAdd ? (customAddMeta?.icon ?? addMeta?.icon ?? Banknote) : (customMinusMeta?.icon ?? meta?.icon ?? Leaf);
                const color = isAdd ? (customAddMeta?.color ?? addMeta?.color ?? "#22A06A") : (customMinusMeta?.color ?? meta?.color ?? colors.textMuted);
                const expanded = expandedEntryId === entry.id;
                const changes = entryChanges.filter((c) => c.entryId === entry.id);
                return (
                  <View key={entry.id}>
                    <Pressable style={styles.entryRow} onPress={() => setExpandedEntryId(expanded ? null : entry.id)}>
                      <View style={[styles.entryIcon, { backgroundColor: color }]}>
                        <Icon color={colors.white} size={18} />
                      </View>
                      <View style={styles.entryInfo}>
                        <Text style={styles.entryName}>{entry.name}</Text>
                        <Text style={styles.entrySection}>{entry.section}</Text>
                      </View>
                      <Text style={[styles.entryAmount, isAdd ? styles.entryAmountAdd : styles.entryAmountMinus]}>{isAdd ? "+" : "-"}₱{Number(entry.amount).toLocaleString("en-PH")}</Text>
                    </Pressable>
                    {expanded ? (
                      <View style={styles.entryDetailCard}>
                        <View style={styles.addedAtRow}>
                          <Clock color={colors.textMuted} size={13} />
                          <Text style={styles.addedAtText}>
                            Added at {entry.createdAt ? new Date(entry.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }) : "--:--"}
                          </Text>
                        </View>
                        {changes.length === 0 ? (
                          <Text style={styles.entryDetailEmpty}>No changes for this day</Text>
                        ) : (
                          changes.map((change) => (
                            <View key={change.id} style={styles.changeRow}>
                              <View style={styles.changeTop}>
                                <View style={styles.changeTimeWrap}>
                                  <Clock color={colors.textMuted} size={13} />
                                  <Text style={styles.changeTime}>{change.time}</Text>
                                </View>
                                <Text style={styles.changeDate}>{change.date}</Text>
                              </View>
                              <View style={styles.changeAmounts}>
                                <View style={styles.changeCard}>
                                  <Text style={styles.changeCardLabel}>Was</Text>
                                  <Text style={styles.changeWas}>₱{Number(change.was).toLocaleString("en-PH")}</Text>
                                </View>
                                <View style={styles.changeCard}>
                                  <Text style={styles.changeCardLabel}>Now</Text>
                                  <Text style={styles.changeNow}>₱{Number(change.now).toLocaleString("en-PH")}</Text>
                                </View>
                              </View>
                            </View>
                          ))
                        )}
                        <View style={styles.entryDetailActions}>
                          <Pressable style={styles.entryActionBtn}>
                            <Pencil color={colors.primary} size={15} />
                            <Text style={styles.entryActionText}>Edit</Text>
                          </Pressable>
                          <Pressable
                            style={[styles.entryActionBtn, styles.entryActionBtnDanger]}
                            onPress={() => {
                              setEntries((prev) => prev.filter((e) => e.id !== entry.id));
                              setExpandedEntryId(null);
                            }}
                          >
                            <Trash2 color="#DC4A4A" size={15} />
                            <Text style={[styles.entryActionText, styles.entryActionTextDanger]}>Delete</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
            <Pressable
              style={styles.historyBtn}
              onPress={() => {
                closeEntriesModal();
                setTimeout(() => router.push("/(tabs)/budget/history" as any), 220);
              }}
            >
              <Text style={styles.historyBtnText}>Open full history</Text>
            </Pressable>
            <View style={styles.entriesTotalRow}>
              <Text style={styles.entriesTotalLabel}>Total</Text>
              <Text style={styles.entriesTotalValue}>₱{totalSpent.toLocaleString("en-PH")}</Text>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surface },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.border, marginHorizontal: -20, paddingHorizontal: 20, marginBottom: 14 },
  brand: { flexShrink: 1 },
  logo: { fontSize: 32, fontWeight: "800", color: colors.primary, letterSpacing: 1 },
  tagline: { fontSize: 13, color: colors.secondary, marginTop: 2, fontWeight: "500" },
  topBarRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  budgetPill: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, alignItems: "flex-end" },
  budgetLabel: { fontSize: 11, color: colors.textMuted, fontWeight: "500" },
  budgetValue: { fontSize: 16, fontWeight: "700", color: colors.tertiary, marginTop: 1 },
  menuButton: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  pageTitle: { fontSize: 28, fontWeight: "800", color: colors.text },
  pageSubtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4, marginBottom: 16 },

  progressCard: {
    paddingVertical: 8,
    marginBottom: 8,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 320,
    position: "relative",
  },
  targetButton: {
    position: "absolute",
    top: 12,
    right: 12,
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
    zIndex: 2,
  },
  targetButtonText: { fontSize: 12, fontWeight: "700", color: colors.primary },
  cornerItem: {
    position: "absolute",
    width: 84,
    gap: 3,
  },
  cornerTopLeft: { top: 48, left: 18, alignItems: "flex-start" },
  cornerTopRight: { top: 56, right: 18, alignItems: "flex-end" },
  cornerBottomLeft: { bottom: 28, left: 18, alignItems: "flex-start" },
  cornerBottomRight: { bottom: 28, right: 18, alignItems: "flex-end" },
  cornerIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cornerLabel: { fontSize: 10, fontWeight: "600", color: colors.text, maxWidth: 84 },
  cornerValue: { fontSize: 12, fontWeight: "800" },
  ringWrap: { width: 308, height: 308, alignItems: "center", justifyContent: "center" },
  ringCenter: { position: "absolute", alignItems: "center", justifyContent: "center" },
  addedCenter: { fontSize: 14, fontWeight: "800", color: "#2EAF6D", marginBottom: 2 },
  ringAmount: { fontSize: 26, fontWeight: "800", color: "#D96C6C" },
  ringLabel: { fontSize: 11, color: colors.textMuted, textAlign: "center", marginTop: 2, fontWeight: "600" },

  entriesCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 16, marginBottom: 16 },
  entriesTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12 },
  entriesLabel: { fontSize: 18, fontWeight: "800", color: colors.text },
  entriesSub: { fontSize: 13, color: colors.textMuted, marginTop: 4, marginBottom: 14 },
  totalBadge: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, alignItems: "center", alignSelf: "flex-start", marginBottom: 14, flexDirection: "row", gap: 8 },
  totalBadgeLabel: { fontSize: 11, color: colors.primary, fontWeight: "700" },
  totalBadgeValue: { fontSize: 20, fontWeight: "800", color: colors.primary, marginTop: 2 },
  entriesDropdown: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  entriesDropdownText: { fontSize: 13, fontWeight: "700", color: colors.text },
  budgetRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 0 },
  bigAdjustBtn: { flex: 1, height: 56, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  bigAdjustBtnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  budgetCenter: { flex: 1, alignItems: "center" },
  budgetCenterLabel: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
  budgetCenterValue: { fontSize: 32, fontWeight: "900", color: colors.text, marginTop: 4 },
  budgetCenterInput: {
    fontSize: 32,
    fontWeight: "900",
    color: colors.text,
    marginTop: 4,
    textAlign: "center",
    minWidth: 120,
    paddingVertical: 0,
  },

  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
  sectionCount: { fontSize: 13, color: colors.textMuted, fontWeight: "600" },
  dishList: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 16, overflow: "hidden" },
  dishListHeader: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  dishListHeaderText: { fontSize: 12, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase" },
  dishRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 },
  dishImage: { width: 46, height: 46, borderRadius: 10, backgroundColor: colors.border },
  dishInfo: { flex: 1, paddingRight: 12 },
  dishName: { fontSize: 15, fontWeight: "600", color: colors.text },
  dishMeta: { fontSize: 12, color: colors.textMuted, marginTop: 3, fontWeight: "500" },
  dishCost: { fontSize: 15, fontWeight: "700", color: colors.text },
  dishTotalRow: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 14, backgroundColor: colors.surface },
  dishTotalLabel: { fontSize: 15, fontWeight: "800", color: colors.text },
  dishTotalValue: { fontSize: 16, fontWeight: "800", color: colors.primary },
  emptyDishState: { paddingHorizontal: 14, paddingVertical: 20, alignItems: "center" },
  emptyDishText: { fontSize: 13, color: colors.textMuted, fontWeight: "500", textAlign: "center" },

  modalOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  modalBackdrop: { ...StyleSheet.absoluteFill },
  modalDismissArea: { flex: 1 },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 8, maxHeight: "85%" },
  dragHandleArea: { alignItems: "center", paddingVertical: 12, paddingHorizontal: 20 },
  dragHandle: { width: 44, height: 5, borderRadius: 999, backgroundColor: colors.border },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 14 },
  sheetTitle: { fontSize: 22, fontWeight: "800", color: colors.text },
  sheetSubtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4 },
  closeButton: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  limitCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
  },
  limitLabel: { fontSize: 13, fontWeight: "700", color: colors.textMuted, textAlign: "center", marginBottom: 14 },
  limitRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  limitAdjustBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  limitAdjustBtnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  limitValueWrap: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 48 },
  limitValue: { fontSize: 34, fontWeight: "800", color: colors.text },
  limitInput: {
    fontSize: 34,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
    minWidth: 120,
    paddingVertical: 0,
  },
  presetsLabel: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 10 },
  presetsRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 8 },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetChipActive: { backgroundColor: "#E6F2F2", borderColor: colors.primary },
  presetChipText: { fontSize: 14, fontWeight: "700", color: colors.textMuted },
  presetChipTextActive: { color: colors.primary },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 8 },
  categoryChip: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 6,
  },
  categoryChipActive: { backgroundColor: colors.surface, borderColor: colors.primary },
  categoryChipDashed: { borderStyle: "dashed", borderWidth: 1.5, borderColor: "#9FB3B3", backgroundColor: colors.white },
  categoryChipSelected: { borderColor: colors.text },
  categoryChipText: { fontSize: 10, fontWeight: "700", color: colors.textMuted, textAlign: "center" },
  categoryChipTextActive: { color: colors.primary },
  colorRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center", paddingVertical: 4, paddingHorizontal: 2 },
  colorDot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: "transparent" },
  colorDotActive: { borderColor: colors.text },
  colorAddDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: "#9FB3B3",
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  hexRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 },
  hexInput: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    fontSize: 14,
    color: colors.text,
  },
  colorPreviewWrap: { alignItems: "center", gap: 4 },
  colorPreview: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  emojiPreview: { fontSize: 18 },
  previewLabel: { fontSize: 10, color: colors.textMuted, fontWeight: "600" },
  previewTop: { alignItems: "center", justifyContent: "center", marginBottom: 8, marginTop: 4, gap: 8 },
  previewBig: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  previewBigEmoji: { fontSize: 28 },
  emojiInsteadBtn: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emojiInsteadText: { fontSize: 13, fontWeight: "700", color: colors.text },
  emojiInsteadTextBtn: { alignSelf: "center", marginTop: 14, paddingVertical: 8 },
  emojiInsteadTextLink: { fontSize: 14, fontWeight: "700", color: colors.primary, textDecorationLine: "underline" },
  selectedPreviewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectedPreviewIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  selectedPreviewName: { fontSize: 14, fontWeight: "700", color: colors.text },
  selectedPreviewColor: { fontSize: 12, color: colors.textMuted, marginTop: 2, fontWeight: "600" },
  iconRow: { gap: 8, paddingVertical: 4 },
  iconGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center", paddingVertical: 4 },
  iconPick: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  iconPickActive: {
    borderColor: colors.text,
  },
  fieldLabel: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 8, marginTop: 10 },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.text,
  },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 18 },
  secondaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { fontSize: 15, fontWeight: "700", color: colors.text },
  primaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontSize: 15, fontWeight: "700", color: colors.white },
  entryRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#EDF2F2" },
  entryIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  entryInfo: { flex: 1 },
  entryName: { fontSize: 15, fontWeight: "700", color: colors.text },
  entrySection: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  entryAmount: { fontSize: 15, fontWeight: "800", color: colors.text },
  entryAmountAdd: { color: "#22A06A" },
  entryAmountMinus: { color: "#D96C6C" },
  entriesTotalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 14, marginTop: 4, borderTopWidth: 1, borderTopColor: colors.border },
  entriesTotalLabel: { fontSize: 16, fontWeight: "800", color: colors.text },
  entriesTotalValue: { fontSize: 18, fontWeight: "800", color: colors.primary },
  addedTop: { fontSize: 14, fontWeight: "800", color: "#22A06A", marginTop: 4 },
  entriesDateLabel: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginBottom: 8, marginTop: 2 },
  entryDetailCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    marginTop: -2,
  },
  entryDetailEmpty: { fontSize: 13, color: colors.textMuted, fontWeight: "500" },
  changeRow: { marginBottom: 8 },
  changeTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  changeTimeWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  changeTime: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
  addedAtRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 },
  addedAtText: { fontSize: 12, color: colors.textMuted, fontWeight: "500" },
  changeDate: { fontSize: 12, color: colors.textMuted, fontWeight: "500" },
  changeAmounts: { flexDirection: "row", gap: 10 },
  changeCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  changeCardLabel: { fontSize: 11, color: colors.textMuted, fontWeight: "600", marginBottom: 2 },
  changeWas: { fontSize: 15, color: colors.textMuted, fontWeight: "700" },
  changeNow: { fontSize: 15, color: colors.text, fontWeight: "800" },
  entryDetailActions: { flexDirection: "row", justifyContent: "space-between", gap: 10, marginTop: 10 },
  entryActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#E6F2F2",
  },
  entryActionBtnDanger: { backgroundColor: "#FDECEC" },
  entryActionText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  entryActionTextDanger: { color: "#DC4A4A" },
  historyBtn: { alignSelf: "flex-start", marginTop: 10, paddingVertical: 6 },
  historyBtnText: { fontSize: 13, fontWeight: "700", color: colors.primary, textDecorationLine: "underline" },
});
}
