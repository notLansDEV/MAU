import { Image } from "expo-image";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Menu,
  Minus,
  Package,
  Plus,
  Refrigerator,
  Search,
  Settings,
  UtensilsCrossed,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import Svg, { Path } from "react-native-svg";

import { type AppColors } from "@/constants/colors";
import { useTheme } from "@/theme/ThemeProvider";
import { toast } from "sonner-native";
import { sendReminderNotification } from "@/features/notifications/alerts";
import { getSetting, DEFAULT_SETTINGS, loadSettings } from "@/features/settings/settingsStore";
import { getDaysUntilExpiry } from "@/features/pantry/pantryActions";
import { entriesStore } from "@/features/budget/entriesStore";

import { SwipeToDelete } from "@/components/SwipeToDelete";
import {
  DEFAULT_UNITS,
  DETAIL_STORAGE_OPTIONS,
  INITIAL_PALENGKE,
  INITIAL_STOCK,
  MARKET_SECTIONS,
  MONTHS,
  PREMADE_INGREDIENTS,
  STOCK_CATEGORIES,
  STORAGE_OPTIONS,
} from "@/features/pantry/constants";
import type { PalengkeItem, StockCategory, StockItem, StockStatus, StorageLocation } from "@/features/pantry/types";
import { getAmountStep, getPremadeAmountOptions, makeId, mapStorageToCategory, statusStyle } from "@/features/pantry/utils";
import { listPalengkeItems, listStockItems, replacePalengkeItems, replaceStockItems } from "@/db/repo";
import { INGREDIENT_PLACEHOLDER } from "@/constants/placeholders";
import { Skeleton } from "@/components/Skeleton";

export default function PantryScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { view } = useLocalSearchParams<{ view?: string }>();
  const [activeView, setActiveView] = useState<"stock" | "palengke">("stock");

  useEffect(() => {
    if (view === "palengke") setActiveView("palengke");
    if (view === "stock") setActiveView("stock");
  }, [view]);
  const [stockCategory, setStockCategory] = useState<StockCategory>("All");
  const [stockItems, setStockItems] = useState(INITIAL_STOCK);
  const [palengkeItems, setPalengkeItems] = useState(INITIAL_PALENGKE);
  const [stockSearch, setStockSearch] = useState("");
  const hydratedRef = useRef(false);
  const skipNextStockPersist = useRef(true);
  const skipNextPalengkePersist = useRef(true);
  const expiryAlertShownRef = useRef(false);
  const [weeklyBudget, setWeeklyBudget] = useState(DEFAULT_SETTINGS.weeklyBudget);
  const [initialLoading, setInitialLoading] = useState(true);
  const initialLoadDone = useRef(false);

  const loadPantry = useCallback(async () => {
    try {
      const [stockRows, palengkeRows, settings] = await Promise.all([listStockItems(), listPalengkeItems(), loadSettings()]);
      setWeeklyBudget(settings.weeklyBudget);
      const mappedStock = stockRows.map((r) => ({
        id: r.id, name: r.name, status: r.status as any, count: r.count, unit: r.unit,
        category: r.category as any, location: r.location as any, expiry: r.expiry,
        image: r.imageUri, amount: r.amount, amountUnit: r.amountUnit, plannedDish: r.plannedDish,
      }));
      skipNextStockPersist.current = true;
      setStockItems(mappedStock);

      if (settings.expiryAlerts && !expiryAlertShownRef.current) {
        const soon = mappedStock
          .map((s) => ({ name: s.name, days: getDaysUntilExpiry(s.expiry) }))
          .filter((s) => s.days !== null && s.days <= 2 && s.days >= 0);
        if (soon.length > 0) {
          expiryAlertShownRef.current = true;
          const names = soon.slice(0, 2).map((s) => s.name).join(", ");
          const more = soon.length > 2 ? ` +${soon.length - 2} more` : "";
          await sendReminderNotification({
            title: "Expiring soon",
            body: `${names}${more} ${soon.length === 1 ? "is" : "are"} expiring within 2 days.`,
          });
        }
      }

      skipNextPalengkePersist.current = true;
      setPalengkeItems(palengkeRows.map((r) => ({
        id: r.id, name: r.name, price: r.price, unit: r.unit, quantity: r.quantity, marketSection: r.marketSection, forDish: r.forDish, bought: Boolean(r.bought),
      })));
      hydratedRef.current = true;
    } catch (e) {
      console.warn("Failed to load pantry", e);
    } finally {
      if (!initialLoadDone.current) {
        initialLoadDone.current = true;
        setInitialLoading(false);
      }
    }
  }, []);

  useFocusEffect(useCallback(() => { loadPantry(); }, [loadPantry]));

  useEffect(() => {
    if (!hydratedRef.current) return;
    if (skipNextStockPersist.current) { skipNextStockPersist.current = false; return; }
    const now = new Date();
    replaceStockItems(stockItems.map((s) => ({
      id: s.id, name: s.name, status: s.status, count: s.count, unit: s.unit, category: s.category,
      location: s.location, expiry: s.expiry, imageUri: s.image, amount: s.amount, amountUnit: s.amountUnit,
      plannedDish: s.plannedDish, createdAt: now, updatedAt: now,
    }))).catch((e) => console.warn("Failed to persist stock", e));
  }, [stockItems]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    if (skipNextPalengkePersist.current) { skipNextPalengkePersist.current = false; return; }
    const now = new Date();
    replacePalengkeItems(palengkeItems.map((p) => ({
      id: p.id, name: p.name, price: p.price, unit: p.unit ?? "kg", quantity: p.quantity ?? 1, marketSection: p.marketSection ?? "Gulay",
      forDish: p.forDish, bought: p.bought, createdAt: now, updatedAt: now,
    }))).catch((e) => console.warn("Failed to persist palengke", e));
  }, [palengkeItems]);
  const [search, setSearch] = useState("");
  const [receiptWidth, setReceiptWidth] = useState(0);
  const [receiptHeight, setReceiptHeight] = useState(0);

  // Add Stock modal & form state
  const [addStockVisible, setAddStockVisible] = useState(false);
  const [stockName, setStockName] = useState("");
  const [stockUnit, setStockUnit] = useState("pcs");
  const [unitOptions, setUnitOptions] = useState<string[]>(DEFAULT_UNITS);
  const [stockQty, setStockQty] = useState("1");
  const [stockLocation, setStockLocation] = useState<StorageLocation>("Fridge");
  const [unitModalVisible, setUnitModalVisible] = useState(false);
  const [measurementModalVisible, setMeasurementModalVisible] = useState(false);
  const [newMeasurement, setNewMeasurement] = useState("");
  const [reopenUnitModal, setReopenUnitModal] = useState(false);
  const [reopenAddStockOnUnitClose, setReopenAddStockOnUnitClose] = useState(false);
  const [reopenDetailUnitModal, setReopenDetailUnitModal] = useState(false);
  const [reopenPalengkeUnitModal, setReopenPalengkeUnitModal] = useState(false);

  const [selectedStock, setSelectedStock] = useState<StockItem | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailAmount, setDetailAmount] = useState(0);
  const [detailLocation, setDetailLocation] = useState<StorageLocation>("Fridge");
  const [nameModalVisible, setNameModalVisible] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [dishModalVisible, setDishModalVisible] = useState(false);
  const [dishDraft, setDishDraft] = useState("");
  const totalSpent = useMemo(() => entriesStore.get().filter((e) => e.kind === "expense").reduce((sum, e) => sum + e.amount, 0), [entriesStore.get()]);
  const [expiryModalVisible, setExpiryModalVisible] = useState(false);
  const [expiryMonth, setExpiryMonth] = useState(12);
  const [expiryDay, setExpiryDay] = useState(8);
  const [expiryYear, setExpiryYear] = useState(2026);
  const [calendarView, setCalendarView] = useState<"days" | "months" | "years">("days");
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [imageEditVisible, setImageEditVisible] = useState(false);
  const [imageDraft, setImageDraft] = useState("");
  const [detailUnitModalVisible, setDetailUnitModalVisible] = useState(false);

  const [addPalengkeVisible, setAddPalengkeVisible] = useState(false);
  const [editingPalengkeId, setEditingPalengkeId] = useState<string | null>(null);
  const [palengkeName, setPalengkeName] = useState("");
  const [palengkePrice, setPalengkePrice] = useState("");
  const [palengkeUnit, setPalengkeUnit] = useState("pcs");
  const [palengkeQty, setPalengkeQty] = useState("1");
  const [palengkeMarket, setPalengkeMarket] = useState("Gulay & Herbs");
  const [palengkeNote, setPalengkeNote] = useState("");
  const [palengkeUnitModalVisible, setPalengkeUnitModalVisible] = useState(false);

  const addStockAnim = useMemo(() => new Animated.Value(0), []);
  const addStockDragY = useMemo(() => new Animated.Value(0), []);
  const addStockTranslate = useMemo(
    () => addStockAnim.interpolate({ inputRange: [0, 1], outputRange: [700, 0] }),
    [addStockAnim],
  );
  const measurementAnim = useMemo(() => new Animated.Value(0), []);
  const measurementDragY = useMemo(() => new Animated.Value(0), []);
  const measurementTranslate = useMemo(
    () => measurementAnim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }),
    [measurementAnim],
  );
  const detailAnim = useMemo(() => new Animated.Value(0), []);
  const detailDragY = useMemo(() => new Animated.Value(0), []);
  const detailTranslate = useMemo(
    () => detailAnim.interpolate({ inputRange: [0, 1], outputRange: [700, 0] }),
    [detailAnim],
  );
  const addPalengkeAnim = useMemo(() => new Animated.Value(0), []);
  const addPalengkeDragY = useMemo(() => new Animated.Value(0), []);
  const addPalengkeTranslate = useMemo(
    () => addPalengkeAnim.interpolate({ inputRange: [0, 1], outputRange: [700, 0] }),
    [addPalengkeAnim],
  );
  const palengkeUnitAnim = useMemo(() => new Animated.Value(0), []);
  const palengkeUnitDragY = useMemo(() => new Animated.Value(0), []);
  const palengkeUnitTranslate = useMemo(
    () => palengkeUnitAnim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }),
    [palengkeUnitAnim],
  );

  useEffect(() => {
    if (!addStockVisible) return;
    addStockAnim.setValue(0);
    addStockDragY.setValue(0);
    Animated.timing(addStockAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [addStockVisible, addStockAnim, addStockDragY]);

  useEffect(() => {
    if (!measurementModalVisible) return;
    measurementAnim.setValue(0);
    measurementDragY.setValue(0);
    Animated.timing(measurementAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [measurementModalVisible, measurementAnim, measurementDragY]);

  useEffect(() => {
    if (!detailVisible) return;
    detailAnim.setValue(0);
    detailDragY.setValue(0);
    Animated.timing(detailAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [detailVisible, detailAnim, detailDragY]);

  useEffect(() => {
    if (!addPalengkeVisible) return;
    addPalengkeAnim.setValue(0);
    addPalengkeDragY.setValue(0);
    Animated.timing(addPalengkeAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [addPalengkeVisible, addPalengkeAnim, addPalengkeDragY]);

  useEffect(() => {
    if (!palengkeUnitModalVisible) return;
    palengkeUnitAnim.setValue(0);
    palengkeUnitDragY.setValue(0);
    Animated.timing(palengkeUnitAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [palengkeUnitModalVisible, palengkeUnitAnim, palengkeUnitDragY]);

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return stockItems.filter((item) => {
      const matchesCategory = stockCategory === "All" || item.category === stockCategory;
      const matchesSearch = !q || item.name.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [stockCategory, stockItems, stockSearch]);

  const filteredPalengke = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return palengkeItems;
    return palengkeItems.filter((item) => item.name.toLowerCase().includes(q));
  }, [palengkeItems, search]);

  const totalMarket = palengkeItems.reduce((sum, item) => sum + item.price, 0);
  const boughtCount = palengkeItems.filter((item) => item.bought).length;
  const leftAmount = palengkeItems.filter((item) => !item.bought).reduce((sum, item) => sum + item.price, 0);

  const updateCount = (id: string, delta: number) => {
    setStockItems((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        const nextCount = Math.max(0, item.count + delta);
        const nextStatus: StockStatus =
          nextCount === 0 ? "Out of Stock" : nextCount === 1 ? "Low" : "In Stock";
        return { ...item, count: nextCount, status: nextStatus };
      }),
    );
  };

  const toggleBought = (id: string) => {
    setPalengkeItems((current) =>
      current.map((item) => (item.id === id ? { ...item, bought: !item.bought } : item)),
    );
  };

  const moveBoughtToPantry = () => {
    const bought = palengkeItems.filter((item) => item.bought);
    if (bought.length === 0) return;
    const now = new Date();
    setStockItems((current) => [
      ...current,
      ...bought.map((item) => ({
        id: makeId(),
        name: item.name,
        status: "In Stock" as StockStatus,
        count: 1,
        unit: "pcs",
        category: "Pantry" as const,
        location: "Pantry" as StorageLocation,
        expiry: "Dec 10, 2026",
        image: "",
        amount: 1,
        amountUnit: "pcs",
        plannedDish: item.forDish.replace(/^For\s+/i, "") || "Unassigned",
      })),
    ]);
    // Sync bought palengke items into Budget as expenses
    entriesStore.set((prev) => [
      ...bought.map((item) => ({
        id: makeId(),
        name: item.name,
        amount: item.price,
        section: "Gulay" as any,
        kind: "expense" as const,
      })),
      ...prev,
    ]);
    setPalengkeItems((current) => current.filter((item) => !item.bought));
  };

  const resetForm = () => {
    setStockName("");
    setStockUnit("pcs");
    setStockQty("1");
    setStockLocation("Fridge");
    setUnitModalVisible(false);
  };

  const openAddStock = () => {
    setAddStockVisible(true);
  };

  const closeAddStock = () => {
    setUnitModalVisible(false);
    setReopenAddStockOnUnitClose(false);
    Animated.parallel([
      Animated.timing(addStockAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(addStockDragY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setAddStockVisible(false);
    });
  };

  const resetPalengkeForm = () => {
    setEditingPalengkeId(null);
    setPalengkeName("");
    setPalengkePrice("");
    setPalengkeUnit("pcs");
    setPalengkeQty("1");
    setPalengkeMarket("Gulay");
    setPalengkeNote("");
  };

  const openAddPalengke = () => {
    resetPalengkeForm();
    setAddPalengkeVisible(true);
  };

  const openEditPalengke = (item: PalengkeItem) => {
    setEditingPalengkeId(item.id);
    setPalengkeName(item.name);
    setPalengkePrice(String(item.price));
    setPalengkeUnit(item.unit || "pcs");
    setPalengkeQty(String(item.quantity ?? 1));
    setPalengkeMarket(item.marketSection || "Gulay");
    setPalengkeNote(item.forDish);
    setAddPalengkeVisible(true);
  };

  const closeAddPalengke = () => {
    Animated.parallel([
      Animated.timing(addPalengkeAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(addPalengkeDragY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setAddPalengkeVisible(false);
        setEditingPalengkeId(null);
      }
    });
  };

  const savePalengkeItem = () => {
    const trimmed = palengkeName.trim();
    if (!trimmed) return;
    const price = Math.max(0, parseFloat(palengkePrice || "0") || 0);
    const quantity = Math.max(1, parseFloat(palengkeQty || "1") || 1);
    if (editingPalengkeId) {
      setPalengkeItems((current) =>
        current.map((item) =>
          item.id === editingPalengkeId
            ? {
                ...item,
                name: trimmed,
                price,
                unit: palengkeUnit,
                quantity,
                marketSection: palengkeMarket,
                forDish: palengkeNote.trim() || "For general stock",
              }
            : item,
        ),
      );
      toast.success("Palengke item updated");
    } else {
      setPalengkeItems((current) => [
        ...current,
        {
          id: makeId(),
          name: trimmed,
          price,
          unit: palengkeUnit,
          quantity,
          marketSection: palengkeMarket,
          forDish: palengkeNote.trim() || "For general stock",
          bought: false,
        },
      ]);
      toast.success("Item added to Palengke list");
    }
    resetPalengkeForm();
    closeAddPalengke();
  };

  const addPalengkePanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) addPalengkeDragY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 120 || g.vy > 1.2) {
            Animated.timing(addPalengkeDragY, {
              toValue: 800,
              duration: 200,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }).start(() => {
              setAddPalengkeVisible(false);
              addPalengkeDragY.setValue(0);
              addPalengkeAnim.setValue(0);
            });
            return;
          }
          Animated.spring(addPalengkeDragY, {
            toValue: 0,
            useNativeDriver: true,
            tension: 80,
            friction: 12,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(addPalengkeDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [addPalengkeAnim, addPalengkeDragY],
  );

  const closePalengkeUnitModal = () => {
    Animated.parallel([
      Animated.timing(palengkeUnitAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(palengkeUnitDragY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setPalengkeUnitModalVisible(false);
    });
  };

  const palengkeUnitPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) palengkeUnitDragY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 120 || g.vy > 1.2) {
            Animated.timing(palengkeUnitDragY, {
              toValue: 700,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              palengkeUnitDragY.setValue(0);
              palengkeUnitAnim.setValue(0);
              setPalengkeUnitModalVisible(false);
            });
            return;
          }
          Animated.spring(palengkeUnitDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(palengkeUnitDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [palengkeUnitAnim, palengkeUnitDragY],
  );

  const openUnitFromAddStock = () => {
    setReopenAddStockOnUnitClose(true);
    setAddStockVisible(false);
    addStockAnim.setValue(0);
    addStockDragY.setValue(0);
    setUnitModalVisible(true);
  };

  const closeUnitModal = () => {
    setUnitModalVisible(false);
    if (reopenAddStockOnUnitClose) {
      setReopenAddStockOnUnitClose(false);
      setAddStockVisible(true);
    }
  };

  const closeMeasurementModal = () => {
    Animated.parallel([
      Animated.timing(measurementAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(measurementDragY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (!finished) return;
      setNewMeasurement("");
      setMeasurementModalVisible(false);
      if (reopenUnitModal) {
        setReopenUnitModal(false);
        setUnitModalVisible(true);
      }
      if (reopenDetailUnitModal) {
        setReopenDetailUnitModal(false);
        setDetailUnitModalVisible(true);
      }
      if (reopenPalengkeUnitModal) {
        setReopenPalengkeUnitModal(false);
        setPalengkeUnitModalVisible(true);
      }
    });
  };

  const measurementPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) measurementDragY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 120 || g.vy > 1.2) {
            Animated.timing(measurementDragY, {
              toValue: 700,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              measurementDragY.setValue(0);
              measurementAnim.setValue(0);
              setNewMeasurement("");
              setMeasurementModalVisible(false);
              if (reopenUnitModal) {
                setReopenUnitModal(false);
                setUnitModalVisible(true);
              }
              if (reopenDetailUnitModal) {
                setReopenDetailUnitModal(false);
                setDetailUnitModalVisible(true);
              }
              if (reopenPalengkeUnitModal) {
                setReopenPalengkeUnitModal(false);
                setPalengkeUnitModalVisible(true);
              }
            });
            return;
          }
          Animated.spring(measurementDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(measurementDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [measurementAnim, measurementDragY, reopenUnitModal, reopenDetailUnitModal, reopenPalengkeUnitModal],
  );

  const formatExpiry = (month: number, day: number, year: number) =>
    `${MONTHS[month - 1]} ${day}, ${year}`;

  const parseExpiry = (value: string) => {
    const match = value.match(/^([A-Za-z]{3})\s+(\d{1,2}),\s*(\d{4})$/);
    if (!match) return { month: 12, day: 8, year: 2026 };
    const monthIndex = MONTHS.findIndex((m) => m.toLowerCase() === match[1].toLowerCase());
    return {
      month: monthIndex >= 0 ? monthIndex + 1 : 12,
      day: Math.min(31, Math.max(1, parseInt(match[2], 10) || 1)),
      year: parseInt(match[3], 10) || 2026,
    };
  };

  const getDaysLeftLabel = (expiry: string) => {
    const { month, day, year } = parseExpiry(expiry);
    const target = new Date(year, month - 1, day);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.ceil((target.getTime() - today.getTime()) / 86400000);
    if (diff < 0) return "Expired";
    if (diff === 0) return "Expires today";
    return `${diff} day${diff === 1 ? "" : "s"} left`;
  };

  const openDetail = (item: StockItem) => {
    setSelectedStock(item);
    setDetailAmount(item.amount);
    setDetailLocation(item.location);
    setDetailVisible(true);
  };

  const openExpiryPicker = () => {
    if (!selectedStock) return;
    const parsed = parseExpiry(selectedStock.expiry);
    setExpiryMonth(parsed.month);
    setExpiryDay(parsed.day);
    setExpiryYear(parsed.year);
    setCalendarView("days");
    setExpiryModalVisible(true);
  };

  const closeDetail = () => {
    Animated.parallel([
      Animated.timing(detailAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(detailDragY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setDetailVisible(false);
    });
  };

  const detailPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) detailDragY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 120 || g.vy > 1.2) {
            Animated.timing(detailDragY, {
              toValue: 800,
              duration: 200,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }).start(() => {
              setDetailVisible(false);
              detailDragY.setValue(0);
              detailAnim.setValue(0);
            });
            return;
          }
          Animated.spring(detailDragY, {
            toValue: 0,
            useNativeDriver: true,
            tension: 80,
            friction: 12,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(detailDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [detailAnim, detailDragY],
  );

  const saveDetailChanges = () => {
    if (!selectedStock) return;
    setStockItems((current) =>
      current.map((item) => {
        if (item.id !== selectedStock.id) return item;
        const nextStatus: StockStatus =
          detailAmount <= 0 ? "Out of Stock" : detailAmount <= 100 ? "Low" : "In Stock";
        return {
          ...item,
          amount: detailAmount,
          amountUnit: item.amountUnit,
          location: detailLocation,
          category: mapStorageToCategory(detailLocation),
          status: nextStatus,
          count: detailAmount <= 0 ? 0 : item.count || 1,
        };
      }),
    );
    closeDetail();
  };

  const handleSaveStock = () => {
    const trimmedName = stockName.trim();
    if (!trimmedName) return;

    const parsedQty = parseInt(stockQty || "1", 10);
    const qty = Number.isNaN(parsedQty) ? 1 : Math.max(0, parsedQty);
    const nextStatus: StockStatus =
      qty === 0 ? "Out of Stock" : qty === 1 ? "Low" : "In Stock";

    const newItem: StockItem = {
      id: makeId(),
      name: trimmedName,
      status: nextStatus,
      count: qty,
      unit: stockUnit,
      category: mapStorageToCategory(stockLocation),
      location: stockLocation,
      expiry: "Dec 10, 2026",
      image: "",
      amount: qty * 100,
      amountUnit: "g",
      plannedDish: "Unassigned",
    };

    setStockItems((current) => [...current, newItem]);
    toast.success("Stock added");
    resetForm();
    closeAddStock();
  };

  const addStockPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) addStockDragY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 120 || g.vy > 1.2) {
            setUnitModalVisible(false);
            Animated.timing(addStockDragY, {
              toValue: 800,
              duration: 200,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }).start(() => {
              setAddStockVisible(false);
              addStockDragY.setValue(0);
              addStockAnim.setValue(0);
            });
            return;
          }
          Animated.spring(addStockDragY, {
            toValue: 0,
            useNativeDriver: true,
            tension: 80,
            friction: 12,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(addStockDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [addStockAnim, addStockDragY],
  );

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
              <Text style={styles.budgetValue}>P {totalSpent}/{weeklyBudget}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open settings"
              style={styles.menuButton}
              onPress={() => router.push("/settings")}
            >
              <Settings color={colors.primary} size={28} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>

        <View style={styles.switcher}>
          <Pressable
            style={[styles.switchButton, activeView === "stock" && styles.switchButtonActive]}
            onPress={() => setActiveView("stock")}
          >
            <Text style={[styles.switchText, activeView === "stock" && styles.switchTextActive]}>
              Pantry Stock
            </Text>
          </Pressable>
          <Pressable
            style={[styles.switchButton, activeView === "palengke" && styles.switchButtonActive]}
            onPress={() => setActiveView("palengke")}
          >
            <Text style={[styles.switchText, activeView === "palengke" && styles.switchTextActive]}>
              Palengke List
            </Text>
          </Pressable>
        </View>

        {activeView === "stock" ? (
          <View>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Kitchen Inventory</Text>
            </View>

            <View style={styles.stockToolsRow}>
              <View style={styles.searchBar}>
                <Search color={colors.textMuted} size={18} />
                <TextInput
                  value={stockSearch}
                  onChangeText={setStockSearch}
                  placeholder="Search stock"
                  placeholderTextColor={colors.textMuted}
                  style={styles.searchInput}
                />
              </View>
              <Pressable style={styles.addStockButton} onPress={openAddStock}>
                <Plus color={colors.white} size={16} />
                <Text style={styles.addStockText}>Add</Text>
              </Pressable>
            </View>

            <View style={styles.categoryRow}>
              {STOCK_CATEGORIES.map(({ key, icon: Icon }) => {
                const active = key === stockCategory;
                const color = active ? colors.white : colors.text;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setStockCategory(key)}
                    style={[styles.categoryChip, active && styles.categoryChipActive]}
                  >
                    <Icon color={color} size={20} />
                    <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]}>
                      {key}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.stockList}>
              {initialLoading ? (
                [0, 1, 2, 3].map((i) => (
                  <View key={`stock-skel-${i}`} style={styles.stockCard}>
                    <View style={styles.stockTopRow}>
                      <Skeleton width={56} height={56} radius={14} />
                      <View style={{ flex: 1, gap: 8 }}>
                        <Skeleton width="60%" height={16} />
                        <Skeleton width="38%" height={12} />
                      </View>
                      <Skeleton width={72} height={28} radius={14} />
                    </View>
                  </View>
                ))
              ) : filteredStock.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyStateText}>
                    {stockSearch.trim() ? "No matching ingredients" : "No items"}
                  </Text>
                </View>
              ) : (
              filteredStock.map((item) => {
                const badge = statusStyle(item.status);
                return (
                  <SwipeToDelete key={item.id} onDelete={() => { setStockItems((c) => c.filter((s) => s.id !== item.id)); toast.success("Stock deleted"); }}>
                    <Pressable style={styles.stockCard} onPress={() => openDetail(item)}>
                      <View style={styles.stockTopRow}>
                        <Image
                          source={item.image ? { uri: item.image } : INGREDIENT_PLACEHOLDER}
                          style={styles.stockImage}
                          contentFit="cover"
                        />
                        <View style={styles.stockInfo}>
                          <Text style={styles.stockName}>{item.name}</Text>
                          <View
                            style={[
                              styles.statusBadge,
                              { backgroundColor: badge.bg, borderColor: badge.border },
                            ]}
                          >
                            <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                              {item.status}
                            </Text>
                          </View>
                          <Text style={styles.stockMeta}>
                            {item.location} · Exp {item.expiry}
                          </Text>
                        </View>
                        {item.status === "Out of Stock" ? (
                          <Pressable
                            style={styles.toBuyButton}
                            onPress={() => {
                              setPalengkeItems((current) => [
                                ...current,
                                {
                                  id: makeId(),
                                  name: item.name,
                                  price: 0,
                                  unit: item.amountUnit || item.unit || "pcs",
                                  quantity: item.count > 0 ? item.count : 1,
                                  marketSection: "Gulay",
                                  forDish: item.plannedDish ? `For ${item.plannedDish}` : "For general stock",
                                  bought: false,
                                },
                              ]);
                              setStockItems((current) => current.filter((s) => s.id !== item.id));
                              toast.success(`${item.name} added to Palengke list`);
                            }}
                          >
                            <Text style={styles.toBuyText}>To Buy</Text>
                          </Pressable>
                        ) : (
                          <View style={styles.counter}>
                            <Pressable
                              style={styles.counterBtn}
                              onPress={() => updateCount(item.id, -1)}
                            >
                              <Minus color={colors.primary} size={16} />
                            </Pressable>
                            <Text style={styles.counterValue}>
                              {item.count} {item.unit}
                            </Text>
                            <Pressable
                              style={styles.counterBtn}
                              onPress={() => updateCount(item.id, 1)}
                            >
                              <Plus color={colors.primary} size={16} />
                            </Pressable>
                          </View>
                        )}
                      </View>
                    </Pressable>
                  </SwipeToDelete>
                );
              })
              )}
            </View>
          </View>
        ) : (
          <View>
            <View style={styles.marketCard}>
              <Text style={styles.marketLabel}>Estimated Market Total</Text>
              <Text style={styles.marketTotal}>₱{totalMarket}</Text>
              <View style={styles.marketBottomRow}>
                <Text style={styles.marketLeft}>₱{leftAmount} left</Text>
                <Text style={styles.marketSub}>
                  {boughtCount} of {palengkeItems.length} bought
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${palengkeItems.length ? (boughtCount / palengkeItems.length) * 100 : 0}%`,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={styles.palengkeTools}>
              <View style={styles.searchBar}>
                <Search color={colors.textMuted} size={18} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search items"
                  placeholderTextColor={colors.textMuted}
                  style={styles.searchInput}
                />
              </View>
              <Pressable style={styles.addItemButton} onPress={openAddPalengke}>
                <Plus color={colors.white} size={16} />
                <Text style={styles.addItemText}>Add</Text>
              </Pressable>
            </View>

            <View
              style={styles.receipt}
              onLayout={(e) => {
                setReceiptWidth(e.nativeEvent.layout.width);
                setReceiptHeight(e.nativeEvent.layout.height);
              }}
            >
              {initialLoading ? (
                [0, 1, 2, 3].map((i) => (
                  <View key={`palengke-skel-${i}`} style={styles.receiptItem}>
                    <Skeleton width={22} height={22} radius={11} />
                    <View style={{ flex: 1, gap: 8 }}>
                      <Skeleton width="55%" height={15} />
                      <Skeleton width="35%" height={12} />
                    </View>
                    <Skeleton width={52} height={16} />
                  </View>
                ))
              ) : filteredPalengke.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyStateText}>No items</Text>
                </View>
              ) : (
                filteredPalengke.map((item) => (
                  <SwipeToDelete key={item.id} radius={0} onDelete={() => { setPalengkeItems((c) => c.filter((p) => p.id !== item.id)); toast.success("Palengke item deleted"); }}>
                    <View style={styles.receiptItem}>
                      <Pressable
                        onPress={() => toggleBought(item.id)}
                        hitSlop={8}
                        style={[styles.radio, item.bought && styles.radioBought]}
                      >
                        {item.bought ? <View style={styles.radioInner} /> : null}
                      </Pressable>
                      <Pressable style={styles.receiptInfo} onPress={() => toggleBought(item.id)}>
                        <Text
                          style={[
                            styles.receiptName,
                            item.bought
                              ? { color: colors.textMuted, textDecorationLine: "line-through" }
                              : null,
                          ]}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                        <Text style={styles.receiptFor} numberOfLines={1}>
                          {item.marketSection} • {item.forDish}
                        </Text>
                      </Pressable>
                      <Pressable onPress={() => openEditPalengke(item)} style={styles.receiptMeta}>
                        <Text style={styles.receiptQty}>
                          {Number.isInteger(item.quantity) ? item.quantity : item.quantity.toFixed(1)} {item.unit}
                        </Text>
                      </Pressable>
                    </View>
                  </SwipeToDelete>
                ))
              )}

              <View style={styles.receiptCutSpacer} />

              {receiptWidth > 0 && receiptHeight > 0 ? (() => {
                const w = receiptWidth;
                const h = receiptHeight;
                const strokeColor = colors.border;
                const strokeWidth = 1.5;
                const inset = strokeWidth / 2;
                const r = 16;
                const biteDepth = 10;
                const baseY = h - biteDepth - inset;
                const tipY = h - inset;
                const teethCount = 16;
                const usableWidth = w - inset * 2;
                const step = usableWidth / teethCount;

                let d = `M ${inset} ${baseY}`;
                d += ` L ${inset} ${r}`;
                d += ` Q ${inset} ${inset} ${r} ${inset}`;
                d += ` L ${w - r} ${inset}`;
                d += ` Q ${w - inset} ${inset} ${w - inset} ${r}`;
                d += ` L ${w - inset} ${baseY}`;

                for (let i = teethCount - 1; i >= 0; i--) {
                  const xRight = inset + (i + 1) * step;
                  const xMid = inset + (i + 0.5) * step;
                  const xLeft = inset + i * step;
                  d += ` L ${xRight} ${baseY} L ${xMid} ${tipY} L ${xLeft} ${baseY}`;
                }
                d += " Z";

                let maskD = `M 0 ${baseY} L ${w} ${baseY} L ${w} ${h} L 0 ${h} Z`;
                for (let i = 0; i < teethCount; i++) {
                  const xLeft = inset + i * step;
                  const xMid = inset + (i + 0.5) * step;
                  const xRight = inset + (i + 1) * step;
                  maskD += ` M ${xLeft} ${baseY} L ${xMid} ${tipY} L ${xRight} ${baseY} Z`;
                }

                return (
                  <Svg
                    width={w}
                    height={h}
                    viewBox={`0 0 ${w} ${h}`}
                    style={styles.receiptOverlay}
                    pointerEvents="none"
                  >
                    <Path d={maskD} fill={colors.surface} fillRule="evenodd" />
                    <Path
                      d={d}
                      stroke={strokeColor}
                      strokeWidth={strokeWidth}
                      strokeLinejoin="miter"
                      fill="none"
                    />
                  </Svg>
                );
              })() : null}
            </View>

            {boughtCount > 0 ? (
              <Pressable style={styles.moveButton} onPress={moveBoughtToPantry}>
                <Text style={styles.moveButtonText}>Move Bought Items to Pantry</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={addStockVisible}
        transparent
        animationType="none"
        onRequestClose={closeAddStock}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeAddStock} />
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={styles.keyboardWrapper}
          >
            <Pressable style={styles.modalDismissArea} onPress={closeAddStock} />
            <Animated.View
              style={[
                styles.sheet,
                { paddingBottom: Math.max(insets.bottom, 16) },
                { transform: [{ translateY: addStockTranslate }, { translateY: addStockDragY }] },
              ]}
            >
              <View style={styles.dragHandleArea} {...addStockPanResponder.panHandlers}>
                <View style={styles.dragHandle} />
              </View>

              <View style={styles.sheetHeader}>
                <View style={styles.sheetHeaderText}>
                  <Text style={styles.sheetTitle}>Add Pantry Stock</Text>
                  <Text style={styles.sheetSubtitle}>Log what&apos;s in your kusina or freezer</Text>
                </View>
                <Pressable style={styles.closeButton} onPress={closeAddStock}>
                  <X color={colors.text} size={20} />
                </Pressable>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={styles.fieldLabel}>Ingredient Name</Text>
                <TextInput
                  value={stockName}
                  onChangeText={setStockName}
                  placeholder="e.g. Soy Sauce"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />

                <View style={[styles.chipRow, styles.premadeRow]}>
                  {PREMADE_INGREDIENTS.map((name) => (
                    <Pressable
                      key={name}
                      style={[styles.choiceChip, stockName === name && styles.choiceChipActive]}
                      onPress={() => setStockName(name)}
                    >
                      <Text
                        style={[
                          styles.choiceChipText,
                          stockName === name && styles.choiceChipTextActive,
                        ]}
                      >
                        {name}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.formRow}>
                  <View style={styles.formCol}>
                    <Text style={styles.fieldLabel}>Unit</Text>
                    <Pressable
                      style={styles.dropdown}
                      onPress={openUnitFromAddStock}
                    >
                      <Text style={styles.dropdownText}>{stockUnit}</Text>
                      <ChevronDown color={colors.textMuted} size={18} />
                    </Pressable>
                  </View>
                  <View style={styles.formCol}>
                    <Text style={styles.fieldLabel}>Quantity</Text>
                    <TextInput
                      value={stockQty}
                      onChangeText={setStockQty}
                      placeholder="1"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      style={styles.input}
                    />
                  </View>
                </View>

                <Text style={styles.fieldLabel}>Storage Location</Text>
                <View style={styles.chipRow}>
                  {STORAGE_OPTIONS.map((location) => {
                    const active = stockLocation === location;
                    return (
                      <Pressable
                        key={location}
                        style={[styles.choiceChip, active && styles.choiceChipActive]}
                        onPress={() => setStockLocation(location)}
                      >
                        <Text
                          style={[
                            styles.choiceChipText,
                            active && styles.choiceChipTextActive,
                          ]}
                        >
                          {location}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.sheetActions}>
                  <Pressable style={styles.secondaryBtn} onPress={closeAddStock}>
                    <Text style={styles.secondaryBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable style={styles.primaryBtn} onPress={handleSaveStock}>
                    <Text style={styles.primaryBtnText}>Add to Pantry</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </Animated.View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      <Modal
        visible={unitModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeUnitModal}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeUnitModal} />
          <Pressable style={styles.modalDismissArea} onPress={closeUnitModal} />
          <View style={[styles.unitSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.dragHandleArea}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Unit</Text>
              <View style={styles.sheetHeaderActions}>
                <Pressable
                  onPress={() => {
                    setReopenUnitModal(true);
                    setUnitModalVisible(false);
                    setMeasurementModalVisible(true);
                  }}
                >
                  <Text style={styles.addMeasurementText}>+ Add measurement</Text>
                </Pressable>
                <Pressable style={styles.closeButton} onPress={closeUnitModal}>
                  <X color={colors.text} size={20} />
                </Pressable>
              </View>
            </View>
            {unitOptions.map((unit) => (
              <Pressable
                key={unit}
                style={[styles.unitOption, stockUnit === unit && styles.unitOptionActive]}
                onPress={() => {
                  setStockUnit(unit);
                  closeUnitModal();
                }}
              >
                <Text
                  style={[
                    styles.unitOptionText,
                    stockUnit === unit && styles.unitOptionTextActive,
                  ]}
                >
                  {unit}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>

      <Modal
        visible={measurementModalVisible}
        transparent
        animationType="none"
        onRequestClose={closeMeasurementModal}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeMeasurementModal} />
          <Pressable style={styles.modalDismissArea} onPress={closeMeasurementModal} />
          <Animated.View
            style={[
              styles.unitSheet,
              { paddingBottom: Math.max(insets.bottom, 16) },
              { transform: [{ translateY: measurementTranslate }, { translateY: measurementDragY }] },
            ]}
          >
            <View style={styles.dragHandleArea} {...measurementPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Add Measurement</Text>
              <Pressable style={styles.closeButton} onPress={closeMeasurementModal}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            <TextInput
              value={newMeasurement}
              onChangeText={setNewMeasurement}
              placeholder="Measurement name"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { marginTop: 14 }]}
              autoFocus
            />
            <View style={styles.sheetActions}>
              <Pressable style={styles.secondaryBtn} onPress={closeMeasurementModal}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => {
                  const trimmed = newMeasurement.trim();
                  if (!trimmed) return;
                  setUnitOptions((current) =>
                    current.includes(trimmed) ? current : [...current, trimmed],
                  );
                  setStockUnit(trimmed);
                  if (reopenDetailUnitModal && selectedStock) {
                    setSelectedStock({ ...selectedStock, amountUnit: trimmed });
                    setStockItems((current) =>
                      current.map((item) =>
                        item.id === selectedStock.id ? { ...item, amountUnit: trimmed } : item,
                      ),
                    );
                  }
                  if (reopenPalengkeUnitModal) {
                    setPalengkeUnit(trimmed);
                  }
                  closeMeasurementModal();
                }}
              >
                <Text style={styles.primaryBtnText}>Save Measurement</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={detailVisible} transparent animationType="none" onRequestClose={closeDetail}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeDetail} />
          <Pressable style={styles.modalDismissArea} onPress={closeDetail} />
          <Animated.View
            style={[
              styles.detailSheet,
              { paddingBottom: Math.max(insets.bottom, 16) },
              { transform: [{ translateY: detailTranslate }, { translateY: detailDragY }] },
            ]}
          >
            {selectedStock ? (
              <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
                <View style={styles.detailCoverWrap}>
                  <Pressable
                    style={StyleSheet.absoluteFill}
                    onPress={() => {
                      setImageDraft(selectedStock.image);
                      setImageViewerVisible(true);
                    }}
                  >
                    <Image source={selectedStock.image ? { uri: selectedStock.image } : INGREDIENT_PLACEHOLDER} style={styles.detailCover} contentFit="cover" />
                  </Pressable>
                  <View pointerEvents="none" style={styles.detailCoverOverlay} />
                  <View style={styles.detailCoverTopBar} {...detailPanResponder.panHandlers}>
                    <View style={styles.dragHandle} />
                  </View>
                  <Pressable style={styles.detailCloseButton} onPress={closeDetail}>
                    <X color={colors.text} size={20} />
                  </Pressable>
                  <View pointerEvents="box-none" style={styles.detailCoverBadges}>
                    <View pointerEvents="none" style={styles.detailBadgeRow}>
                      {(() => {
                        const badge = statusStyle(selectedStock.status);
                        return (
                          <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
                            <Text style={[styles.statusBadgeText, { color: badge.text }]}>{selectedStock.status}</Text>
                          </View>
                        );
                      })()}
                      <View style={[styles.statusBadge, { backgroundColor: colors.surface, borderColor: colors.secondary }]}>
                        <Text style={[styles.statusBadgeText, { color: colors.secondary }]}>
                          {getDaysLeftLabel(selectedStock.expiry)}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.detailTitleRow}>
                      <Pressable
                        style={{ flex: 1 }}
                        onPress={() => {
                          setNameDraft(selectedStock.name);
                          setNameModalVisible(true);
                        }}
                      >
                        <Text style={styles.detailCoverName}>{selectedStock.name}</Text>
                      </Pressable>
                      <View pointerEvents="none" style={styles.detailUnitPill}>
                        <Text style={styles.detailUnitPillText}>
                          {selectedStock.count} {selectedStock.unit}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View style={styles.detailBody}>

                <View style={styles.detailCard}>
                  <Text style={styles.detailCardLabel}>Stock Amount</Text>
                  <View style={styles.detailAmountRow}>
                    <View style={styles.amountEditWrap}>
                      <TextInput
                        value={String(detailAmount)}
                        onChangeText={(v) => {
                          const cleaned = v.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
                          if (cleaned === "" || cleaned === ".") {
                            setDetailAmount(0);
                            return;
                          }
                          const parsed = parseFloat(cleaned);
                          setDetailAmount(Number.isNaN(parsed) ? 0 : parsed);
                        }}
                        keyboardType="decimal-pad"
                        style={styles.detailAmountInput}
                      />
                      <Text style={styles.detailAmountUnit}>{selectedStock.amountUnit}</Text>
                    </View>
                    <View style={styles.counter}>
                      <Pressable
                        style={[styles.counterBtn, styles.counterBtnMinus]}
                        onPress={() => {
                          const step = getAmountStep(selectedStock.amountUnit);
                          setDetailAmount((v) => Math.max(0, +(v - step).toFixed(2)));
                        }}
                      >
                        <Minus color={colors.primary} size={18} />
                      </Pressable>
                      <Pressable
                        style={[styles.counterBtn, styles.counterBtnPlus]}
                        onPress={() => {
                          const step = getAmountStep(selectedStock.amountUnit);
                          setDetailAmount((v) => +(v + step).toFixed(2));
                        }}
                      >
                        <Plus color={colors.white} size={18} />
                      </Pressable>
                    </View>
                  </View>
                  <View style={styles.dashedDivider} />
                  <View style={styles.detailPremadeRow}>
                    {getPremadeAmountOptions(selectedStock.amountUnit).map((opt) => (
                      <Pressable
                        key={opt.label}
                        style={[
                          styles.choiceChip,
                          styles.pillButton,
                          opt.label === "Used All" && styles.usedAllBtn,
                        ]}
                        onPress={() =>
                          setDetailAmount((v) => {
                            if (opt.delta === null) return 0;
                            const next = Math.max(0, +(v + opt.delta).toFixed(2));
                            return next;
                          })
                        }
                      >
                        <Text style={[styles.choiceChipText, opt.label === "Used All" && styles.usedAllBtnText]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <Text style={styles.fieldLabel}>Unit</Text>
                <Pressable style={styles.unitSelectBtn} onPress={() => setDetailUnitModalVisible(true)}>
                  <Text style={styles.unitSelectBtnText}>{selectedStock.amountUnit}</Text>
                  <ChevronDown color={colors.textMuted} size={18} />
                </Pressable>

                <Text style={styles.fieldLabel}>Storage Location</Text>
                <View style={styles.chipRow}>
                  {DETAIL_STORAGE_OPTIONS.map((location) => {
                    const active = detailLocation === location;
                    const label = location === "Left Over" ? "Leftover" : location;
                    return (
                      <Pressable
                        key={location}
                        style={[styles.choiceChip, active && styles.choiceChipActive]}
                        onPress={() => setDetailLocation(location)}
                      >
                        <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.detailInfoRow}>
                  <Pressable
                    style={styles.detailInfoCard}
                    onPress={() => {
                      setDishDraft(selectedStock.plannedDish);
                      setDishModalVisible(true);
                    }}
                  >
                    <Text style={styles.detailInfoLabel}>Planned Dish</Text>
                    <Text style={styles.detailInfoValue}>{selectedStock.plannedDish}</Text>
                  </Pressable>
                  <Pressable style={styles.detailInfoCard} onPress={openExpiryPicker}>
                    <Text style={styles.detailInfoLabel}>Expiry Date</Text>
                    <Text style={styles.detailInfoValue}>{selectedStock.expiry}</Text>
                  </Pressable>
                </View>

                <View style={styles.sheetActions}>
                  <Pressable
                    style={[styles.secondaryBtn, selectedStock.category === "Leftover" && styles.disabledBtn]}
                    disabled={selectedStock.category === "Leftover"}
                    onPress={() => {
                      if (selectedStock.category === "Leftover") return;
                      const item = selectedStock;
                      setPalengkeItems((current) => [
                        ...current,
                        {
                          id: makeId(),
                          name: item.name,
                          price: 0,
                          unit: item.amountUnit || item.unit || "pcs",
                          quantity: item.count > 0 ? item.count : 1,
                          marketSection: "Gulay",
                          forDish: item.plannedDish ? `For ${item.plannedDish}` : "For general stock",
                          bought: false,
                        },
                      ]);
                      setStockItems((current) => current.filter((s) => s.id !== item.id));
                      toast.success(`${item.name} added to Palengke list`);
                      closeDetail();
                    }}
                  >
                    <Text style={[styles.secondaryBtnText, selectedStock.category === "Leftover" && styles.disabledBtnText]}>
                      Add to Palengke
                    </Text>
                  </Pressable>
                  <Pressable style={styles.primaryBtn} onPress={saveDetailChanges}>
                    <Text style={styles.primaryBtnText}>Save Changes</Text>
                  </Pressable>
                </View>
                </View>
              </ScrollView>
            ) : null}
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={nameModalVisible} transparent animationType="fade" onRequestClose={() => setNameModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setNameModalVisible(false)} />
          <Pressable style={styles.modalDismissArea} onPress={() => setNameModalVisible(false)} />
          <View style={[styles.unitSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <Text style={styles.sheetTitle}>Edit Ingredient Name</Text>
            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Ingredient name</Text>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder="e.g. Chicken Breast"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <View style={styles.sheetActions}>
              <Pressable style={styles.secondaryBtn} onPress={() => setNameModalVisible(false)}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => {
                  if (!selectedStock) return;
                  const name = nameDraft.trim() || selectedStock.name;
                  setSelectedStock({ ...selectedStock, name });
                  setStockItems((current) =>
                    current.map((item) => (item.id === selectedStock.id ? { ...item, name } : item)),
                  );
                  setNameModalVisible(false);
                }}
              >
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={dishModalVisible} transparent animationType="fade" onRequestClose={() => setDishModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setDishModalVisible(false)} />
          <Pressable style={styles.modalDismissArea} onPress={() => setDishModalVisible(false)} />
          <View style={[styles.unitSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <Text style={styles.sheetTitle}>Planned Dish</Text>
            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Dish name</Text>
            <TextInput
              value={dishDraft}
              onChangeText={setDishDraft}
              placeholder="e.g. Chicken Adobo"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <View style={styles.sheetActions}>
              <Pressable style={styles.secondaryBtn} onPress={() => setDishModalVisible(false)}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => {
                  if (!selectedStock) return;
                  const name = dishDraft.trim() || selectedStock.plannedDish;
                  setSelectedStock({ ...selectedStock, plannedDish: name });
                  setStockItems((current) =>
                    current.map((item) => (item.id === selectedStock.id ? { ...item, plannedDish: name } : item)),
                  );
                  setDishModalVisible(false);
                }}
              >
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={expiryModalVisible} transparent animationType="fade" onRequestClose={() => setExpiryModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setExpiryModalVisible(false)} />
          <Pressable style={styles.modalDismissArea} onPress={() => setExpiryModalVisible(false)} />
          <View style={[styles.unitSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <Text style={styles.sheetTitle}>Expiry Date</Text>
            {(() => {
              const yearStart = Math.floor(expiryYear / 12) * 12;
              const years = Array.from({ length: 12 }, (_, i) => yearStart + i);
              const daysInMonth = new Date(expiryYear, expiryMonth, 0).getDate();
              const firstDay = new Date(expiryYear, expiryMonth - 1, 1).getDay();
              const prevMonthDays = new Date(expiryYear, expiryMonth - 1, 0).getDate();
              const cells: { day: number; monthOffset: -1 | 0 | 1 }[] = [];
              for (let i = firstDay - 1; i >= 0; i--) cells.push({ day: prevMonthDays - i, monthOffset: -1 });
              for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, monthOffset: 0 });
              let nextDay = 1;
              while (cells.length % 7 !== 0) cells.push({ day: nextDay++, monthOffset: 1 });
              while (cells.length < 42) cells.push({ day: nextDay++, monthOffset: 1 });
              const weeks: { day: number; monthOffset: -1 | 0 | 1 }[][] = [];
              for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

              const goPrevMonth = () => setExpiryMonth((m) => { if (m === 1) { setExpiryYear((y) => y - 1); return 12; } return m - 1; });
              const goNextMonth = () => setExpiryMonth((m) => { if (m === 12) { setExpiryYear((y) => y + 1); return 1; } return m + 1; });

              return (
                <View style={styles.calendarCard}>
                  <View style={styles.calendarHeader}>
                    <Pressable
                      style={styles.calendarNavBtn}
                      onPress={() => {
                        if (calendarView === "days") goPrevMonth();
                        else if (calendarView === "months") setExpiryYear((y) => y - 1);
                        else setExpiryYear((y) => y - 12);
                      }}
                    >
                      <ChevronLeft color={colors.primary} size={20} />
                    </Pressable>
                    <View style={styles.calendarHeaderCenter}>
                      {calendarView === "days" ? (
                        <>
                          <Pressable onPress={() => setCalendarView("months")}>
                            <Text style={styles.calendarMonthText}>{MONTHS[expiryMonth - 1]}</Text>
                          </Pressable>
                          <Pressable onPress={() => setCalendarView("years")}>
                            <Text style={styles.calendarMonthText}> {expiryYear}</Text>
                          </Pressable>
                        </>
                      ) : calendarView === "months" ? (
                        <Pressable onPress={() => setCalendarView("years")}>
                          <Text style={styles.calendarMonthText}>{expiryYear}</Text>
                        </Pressable>
                      ) : (
                        <Text style={styles.calendarMonthText}>{yearStart} - {yearStart + 11}</Text>
                      )}
                    </View>
                    <Pressable
                      style={styles.calendarNavBtn}
                      onPress={() => {
                        if (calendarView === "days") goNextMonth();
                        else if (calendarView === "months") setExpiryYear((y) => y + 1);
                        else setExpiryYear((y) => y + 12);
                      }}
                    >
                      <ChevronRight color={colors.primary} size={20} />
                    </Pressable>
                  </View>

                  {calendarView === "days" ? (
                    <>
                      <View style={styles.calendarWeekRow}>
                        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                          <Text key={d} style={styles.calendarWeekDay}>{d}</Text>
                        ))}
                      </View>
                      {weeks.map((week, wi) => (
                        <View key={wi} style={styles.calendarWeekRow}>
                          {week.map((cell, di) => {
                            const inMonth = cell.monthOffset === 0;
                            const selected = inMonth && cell.day === expiryDay;
                            return (
                              <Pressable
                                key={`${wi}-${di}`}
                                style={[styles.calendarDayCell, selected && styles.calendarDayCellActive]}
                                onPress={() => {
                                  if (cell.monthOffset === -1) goPrevMonth();
                                  if (cell.monthOffset === 1) goNextMonth();
                                  setExpiryDay(cell.day);
                                }}
                              >
                                <Text style={[styles.calendarDayText, !inMonth && styles.calendarDayTextMuted, selected && styles.calendarDayTextActive]}>
                                  {cell.day}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ))}
                    </>
                  ) : calendarView === "months" ? (
                    <View style={styles.calendarGrid}>
                      {MONTHS.map((m, i) => {
                        const active = i + 1 === expiryMonth;
                        return (
                          <Pressable key={m} style={[styles.calendarGridCell, active && styles.calendarGridCellActive]} onPress={() => { setExpiryMonth(i + 1); setCalendarView("days"); }}>
                            <Text style={[styles.calendarGridText, active && styles.calendarGridTextActive]}>{m}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <View style={styles.calendarGrid}>
                      {years.map((y) => {
                        const active = y === expiryYear;
                        return (
                          <Pressable key={y} style={[styles.calendarGridCell, active && styles.calendarGridCellActive]} onPress={() => { setExpiryYear(y); setCalendarView("months"); }}>
                            <Text style={[styles.calendarGridText, active && styles.calendarGridTextActive]}>{y}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })()}

            <View style={styles.sheetActions}>
              <Pressable style={styles.secondaryBtn} onPress={() => setExpiryModalVisible(false)}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => {
                  if (!selectedStock) return;
                  const daysInMonth = new Date(expiryYear, expiryMonth, 0).getDate();
                  const safeDay = Math.min(expiryDay, daysInMonth);
                  const formatted = formatExpiry(expiryMonth, safeDay, expiryYear);
                  setSelectedStock({ ...selectedStock, expiry: formatted });
                  setStockItems((current) =>
                    current.map((item) => (item.id === selectedStock.id ? { ...item, expiry: formatted } : item)),
                  );
                  setExpiryModalVisible(false);
                }}
              >
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={imageViewerVisible} transparent animationType="fade" onRequestClose={() => setImageViewerVisible(false)}>
        <View style={styles.imageViewerOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setImageViewerVisible(false)} />
          <View style={styles.imageViewerCard}>
            <View style={styles.imageViewerHeader}>
              <Text style={styles.sheetTitle}>{selectedStock?.name ?? "Photo"}</Text>
              <Pressable style={styles.closeButton} onPress={() => setImageViewerVisible(false)}>
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            {selectedStock ? (
              <Image source={selectedStock.image ? { uri: selectedStock.image } : INGREDIENT_PLACEHOLDER} style={styles.imageViewerImage} contentFit="cover" />
            ) : null}
            <View style={styles.sheetActions}>
              <Pressable
                style={styles.secondaryBtn}
                onPress={async () => {
                  try {
                    // @ts-ignore - optional dependency
                    const ImagePicker = await import("expo-image-picker");
                    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                    if (!perm.granted) {
                      setImageDraft(selectedStock?.image ?? "");
                      setImageEditVisible(true);
                      return;
                    }
                    const result = await ImagePicker.launchImageLibraryAsync({
                      mediaTypes: ["images"],
                      quality: 0.8,
                    });
                    if (!result.canceled && result.assets?.[0]?.uri && selectedStock) {
                      const uri = result.assets[0].uri;
                      setSelectedStock({ ...selectedStock, image: uri });
                      setStockItems((current) =>
                        current.map((item) => (item.id === selectedStock.id ? { ...item, image: uri } : item)),
                      );
                    }
                  } catch {
                    setImageDraft(selectedStock?.image ?? "");
                    setImageEditVisible(true);
                  }
                }}
              >
                <Text style={styles.secondaryBtnText}>Change Photo</Text>
              </Pressable>
              <Pressable style={styles.primaryBtn} onPress={() => setImageViewerVisible(false)}>
                <Text style={styles.primaryBtnText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={imageEditVisible} transparent animationType="fade" onRequestClose={() => setImageEditVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setImageEditVisible(false)} />
          <Pressable style={styles.modalDismissArea} onPress={() => setImageEditVisible(false)} />
          <View style={[styles.unitSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <Text style={styles.sheetTitle}>Change Photo</Text>
            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Image URL</Text>
            <TextInput
              value={imageDraft}
              onChangeText={setImageDraft}
              placeholder="https://..."
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoCapitalize="none"
            />
            <View style={styles.sheetActions}>
              <Pressable style={styles.secondaryBtn} onPress={() => setImageEditVisible(false)}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => {
                  if (!selectedStock) return;
                  const next = imageDraft.trim();
                  if (!next) return;
                  setSelectedStock({ ...selectedStock, image: next });
                  setStockItems((current) =>
                    current.map((item) => (item.id === selectedStock.id ? { ...item, image: next } : item)),
                  );
                  setImageEditVisible(false);
                }}
              >
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={addPalengkeVisible} transparent animationType="none" onRequestClose={closeAddPalengke}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeAddPalengke} />
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.keyboardWrapper}>
            <Pressable style={styles.modalDismissArea} onPress={closeAddPalengke} />
            <Animated.View
              style={[
                styles.sheet,
                { paddingBottom: Math.max(insets.bottom, 16) },
                { transform: [{ translateY: addPalengkeTranslate }, { translateY: addPalengkeDragY }] },
              ]}
            >
              <View style={styles.dragHandleArea} {...addPalengkePanResponder.panHandlers}>
                <View style={styles.dragHandle} />
              </View>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetHeaderText}>
                  <Text style={styles.sheetTitle}>{editingPalengkeId ? "Edit Item" : "Add Pantry Stock"}</Text>
                  <Text style={styles.sheetSubtitle}>
                    {editingPalengkeId ? "Update your palengke item" : "Log what's in your kusina or freezer"}
                  </Text>
                </View>
                <Pressable style={styles.closeButton} onPress={closeAddPalengke}>
                  <X color={colors.text} size={20} />
                </Pressable>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={styles.fieldLabel}>Ingredient Name</Text>
                <TextInput
                  value={palengkeName}
                  onChangeText={setPalengkeName}
                  placeholder="e.g. Soy Sauce"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />

                <View style={[styles.chipRow, styles.premadeRow]}>
                  {PREMADE_INGREDIENTS.map((name) => (
                    <Pressable
                      key={name}
                      style={[styles.choiceChip, palengkeName === name && styles.choiceChipActive]}
                      onPress={() => setPalengkeName(name)}
                    >
                      <Text style={[styles.choiceChipText, palengkeName === name && styles.choiceChipTextActive]}>
                        {name}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.fieldLabel}>Est. Price</Text>
                <TextInput
                  value={palengkePrice}
                  onChangeText={setPalengkePrice}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  style={styles.input}
                />

                <View style={styles.formRow}>
                  <View style={styles.formCol}>
                    <Text style={styles.fieldLabel}>Unit</Text>
                    <Pressable style={styles.dropdown} onPress={() => setPalengkeUnitModalVisible(true)}>
                      <Text style={styles.dropdownText}>{palengkeUnit}</Text>
                      <ChevronDown color={colors.textMuted} size={18} />
                    </Pressable>
                  </View>
                  <View style={styles.formCol}>
                    <Text style={styles.fieldLabel}>Quantity</Text>
                    <TextInput
                      value={palengkeQty}
                      onChangeText={setPalengkeQty}
                      placeholder="1"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      style={styles.input}
                    />
                  </View>
                </View>

                <Text style={styles.fieldLabel}>Market Section</Text>
                <View style={styles.chipRow}>
                  {MARKET_SECTIONS.map((section) => {
                    const active = palengkeMarket === section;
                    return (
                      <Pressable
                        key={section}
                        style={[styles.choiceChip, active && styles.choiceChipActive]}
                        onPress={() => setPalengkeMarket(section)}
                      >
                        <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{section}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.fieldLabel}>For Dish / Note (Optional)</Text>
                <TextInput
                  value={palengkeNote}
                  onChangeText={setPalengkeNote}
                  placeholder="e.g. For Pork Sinigang"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />

                <View style={styles.sheetActions}>
                  <Pressable style={styles.secondaryBtn} onPress={closeAddPalengke}>
                    <Text style={styles.secondaryBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable style={styles.primaryBtn} onPress={savePalengkeItem}>
                    <Text style={styles.primaryBtnText}>{editingPalengkeId ? "Save Changes" : "Add to Pantry"}</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </Animated.View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      <Modal visible={palengkeUnitModalVisible} transparent animationType="none" onRequestClose={closePalengkeUnitModal}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closePalengkeUnitModal} />
          <Pressable style={styles.modalDismissArea} onPress={closePalengkeUnitModal} />
          <Animated.View
            style={[
              styles.unitSheet,
              { paddingBottom: Math.max(insets.bottom, 16) },
              { transform: [{ translateY: palengkeUnitTranslate }, { translateY: palengkeUnitDragY }] },
            ]}
          >
            <View style={styles.dragHandleArea} {...palengkeUnitPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Unit</Text>
              <Pressable
                onPress={() => {
                  setReopenPalengkeUnitModal(true);
                  setPalengkeUnitModalVisible(false);
                  setMeasurementModalVisible(true);
                }}
              >
                <Text style={styles.addMeasurementText}>+ Add Measurement</Text>
              </Pressable>
            </View>
            <View style={styles.detailUnitList}>
              {unitOptions.map((unit) => (
                <Pressable
                  key={unit}
                  style={[styles.choiceChip, styles.detailUnitListItem, palengkeUnit === unit && styles.choiceChipActive]}
                  onPress={() => {
                    setPalengkeUnit(unit);
                    closePalengkeUnitModal();
                  }}
                >
                  <Text style={[styles.choiceChipText, palengkeUnit === unit && styles.choiceChipTextActive]}>{unit}</Text>
                </Pressable>
              ))}
            </View>
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={detailUnitModalVisible} transparent animationType="fade" onRequestClose={() => setDetailUnitModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setDetailUnitModalVisible(false)} />
          <Pressable style={styles.modalDismissArea} onPress={() => setDetailUnitModalVisible(false)} />
          <View style={[styles.unitSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Unit</Text>
              <Pressable
                onPress={() => {
                  setReopenDetailUnitModal(true);
                  setDetailUnitModalVisible(false);
                  setMeasurementModalVisible(true);
                }}
              >
                <Text style={styles.addMeasurementText}>+ Add Measurement</Text>
              </Pressable>
            </View>
            <View style={styles.detailUnitList}>
              {unitOptions.map((unit) => {
                const active = selectedStock?.amountUnit === unit;
                return (
                  <Pressable
                    key={unit}
                    style={[styles.choiceChip, styles.detailUnitListItem, active && styles.choiceChipActive]}
                    onPress={() => {
                      if (!selectedStock) return;
                      setSelectedStock({ ...selectedStock, amountUnit: unit });
                      setStockItems((current) =>
                        current.map((item) => (item.id === selectedStock.id ? { ...item, amountUnit: unit } : item)),
                      );
                      setDetailUnitModalVisible(false);
                    }}
                  >
                    <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{unit}</Text>
                  </Pressable>
                );
              })}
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
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  brand: { flexShrink: 1 },
  logo: { fontSize: 32, fontWeight: "800", color: colors.primary, letterSpacing: 1 },
  tagline: { fontSize: 13, color: colors.secondary, marginTop: 2, fontWeight: "500" },
  topBarRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  budgetPill: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "flex-end",
  },
  budgetLabel: { fontSize: 11, color: colors.textMuted, fontWeight: "500" },
  budgetValue: { fontSize: 16, fontWeight: "700", color: colors.tertiary, marginTop: 1 },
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
  switcher: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  switchButton: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  switchButtonActive: { backgroundColor: colors.primary },
  switchText: { fontSize: 14, fontWeight: "700", color: colors.textMuted },
  switchTextActive: { color: colors.white },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 24, fontWeight: "800", color: colors.text },
  stockToolsRow: { flexDirection: "row", gap: 10, marginBottom: 12, alignItems: "center" },
  addStockButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
  addStockText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  categoryRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    paddingBottom: 16,
  },
  categoryChip: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  categoryChipText: { fontSize: 12, fontWeight: "700", color: colors.text },
  categoryChipTextActive: { color: colors.white },
  stockList: { gap: 12 },
  emptyState: {
    paddingVertical: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyStateText: {
    fontSize: 14,
    color: colors.textMuted,
    fontWeight: "600",
  },
  stockCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 12,
  },
  stockTopRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  stockImage: { width: 72, height: 72, borderRadius: 12, backgroundColor: "#E8EFEF" },
  stockInfo: { flex: 1, gap: 6 },
  stockName: { fontSize: 16, fontWeight: "700", color: colors.text },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeText: { fontSize: 12, fontWeight: "700" },
  counter: { flexDirection: "row", alignItems: "center", gap: 8 },
  counterBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  counterBtnMinus: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  counterBtnPlus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  counterValue: {
    minWidth: 36,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  toBuyButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.secondary,
  },
  toBuyText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  stockMeta: { fontSize: 12, color: colors.textMuted },
  marketCard: {
    backgroundColor: colors.primary,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },
  marketLabel: { color: "#D3E7E8", fontSize: 13, fontWeight: "600" },
  marketTotal: { color: colors.white, fontSize: 32, fontWeight: "800", marginTop: 4 },
  marketBottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
  },
  marketSub: { color: "#E4F0F0", fontSize: 13, fontWeight: "600" },
  marketLeft: { color: colors.white, fontSize: 14, fontWeight: "700" },
  progressTrack: {
    height: 8,
    backgroundColor: "rgba(255,255,255,0.25)",
    borderRadius: 999,
    marginTop: 10,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: colors.white,
    borderRadius: 999,
  },
  palengkeTools: { flexDirection: "row", gap: 10, marginBottom: 14 },
  searchBar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.text, paddingVertical: 0 },
  addItemButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  addItemText: { color: colors.white, fontSize: 14, fontWeight: "700" },
  receipt: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 6,
    position: "relative",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
  },
  receiptOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
  },
  receiptCutSpacer: {
    height: 14,
  },
  receiptItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderStyle: "dashed",
    backgroundColor: colors.white,
  },

  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioBought: { borderColor: colors.primary },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  receiptInfo: { flex: 1 },
  receiptName: { fontSize: 15, fontWeight: "700", color: colors.text },
  receiptBought: { textDecorationLine: "line-through", textDecorationStyle: "solid", color: colors.textMuted },
  receiptFor: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  receiptPrice: { fontSize: 15, fontWeight: "700", color: colors.tertiary },
  receiptMeta: { alignItems: "flex-end", marginLeft: 8 },
  receiptQty: { fontSize: 14, fontWeight: "700", color: colors.tertiary },
  moveButton: {
    marginTop: 14,
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  moveButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  keyboardWrapper: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalDismissArea: {
    flex: 1,
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
    maxHeight: "88%",
  },
  dragHandleArea: { alignItems: "center", paddingVertical: 8, marginBottom: 4 },
  dragHandle: { width: 44, height: 5, borderRadius: 999, backgroundColor: colors.border },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", gap: 12, marginBottom: 14, alignItems: "center" },
  sheetHeaderActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  sheetHeaderText: { flex: 1 },
  sheetTitle: { fontSize: 24, fontWeight: "800", color: colors.text },
  sheetSubtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldLabel: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 8, marginTop: 4 },
  unitSelectBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  unitSelectBtnText: { fontSize: 14, fontWeight: "600", color: colors.text },
  detailUnitList: { gap: 8 },
  detailUnitListItem: { alignSelf: "stretch" },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.text,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  premadeRow: { marginTop: 10 },
  choiceChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  choiceChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  choiceChipText: { fontSize: 13, fontWeight: "600", color: colors.text },
  choiceChipTextActive: { color: colors.white },
  formRow: { flexDirection: "row", gap: 12, marginBottom: 4 },
  formCol: { flex: 1 },
  dropdown: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dropdownText: { fontSize: 14, color: colors.text, fontWeight: "500" },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 20 },
  secondaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { fontSize: 15, fontWeight: "700", color: colors.text },
  disabledBtn: { opacity: 0.45 },
  disabledBtnText: { color: colors.textMuted },
  primaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontSize: 15, fontWeight: "700", color: colors.white },
  unitSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  unitOption: {
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unitOptionActive: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
  },
  unitOptionText: { fontSize: 15, fontWeight: "600", color: colors.text },
  unitOptionTextActive: { color: colors.primary, fontWeight: "700" },
  addMeasurementBtn: { paddingVertical: 12, alignItems: "center" },
  addMeasurementText: { fontSize: 14, fontWeight: "700", color: colors.primary },
  detailSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
    maxHeight: "92%",
  },
  detailCoverWrap: {
    width: "100%",
    height: 220,
    position: "relative",
  },
  detailCover: {
    width: "100%",
    height: "100%",
  },
  detailCoverOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.20)",
  },
  detailCoverTopBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 10,
  },
  detailCloseButton: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.95)",
    alignItems: "center",
    justifyContent: "center",
  },
  detailCoverBadges: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
    gap: 8,
  },
  detailBadgeRow: {
    flexDirection: "row",
    gap: 8,
  },
  detailTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  detailCoverName: {
    flex: 1,
    fontSize: 28,
    fontWeight: "800",
    color: colors.white,
  },
  detailUnitPill: {
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  detailUnitPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  detailBody: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  detailBadges: { flexDirection: "row", gap: 8, marginBottom: 10 },
  detailName: { fontSize: 24, fontWeight: "800", color: colors.text, marginBottom: 14 },
  detailCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  detailCardLabel: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginBottom: 8 },
  detailAmountRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  detailAmountText: { fontSize: 28, fontWeight: "800", color: colors.text },
  amountEditWrap: { flexDirection: "row", alignItems: "center", gap: 4 },
  detailAmountInput: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
    minWidth: 40,
    padding: 0,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailAmountUnit: { fontSize: 20, fontWeight: "700", color: colors.textMuted },
  dashedDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderStyle: "dashed",
    marginVertical: 12,
  },
  pillButton: {
    borderRadius: 999,
  },
  usedAllBtn: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FECACA",
  },
  usedAllBtnText: {
    color: "#DC2626",
  },
  detailPremadeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  detailInfoRow: { flexDirection: "row", gap: 10, marginTop: 4, marginBottom: 4 },
  detailInfoCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
  },
  detailInfoLabel: { fontSize: 12, fontWeight: "600", color: colors.textMuted, marginBottom: 4 },
  detailInfoValue: { fontSize: 14, fontWeight: "700", color: colors.text },
  calendarCard: {
    marginTop: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 12,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  calendarNavBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarHeaderCenter: {
    flexDirection: "row",
    alignItems: "center",
  },
  calendarMonthText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  calendarGridCell: {
    width: "31%",
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  calendarGridCellActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  calendarGridText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
  calendarGridTextActive: {
    color: colors.white,
    fontWeight: "700",
  },
  calendarWeekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  calendarWeekDay: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
    paddingVertical: 6,
  },
  calendarDayCell: {
    flex: 1,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    margin: 2,
  },
  calendarDayCellActive: {
    backgroundColor: colors.primary,
  },
  calendarDayText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
  calendarDayTextMuted: {
    color: "#B8C7C8",
  },
  calendarDayTextActive: {
    color: colors.white,
    fontWeight: "700",
  },
  imageViewerOverlay: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  imageViewerCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  imageViewerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  imageViewerImage: {
    width: "100%",
    height: 280,
    borderRadius: 14,
    backgroundColor: "#E8EFEF",
  },
});
}
