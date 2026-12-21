import { Camera, Check, Clock, ImageIcon, Settings, Minus, Plus, UtensilsCrossed, X } from "lucide-react-native";
import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { type AppColors } from "@/constants/colors";
import { useTheme } from "@/theme/ThemeProvider";
import { db } from "@/db/client";
import { dishes } from "@/db/schema";
import { persistImage } from "@/services/fileStorage";
import { getDish, getSetting, setSetting, updateDish } from "@/db/repo";
import { DEFAULT_SETTINGS, loadSettings } from "@/features/settings/settingsStore";
import { entriesStore } from "@/features/budget/entriesStore";
import { DISH_PLACEHOLDER } from "@/constants/placeholders";
import { getDishById } from "@/data/dishes";
import { toast } from "sonner-native";
import { Skeleton } from "@/components/Skeleton";

type CreateTab = "Ingredients" | "Cooking Steps";

type IngredientRow = {
  id: string;
  portion: string;
  name: string;
  price: string;
};

type StepRow = {
  id: string;
  description: string;
  durationMinutes?: number | null;
};

const DEFAULT_CATEGORIES = ["Ulam", "Swak P150", "Pantry Match", "Breakfast", "Merienda"];
const QUICK_AMOUNTS = ["1/4", "1/2", "1", "2", "3"];
const UNITS = ["bunch", "cup", "pcs", "tbsp", "tsp", "g", "kg", "pack"];

function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

function SwipeToDelete({
  children,
  onDelete,
}: {
  children: ReactNode;
  onDelete: () => void;
}) {
  const translateX = useMemo(() => new Animated.Value(0), []);
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          Math.abs(gestureState.dx) > 8 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
        onPanResponderMove: (_, gestureState) => {
          translateX.setValue(gestureState.dx);
        },
        onPanResponderRelease: (_, gestureState) => {
          if (Math.abs(gestureState.dx) > 90) {
            const toValue = gestureState.dx > 0 ? 500 : -500;
            Animated.timing(translateX, {
              toValue,
              duration: 180,
              useNativeDriver: true,
            }).start(() => onDelete());
            return;
          }
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [onDelete, translateX],
  );

  return (
    <View style={{ marginBottom: 10 }}>
      <View style={swipeStyles.deleteBg}>
        <Text style={swipeStyles.deleteText}>Delete</Text>
        <Text style={swipeStyles.deleteText}>Delete</Text>
      </View>
      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const swipeStyles = StyleSheet.create({
  deleteBg: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#FEE2E2",
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  deleteText: { color: "#DC2626", fontWeight: "700", fontSize: 13 },
});

function StepRowItem({
  index,
  description,
  durationMinutes,
  onChange,
  onDelete,
  onMoveUp,
  onMoveDown,
  onPressTime,
}: {
  index: number;
  description: string;
  durationMinutes?: number | null;
  onChange: (value: string) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onPressTime: () => void;
}) {
  const { colors } = useTheme();
  const stepRowStyles = useMemo(() => createStepRowStyles(colors), [colors]);
  const translateX = useMemo(() => new Animated.Value(0), []);
  const dragY = useMemo(() => new Animated.Value(0), []);
  const [dragging, setDragging] = useState(false);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          !dragging &&
          Math.abs(gestureState.dx) > 8 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
        onPanResponderMove: (_, gestureState) => {
          translateX.setValue(gestureState.dx);
        },
        onPanResponderRelease: (_, gestureState) => {
          if (Math.abs(gestureState.dx) > 90) {
            const toValue = gestureState.dx > 0 ? 500 : -500;
            Animated.timing(translateX, {
              toValue,
              duration: 180,
              useNativeDriver: true,
            }).start(() => onDelete());
            return;
          }
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [dragging, onDelete, translateX],
  );

  const reorderResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          setDragging(true);
        },
        onPanResponderMove: (_, gestureState) => {
          dragY.setValue(gestureState.dy);
        },
        onPanResponderRelease: (_, gestureState) => {
          setDragging(false);
          if (gestureState.dy < -35) onMoveUp();
          if (gestureState.dy > 35) onMoveDown();
          Animated.spring(dragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          setDragging(false);
          Animated.spring(dragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [dragY, onMoveDown, onMoveUp],
  );

  const hasDuration = typeof durationMinutes === "number" && durationMinutes > 0;

  return (
    <View style={{ marginBottom: 10, zIndex: dragging ? 10 : 0 }}>
      <View style={swipeStyles.deleteBg}>
        <Text style={swipeStyles.deleteText}>Delete</Text>
        <Text style={swipeStyles.deleteText}>Delete</Text>
      </View>
      <Animated.View
        style={{
          transform: [{ translateX }, { translateY: dragY }],
        }}
        {...panResponder.panHandlers}
      >
        <View style={[stepRowStyles.row, dragging && stepRowStyles.rowDragging]}>
          <View style={stepRowStyles.stepCount} {...reorderResponder.panHandlers}>
            <Text style={stepRowStyles.stepCountText}>{index + 1}</Text>
          </View>
          <View style={stepRowStyles.stepMain}>
            <TextInput
              value={description}
              onChangeText={onChange}
              placeholder="Step description"
              placeholderTextColor={colors.textMuted}
              multiline
              style={[stepRowStyles.input, stepRowStyles.stepInput]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hasDuration ? `Step time ${durationMinutes} minutes. Tap to edit` : "Set step time"}
              style={[stepRowStyles.timeButton, hasDuration && stepRowStyles.timeButtonActive]}
              onPress={onPressTime}
            >
              <Clock color={hasDuration ? colors.primary : colors.textMuted} size={14} />
              <Text style={[stepRowStyles.timeButtonText, hasDuration && stepRowStyles.timeButtonTextActive]}>
                {hasDuration ? `${durationMinutes} min` : "Set time"}
              </Text>
            </Pressable>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

function createStepRowStyles(colors: AppColors) {
  return StyleSheet.create({
    row: { flexDirection: "row", gap: 10, alignItems: "flex-start", backgroundColor: colors.surface },
    rowDragging: { opacity: 0.92 },
    stepCount: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 6,
    },
    stepCountText: { color: colors.white, fontSize: 13, fontWeight: "700" },
    stepMain: {
      flex: 1,
      gap: 8,
    },
    input: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 14,
      color: colors.text,
    },
    stepInput: { minHeight: 46, textAlignVertical: "top" },
    timeButton: {
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
    },
    timeButtonActive: {
      borderColor: colors.primary,
      backgroundColor: colors.surface,
    },
    timeButtonText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.textMuted,
    },
    timeButtonTextActive: {
      color: colors.primary,
      fontWeight: "700",
    },
  });
}

export default function CreateScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { editDishId, templateDishId, returnTo } = useLocalSearchParams<{ editDishId?: string; templateDishId?: string; returnTo?: string }>();
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [returnToPath, setReturnToPath] = useState<string | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [dishName, setDishName] = useState("");
  const [coverImageUri, setCoverImageUri] = useState("");
  const [saving, setSaving] = useState(false);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(["Ulam"]);

  const [units, setUnits] = useState<string[]>(UNITS);
  useEffect(() => {
    (async () => {
      try {
        const raw = await getSetting("create_categories");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) setCategories(parsed);
        }
        const rawUnits = await getSetting("create_units");
        if (rawUnits) {
          const parsedUnits = JSON.parse(rawUnits);
          if (Array.isArray(parsedUnits) && parsedUnits.length) setUnits(parsedUnits);
        }
      } catch (e) {
        console.warn("Failed to load create settings", e);
      }
    })();
  }, []);

  useEffect(() => {
    setSetting("create_categories", JSON.stringify(categories)).catch(() => {});
  }, [categories]);

  useEffect(() => {
    setSetting("create_units", JSON.stringify(units)).catch(() => {});
  }, [units]);
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const [categoryEditMode, setCategoryEditMode] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<string | null>(null);
  const wiggleAnim = useMemo(() => new Animated.Value(0), []);
  const [budget, setBudget] = useState("");
  const [weeklyBudget, setWeeklyBudget] = useState(DEFAULT_SETTINGS.weeklyBudget);
  const totalSpent = useMemo(() => entriesStore.get().filter((e) => e.kind === "expense").reduce((sum, e) => sum + e.amount, 0), [entriesStore.get()]);
  const [prepTime, setPrepTime] = useState("");
  const [cookTime, setCookTime] = useState("");
  const [activeTab, setActiveTab] = useState<CreateTab>("Ingredients");
  const [ingredients, setIngredients] = useState<IngredientRow[]>([
    { id: makeId(), portion: "", name: "", price: "" },
  ]);
  const [steps, setSteps] = useState<StepRow[]>([{ id: makeId(), description: "", durationMinutes: null }]);
  const [stepDurationModalVisible, setStepDurationModalVisible] = useState(false);
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [stepDurationValue, setStepDurationValue] = useState(10);
  const STEP_DURATION_PRESETS = [2, 5, 10, 15, 20, 30, 45, 60];
  const [quantityModalVisible, setQuantityModalVisible] = useState(false);
  const [editingIngredientId, setEditingIngredientId] = useState<string | null>(null);
  const [quantityAmount, setQuantityAmount] = useState("1");
  const [quantityUnit, setQuantityUnit] = useState("bunch");
  const [unitEditMode, setUnitEditMode] = useState(false);
  const [unitToDelete, setUnitToDelete] = useState<string | null>(null);
  const [measurementModalVisible, setMeasurementModalVisible] = useState(false);
  const [newMeasurementName, setNewMeasurementName] = useState("");
  const unitWiggleAnim = useMemo(() => new Animated.Value(0), []);
  const quantityAnim = useMemo(() => new Animated.Value(0), []);
  const quantityDragY = useMemo(() => new Animated.Value(0), []);
  const quantityTranslate = useMemo(
    () =>
      quantityAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [700, 0],
      }),
    [quantityAnim],
  );
  const stepDurationAnim = useMemo(() => new Animated.Value(0), []);
  const stepDurationDragY = useMemo(() => new Animated.Value(0), []);
  const stepDurationTranslate = useMemo(
    () =>
      stepDurationAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [700, 0],
      }),
    [stepDurationAnim],
  );

  const toggleCategory = (category: string) => {
    setSelectedCategories((current) =>
      current.includes(category)
        ? current.filter((item) => item !== category)
        : [...current, category],
    );
  };

  const addCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setCategories((current) => (current.includes(trimmed) ? current : [...current, trimmed]));
    setSelectedCategories((current) =>
      current.includes(trimmed) ? current : [...current, trimmed],
    );
    setNewCategoryName("");
    setCategoryModalVisible(false);
  };

  const confirmDeleteCategory = () => {
    if (!categoryToDelete) return;
    setCategories((current) => current.filter((item) => item !== categoryToDelete));
    setSelectedCategories((current) => current.filter((item) => item !== categoryToDelete));
    setCategoryToDelete(null);
  };

  const confirmDeleteUnit = () => {
    if (!unitToDelete) return;
    setUnits((current) => {
      const next = current.filter((item) => item !== unitToDelete);
      if (quantityUnit === unitToDelete) {
        setQuantityUnit(next[0] ?? "pcs");
      }
      return next;
    });
    setUnitToDelete(null);
  };

  const pickCoverFromGallery = async () => {
    try {
      const ImagePicker = await import("expo-image-picker");
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        toast.error("Allow gallery access to choose a cover photo.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        const savedUri = await persistImage(result.assets[0].uri);
        setCoverImageUri(savedUri);
      }
    } catch {
      toast.error("Gallery unavailable");
    }
  };

  const takeCoverPhoto = async () => {
    try {
      const ImagePicker = await import("expo-image-picker");
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        toast.error("Allow camera access to take a cover photo.");
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        const savedUri = await persistImage(result.assets[0].uri);
        setCoverImageUri(savedUri);
      }
    } catch {
      toast.error("Camera unavailable");
    }
  };

  useEffect(() => {
    const id = typeof templateDishId === "string" ? templateDishId : "";
    if (!id) return;
    const dish = getDishById(id);
    if (!dish) return;
    setEditingDishId(null);
    setReturnToPath(typeof returnTo === "string" ? returnTo : null);
    setDishName(dish.title ?? "");
    setCoverImageUri(dish.image ?? "");
    setSelectedCategories([dish.category || "Ulam"]);
    setBudget(dish.price ? String(dish.price) : "");
    setPrepTime(dish.prepMinutes ? String(dish.prepMinutes) : "");
    setCookTime(dish.minutes ? String(dish.minutes) : "");
    setIngredients(
      dish.ingredients.length
        ? dish.ingredients.map((i) => ({
            id: makeId(),
            portion: i.amount ?? "",
            name: i.name ?? "",
            price: i.price != null ? String(i.price) : "",
          }))
        : [{ id: makeId(), portion: "", name: "", price: "" }],
    );
    setSteps(
      dish.steps.length
        ? dish.steps.map((s) => ({
            id: makeId(),
            description: typeof s === "string" ? s : (s?.text ?? ""),
            durationMinutes:
              typeof s === "object" && s && typeof (s as any).durationMinutes === "number"
                ? Math.max(1, Math.round((s as any).durationMinutes))
                : null,
          }))
        : [{ id: makeId(), description: "", durationMinutes: null }],
    );
    router.setParams({ templateDishId: undefined } as any);
  }, [templateDishId]);

  useFocusEffect(
    useCallback(() => {
      if (!returnToPath) return undefined;
      const onBack = () => {
        router.replace(returnToPath as any);
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
      return () => sub.remove();
    }, [returnToPath]),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const settings = await loadSettings();
          if (active) setWeeklyBudget(settings.weeklyBudget);
        } catch (e) {
          console.warn("Failed to load weekly budget", e);
        }
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    const id = typeof editDishId === "string" ? editDishId : "";
    if (!id) return;
    let cancelled = false;
    setEditLoading(true);
    (async () => {
      try {
        const row = await getDish(id);
        if (!row || cancelled) return;
        setEditingDishId(row.id);
        setReturnToPath(typeof returnTo === "string" ? returnTo : null);
        setDishName(row.name ?? "");
        setCoverImageUri(row.coverUri ?? "");
        try {
          const cats = JSON.parse(row.categoriesJson || "[]");
          if (Array.isArray(cats) && cats.length) setSelectedCategories(cats.map(String));
        } catch {}
        setBudget(row.budget ?? "");
        setPrepTime(row.prepTime ?? "");
        setCookTime(row.cookTime ?? "");
        try {
          const ings = JSON.parse(row.ingredientsJson || "[]");
          if (Array.isArray(ings) && ings.length) {
            setIngredients(
              ings.map((i: any) => ({
                id: makeId(),
                portion: String(i?.portion ?? ""),
                name: String(i?.name ?? ""),
                price: i?.price != null && i?.price !== "" ? String(i.price) : "",
              })),
            );
          }
        } catch {}
        try {
          const st = JSON.parse(row.stepsJson || "[]");
          if (Array.isArray(st) && st.length) {
            setSteps(
              st.map((s: any) => {
                if (typeof s === "string") {
                  return { id: makeId(), description: s, durationMinutes: null as number | null };
                }
                const description = String(s?.text ?? s?.description ?? "");
                const durationRaw = s?.durationMinutes ?? s?.duration ?? s?.minutes;
                const durationMinutes =
                  typeof durationRaw === "number" && Number.isFinite(durationRaw) && durationRaw > 0
                    ? Math.max(1, Math.round(durationRaw))
                    : null;
                return { id: makeId(), description, durationMinutes };
              }),
            );
          }
        } catch {}
        // Clear param so normal Create tab use doesn't stay in edit mode.
        router.setParams({ editDishId: undefined, returnTo: undefined } as any);
      } catch (e) {
        console.warn("Failed to load dish for editing", e);
      } finally {
        if (!cancelled) setEditLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editDishId]);

  const handleSaveUlam = async () => {
    const name = dishName.trim();
    if (!name) {
      toast.error("Please enter a dish name before saving");
      return;
    }
    setSaving(true);
    try {
      const now = new Date();
      const payload = {
        name,
        coverUri: coverImageUri,
        categoriesJson: JSON.stringify(selectedCategories),
        budget: budget.trim(),
        prepTime: prepTime.trim(),
        cookTime: cookTime.trim(),
        ingredientsJson: JSON.stringify(
          ingredients
            .map((i) => ({
              portion: i.portion.trim(),
              name: i.name.trim(),
              price: Math.max(0, parseFloat(i.price || "0") || 0),
            }))
            .filter((i) => i.name || i.portion || i.price > 0),
        ),
        stepsJson: JSON.stringify(
          steps
            .map((s) => {
              const text = s.description.trim();
              if (!text) return null;
              const durationMinutes =
                typeof s.durationMinutes === "number" && Number.isFinite(s.durationMinutes) && s.durationMinutes > 0
                  ? Math.round(s.durationMinutes)
                  : undefined;
              return durationMinutes ? { text, durationMinutes } : { text };
            })
            .filter(Boolean),
        ),
        updatedAt: now,
      };

      if (editingDishId) {
        await updateDish(editingDishId, payload);
        const destination = returnToPath;
        setEditingDishId(null);
        setReturnToPath(null);
        toast.success("Dish updated");
        if (destination) router.replace(destination as any);
        else router.back();
      } else {
        await db.insert(dishes).values({
          id: makeId(),
          ...payload,
          createdAt: now,
        });

        if (returnToPath) {
          const destination = returnToPath;
          setReturnToPath(null);
          toast.success("Dish saved locally");
          router.replace(destination as any);
          return;
        }

        setDishName("");
        setCoverImageUri("");
        setSelectedCategories(["Ulam"]);
        setBudget("");
        setPrepTime("");
        setCookTime("");
        setIngredients([{ id: makeId(), portion: "", name: "", price: "" }]);
        setSteps([{ id: makeId(), description: "", durationMinutes: null }]);
        toast.success("Dish saved locally");
      }
    } catch (e) {
      toast.error("Could not save dish");
      console.error("Save ulam failed", e);
    } finally {
      setSaving(false);
    }
  };

  const addIngredient = () => {
    setIngredients((current) => [...current, { id: makeId(), portion: "", name: "", price: "" }]);
  };

  const updateIngredient = (id: string, field: keyof IngredientRow, value: string) => {
    setIngredients((current) =>
      current.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const deleteIngredient = (id: string) => {
    setIngredients((current) => current.filter((item) => item.id !== id));
  };

  const addStep = () => {
    setSteps((current) => [...current, { id: makeId(), description: "", durationMinutes: null }]);
  };

  const updateStep = (id: string, value: string) => {
    setSteps((current) =>
      current.map((item) => (item.id === id ? { ...item, description: value } : item)),
    );
  };

  const deleteStep = (id: string) => {
    setSteps((current) => current.filter((item) => item.id !== id));
  };

  const moveStep = (id: string, direction: -1 | 1) => {
    setSteps((current) => {
      const index = current.findIndex((item) => item.id === id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(nextIndex, 0, item);
      return next;
    });
  };

  const openStepDurationModal = (step: StepRow) => {
    setEditingStepId(step.id);
    const initial =
      typeof step.durationMinutes === "number" && step.durationMinutes > 0
        ? Math.max(1, Math.round(step.durationMinutes))
        : 10;
    setStepDurationValue(initial);
    setStepDurationModalVisible(true);
    stepDurationAnim.setValue(0);
    stepDurationDragY.setValue(0);
    Animated.timing(stepDurationAnim, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const closeStepDurationModal = () => {
    Animated.parallel([
      Animated.timing(stepDurationAnim, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(stepDurationDragY, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setStepDurationModalVisible(false);
        setEditingStepId(null);
      }
    });
  };

  const adjustStepDuration = (delta: number) => {
    setStepDurationValue((value) => Math.max(1, Math.min(999, value + delta)));
  };

  const saveStepDuration = () => {
    if (!editingStepId) {
      closeStepDurationModal();
      return;
    }
    setSteps((current) =>
      current.map((item) =>
        item.id === editingStepId ? { ...item, durationMinutes: Math.max(1, Math.round(stepDurationValue)) } : item,
      ),
    );
    closeStepDurationModal();
  };

  const clearStepDuration = () => {
    if (!editingStepId) {
      closeStepDurationModal();
      return;
    }
    setSteps((current) =>
      current.map((item) => (item.id === editingStepId ? { ...item, durationMinutes: null } : item)),
    );
    closeStepDurationModal();
  };

  const editingIngredient = ingredients.find((item) => item.id === editingIngredientId);

  const openQuantityModal = (ingredient: IngredientRow) => {
    setEditingIngredientId(ingredient.id);
    const parts = ingredient.portion.trim().split(/\s+/);
    if (parts.length >= 2) {
      setQuantityAmount(parts.slice(0, -1).join(" "));
      setQuantityUnit(parts[parts.length - 1]);
    } else if (parts.length === 1 && parts[0]) {
      setQuantityAmount(parts[0]);
    } else {
      setQuantityAmount("1");
      setQuantityUnit("bunch");
    }
    setQuantityModalVisible(true);
    quantityAnim.setValue(0);
    quantityDragY.setValue(0);
    Animated.timing(quantityAnim, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const closeQuantityModal = () => {
    Animated.parallel([
      Animated.timing(quantityAnim, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(quantityDragY, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setQuantityModalVisible(false);
    });
  };

  const setQuantity = () => {
    if (!editingIngredientId) return;
    const portion = `${quantityAmount.trim()} ${quantityUnit}`.trim();
    setIngredients((current) =>
      current.map((item) =>
        item.id === editingIngredientId ? { ...item, portion } : item,
      ),
    );
    closeQuantityModal();
  };

  const saveMeasurement = () => {
    const trimmed = newMeasurementName.trim();
    if (!trimmed) return;
    setUnits((current) => (current.includes(trimmed) ? current : [...current, trimmed]));
    setQuantityUnit(trimmed);
    setNewMeasurementName("");
    setMeasurementModalVisible(false);
  };

  useEffect(() => {
    if (!categoryEditMode) {
      wiggleAnim.stopAnimation();
      wiggleAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wiggleAnim, { toValue: 1, duration: 90, useNativeDriver: true }),
        Animated.timing(wiggleAnim, { toValue: -1, duration: 90, useNativeDriver: true }),
        Animated.timing(wiggleAnim, { toValue: 0, duration: 90, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [categoryEditMode, wiggleAnim]);

  useEffect(() => {
    if (!unitEditMode) {
      unitWiggleAnim.stopAnimation();
      unitWiggleAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(unitWiggleAnim, { toValue: 1, duration: 90, useNativeDriver: true }),
        Animated.timing(unitWiggleAnim, { toValue: -1, duration: 90, useNativeDriver: true }),
        Animated.timing(unitWiggleAnim, { toValue: 0, duration: 90, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [unitEditMode, unitWiggleAnim]);

  const adjustQuantity = (delta: number) => {
    const raw = quantityAmount.trim();
    const fraction = raw.match(/^(\d+)\/(\d+)$/);
    if (fraction) {
      const numerator = parseInt(fraction[1], 10);
      const denominator = parseInt(fraction[2], 10);
      const value = numerator / denominator + delta;
      setQuantityAmount(value <= 0 ? "1" : String(Number(value.toFixed(2))));
      return;
    }
    const numeric = Number(raw);
    if (!Number.isNaN(numeric)) {
      const next = numeric + delta;
      setQuantityAmount(next <= 0 ? "1" : String(next));
      return;
    }
    setQuantityAmount("1");
  };

  const quantityPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          gestureState.dy > 6 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dy > 0) quantityDragY.setValue(gestureState.dy);
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 120 || gestureState.vy > 1.2) {
            Animated.timing(quantityDragY, {
              toValue: 700,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              quantityDragY.setValue(0);
              setQuantityModalVisible(false);
            });
            return;
          }
          Animated.spring(quantityDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(quantityDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [quantityDragY],
  );

  const stepDurationPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          gestureState.dy > 6 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dy > 0) stepDurationDragY.setValue(gestureState.dy);
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 120 || gestureState.vy > 1.2) {
            Animated.timing(stepDurationDragY, {
              toValue: 700,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              stepDurationDragY.setValue(0);
              stepDurationAnim.setValue(0);
              setStepDurationModalVisible(false);
              setEditingStepId(null);
            });
            return;
          }
          Animated.spring(stepDurationDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(stepDurationDragY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        },
      }),
    [stepDurationAnim, stepDurationDragY],
  );

  const canSave = useMemo(() => {
    const hasName = dishName.trim().length > 0;
    const hasBudget = budget.trim().length > 0;
    const hasPrepTime = prepTime.trim().length > 0;
    const hasCookTime = cookTime.trim().length > 0;
    const hasIngredient = ingredients.some((i) => i.name.trim().length > 0);
    const hasStep = steps.some((s) => s.description.trim().length > 0);
    return hasName && hasBudget && hasPrepTime && hasCookTime && hasIngredient && hasStep;
  }, [dishName, budget, prepTime, cookTime, ingredients, steps]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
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

        {editLoading ? (
          <View style={{ gap: 14, marginTop: 8 }}>
            <Skeleton width="55%" height={28} />
            <Skeleton height={220} radius={20} />
            <Skeleton height={56} radius={14} />
            <Skeleton height={140} radius={20} />
            <Skeleton height={140} radius={20} />
          </View>
        ) : (
          <>
        <Text style={styles.pageTitle}>Add Family Recipe</Text>

        <View style={styles.photoCard}>
          <Image source={coverImageUri ? { uri: coverImageUri } : DISH_PLACEHOLDER} style={styles.coverPreview} contentFit="cover" />
          <Text style={styles.photoTitle}>Dish Cover Photo</Text>
          <Text style={styles.photoSubtitle}>
            Capture with camera or choose from your gallery
          </Text>
          <View style={styles.photoActions}>
            <Pressable accessibilityRole="button" style={styles.photoButton} onPress={takeCoverPhoto}>
              <Camera color={colors.white} size={16} />
              <Text style={styles.photoButtonText}>Take Photo</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.photoButtonSecondary} onPress={pickCoverFromGallery}>
              <ImageIcon color={colors.primary} size={16} />
              <Text style={styles.photoButtonSecondaryText}>Gallery</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.separator} />

        <View style={styles.field}>
          <Text style={styles.label}>Dish Name</Text>
          <TextInput
            value={dishName}
            onChangeText={setDishName}
            placeholder="e.g. Chicken Adobo"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <View style={styles.categoryHeader}>
            <Text style={[styles.label, styles.categoryLabel]}>Categories</Text>
            {categoryEditMode ? (
              <Pressable onPress={() => setCategoryEditMode(false)}>
                <Text style={styles.addCategoryText}>Done</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => setCategoryModalVisible(true)}>
                <Text style={styles.addCategoryText}>+ Add Category</Text>
              </Pressable>
            )}
          </View>
          <View style={styles.categoryRow}>
            {(categoriesExpanded || categories.length <= 6
              ? categories
              : categories.slice(0, 6)
            ).map((category) => {
              const active = selectedCategories.includes(category);
              return (
                <Animated.View
                  key={category}
                  style={{
                    transform: [
                      {
                        rotate: categoryEditMode
                          ? wiggleAnim.interpolate({
                              inputRange: [-1, 1],
                              outputRange: ["-2deg", "2deg"],
                            })
                          : "0deg",
                      },
                    ],
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    onLongPress={() => setCategoryEditMode(true)}
                    onPress={() => {
                      if (!categoryEditMode) toggleCategory(category);
                    }}
                    style={[styles.categoryChip, active && styles.categoryChipActive]}
                  >
                    <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]}>
                      {category}
                    </Text>
                    {categoryEditMode ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${category}`}
                        style={styles.categoryDeleteButton}
                        onPress={() => setCategoryToDelete(category)}
                      >
                        <X color={colors.white} size={10} strokeWidth={3} />
                      </Pressable>
                    ) : null}
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
          {categories.length > 6 ? (
            <Pressable onPress={() => setCategoriesExpanded((value) => !value)}>
              <Text style={styles.collapseText}>
                {categoriesExpanded ? "Show less" : `Show all (${categories.length})`}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.separator} />

        <View style={styles.field}>
          <Text style={styles.label}>Est. Budget</Text>
          <TextInput
            value={budget}
            onChangeText={setBudget}
            placeholder="₱0"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            style={styles.input}
          />
        </View>

        <View style={styles.timeRow}>
          <View style={styles.timeField}>
            <Text style={styles.label}>Prep Time</Text>
            <TextInput
              value={prepTime}
              onChangeText={setPrepTime}
              placeholder="(min)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
          <View style={styles.timeField}>
            <Text style={styles.label}>Cook Time</Text>
            <TextInput
              value={cookTime}
              onChangeText={setCookTime}
              placeholder="(min)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.separator} />

        <View style={styles.tabRow}>
          {(["Ingredients", "Cooking Steps"] as CreateTab[]).map((tab) => {
            const active = tab === activeTab;
            return (
              <Pressable
                key={tab}
                accessibilityRole="button"
                onPress={() => setActiveTab(tab)}
                style={[styles.tabButton, active && styles.tabButtonActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab}</Text>
              </Pressable>
            );
          })}
        </View>

        {activeTab === "Ingredients" ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Ingredients</Text>
              <Pressable onPress={addIngredient}>
                <Text style={styles.addAction}>+ Add Item</Text>
              </Pressable>
            </View>
            {ingredients.length === 0 ? (
              <Pressable style={styles.emptyState} onPress={addIngredient}>
                <Text style={styles.emptyStateText}>Add Ingredient</Text>
              </Pressable>
            ) : (
              ingredients.map((ingredient) => (
                <SwipeToDelete key={ingredient.id} onDelete={() => deleteIngredient(ingredient.id)}>
                  <View style={[styles.ingredientRow, styles.rowNoMargin]}>
                    <Pressable
                      accessibilityRole="button"
                      style={[styles.input, styles.portionInput, styles.portionButton]}
                      onPress={() => openQuantityModal(ingredient)}
                    >
                      <Text
                        style={[
                          styles.portionButtonText,
                          !ingredient.portion && styles.portionPlaceholder,
                        ]}
                      >
                        {ingredient.portion || "Portion"}
                      </Text>
                    </Pressable>
                    <TextInput
                      value={ingredient.name}
                      onChangeText={(value) => updateIngredient(ingredient.id, "name", value)}
                      placeholder="Ingredient name"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.input, styles.nameInput]}
                    />
                    <TextInput
                      value={ingredient.price}
                      onChangeText={(value) => updateIngredient(ingredient.id, "price", value.replace(/[^0-9.]/g, ""))}
                      placeholder="₱"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="decimal-pad"
                      style={[styles.input, styles.priceInput]}
                    />
                  </View>
                </SwipeToDelete>
              ))
            )}
          </View>
        ) : (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Cooking Steps</Text>
              <Pressable onPress={addStep}>
                <Text style={styles.addAction}>+ Add Step</Text>
              </Pressable>
            </View>
            {steps.length === 0 ? (
              <Pressable style={styles.emptyState} onPress={addStep}>
                <Text style={styles.emptyStateText}>Add Steps</Text>
              </Pressable>
            ) : (
              steps.map((step, index) => (
                <StepRowItem
                  key={step.id}
                  index={index}
                  description={step.description}
                  durationMinutes={step.durationMinutes}
                  onChange={(value) => updateStep(step.id, value)}
                  onDelete={() => deleteStep(step.id)}
                  onMoveUp={() => moveStep(step.id, -1)}
                  onMoveDown={() => moveStep(step.id, 1)}
                  onPressTime={() => openStepDurationModal(step)}
                />
              ))
            )}
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          style={[styles.saveButton, (!canSave || saving) && styles.saveButtonDisabled]}
          onPress={handleSaveUlam}
          disabled={saving || !canSave}
        >
          <UtensilsCrossed color={colors.white} size={18} />
          <Text style={styles.saveButtonText}>{saving ? "Saving..." : editingDishId ? "Update Ulam" : "Save Ulam"}</Text>
        </Pressable>
          </>
        )}
        </ScrollView>
      </KeyboardAvoidingView>

      {categoryModalVisible ? (
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setCategoryModalVisible(false)}
          />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Category</Text>
            <TextInput
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              placeholder="Category name"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.modalCancelButton}
                onPress={() => {
                  setNewCategoryName("");
                  setCategoryModalVisible(false);
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.modalAddButton}
                onPress={addCategory}
              >
                <Text style={styles.modalAddText}>Add</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {stepDurationModalVisible ? (
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeStepDurationModal} />
          <Animated.View
            style={[
              styles.quantitySheet,
              styles.stepDurationSheet,
              { transform: [{ translateY: stepDurationTranslate }, { translateY: stepDurationDragY }] },
            ]}
          >
            <View style={styles.dragHandleArea} {...stepDurationPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>

            <View style={styles.quantityHeader} {...stepDurationPanResponder.panHandlers}>
              <View style={styles.quantityHeaderText}>
                <Text style={styles.modalTitle}>Set Step Duration</Text>
                <Text style={styles.quantityDescription}>Choose how long this step takes.</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close step duration modal"
                style={styles.closeButton}
                onPress={closeStepDurationModal}
              >
                <X color={colors.text} size={20} />
              </Pressable>
            </View>

            <View style={styles.durationCounterRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease duration"
                style={styles.durationStepperButton}
                onPress={() => adjustStepDuration(-1)}
              >
                <Minus color={colors.primary} size={20} />
              </Pressable>
              <View style={styles.durationValueWrap}>
                <Text style={styles.durationValueText}>{stepDurationValue} min</Text>
                <Text style={styles.durationValueHint}>Step timer</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase duration"
                style={styles.durationStepperButton}
                onPress={() => adjustStepDuration(1)}
              >
                <Plus color={colors.primary} size={20} />
              </Pressable>
            </View>

            <Text style={styles.durationPresetsLabel}>Quick presets</Text>
            <View style={styles.durationPresetsWrap}>
              {STEP_DURATION_PRESETS.map((preset) => {
                const active = preset === stepDurationValue;
                const label = preset === 2 ? "2 min" : preset === 5 ? "5 mins" : String(preset);
                return (
                  <Pressable
                    key={preset}
                    accessibilityRole="button"
                    accessibilityLabel={`Set ${preset} minutes`}
                    style={[styles.durationPresetPill, active && styles.durationPresetPillActive]}
                    onPress={() => setStepDurationValue(preset)}
                  >
                    <Text style={[styles.durationPresetText, active && styles.durationPresetTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.stepDurationActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Set step time"
                style={styles.stepDurationConfirmButton}
                onPress={saveStepDuration}
              >
                <View style={styles.primaryButtonInner}>
                  <Check color={colors.white} size={18} />
                  <Text style={styles.modalAddText}>Set Step Time</Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear step time"
                style={styles.clearDurationButton}
                onPress={clearStepDuration}
              >
                <Text style={styles.clearDurationText}>Clear time</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      ) : null}

      {quantityModalVisible ? (
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={closeQuantityModal} />
          <Animated.View
            style={[
              styles.quantitySheet,
              { transform: [{ translateY: quantityTranslate }, { translateY: quantityDragY }] },
            ]}
          >
            <View style={styles.dragHandleArea} {...quantityPanResponder.panHandlers}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.quantityHeader}>
              <View style={styles.quantityHeaderText}>
                <Text style={styles.modalTitle}>Edit Quantity</Text>
                <Text style={styles.quantityDescription}>
                  For <Text style={styles.quantityIngredientName}>{editingIngredient?.name || "Ingredient"}</Text>
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close quantity modal"
                style={styles.closeButton}
                onPress={closeQuantityModal}
              >
                <X color={colors.text} size={20} />
              </Pressable>
            </View>

            <View style={styles.amountCard}>
              <View style={styles.amountLeft}>
                <TextInput
                  value={quantityAmount}
                  onChangeText={setQuantityAmount}
                  style={styles.amountInput}
                  placeholder="1"
                  placeholderTextColor={colors.textMuted}
                  maxLength={5}
                />
                <Text style={styles.amountUnit}>{quantityUnit}</Text>
              </View>
              <View style={styles.counter}>
                <Pressable
                  accessibilityRole="button"
                  style={styles.counterButton}
                  onPress={() => adjustQuantity(-1)}
                >
                  <Minus color={colors.primary} size={16} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  style={styles.counterButton}
                  onPress={() => adjustQuantity(1)}
                >
                  <Plus color={colors.primary} size={16} />
                </Pressable>
              </View>
            </View>

            <Text style={styles.sectionLabel}>Quick Amount</Text>
            <View style={styles.chipRow}>
              {QUICK_AMOUNTS.map((amount) => {
                const active = quantityAmount === amount;
                return (
                  <Pressable
                    key={amount}
                    style={[styles.choiceChip, active && styles.choiceChipActive]}
                    onPress={() => setQuantityAmount(amount)}
                  >
                    <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                      {amount}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.unitHeader}>
              <Text style={styles.sectionLabel}>Unit</Text>
              {unitEditMode ? (
                <Pressable onPress={() => setUnitEditMode(false)}>
                  <Text style={styles.addCategoryText}>Done</Text>
                </Pressable>
              ) : (
                <Pressable accessibilityRole="button" onPress={() => setMeasurementModalVisible(true)}>
                  <Text style={styles.addCategoryText}>+ Add Measurement</Text>
                </Pressable>
              )}
            </View>
            <View style={styles.chipRow}>
              {units.map((unit) => {
                const active = quantityUnit === unit;
                return (
                  <Animated.View
                    key={unit}
                    style={{
                      transform: [
                        {
                          rotate: unitEditMode
                            ? unitWiggleAnim.interpolate({
                                inputRange: [-1, 1],
                                outputRange: ["-2deg", "2deg"],
                              })
                            : "0deg",
                        },
                      ],
                    }}
                  >
                    <Pressable
                      style={[styles.choiceChip, active && styles.choiceChipActive]}
                      onLongPress={() => setUnitEditMode(true)}
                      onPress={() => {
                        if (!unitEditMode) setQuantityUnit(unit);
                      }}
                    >
                      <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                        {unit}
                      </Text>
                      {unitEditMode ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Delete ${unit}`}
                          style={styles.categoryDeleteButton}
                          onPress={() => setUnitToDelete(unit)}
                        >
                          <X color={colors.white} size={10} strokeWidth={3} />
                        </Pressable>
                      ) : null}
                    </Pressable>
                  </Animated.View>
                );
              })}
            </View>

            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.modalCancelButton}
                onPress={closeQuantityModal}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.modalAddButton} onPress={setQuantity}>
                <Text style={styles.modalAddText}>Set Quantity</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      ) : null}

      {measurementModalVisible ? (
        <KeyboardAvoidingView
          style={styles.sheetOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              setNewMeasurementName("");
              setMeasurementModalVisible(false);
            }}
          />
          <View style={styles.measurementSheet}>
            <Text style={styles.modalTitle}>Add Measurement</Text>
            <TextInput
              value={newMeasurementName}
              onChangeText={setNewMeasurementName}
              placeholder="Measurement name"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.modalCancelButton}
                onPress={() => {
                  setNewMeasurementName("");
                  setMeasurementModalVisible(false);
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.modalAddButton}
                onPress={saveMeasurement}
              >
                <Text style={styles.modalAddText}>Save Measurement</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      ) : null}

      {categoryToDelete ? (
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setCategoryToDelete(null)} />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Category</Text>
            <Text style={styles.confirmText}>
              Are you sure you want to delete "{categoryToDelete}"?
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.modalCancelButton}
                onPress={() => setCategoryToDelete(null)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.deleteConfirmButton}
                onPress={confirmDeleteCategory}
              >
                <Text style={styles.modalAddText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {unitToDelete ? (
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setUnitToDelete(null)} />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Unit</Text>
            <Text style={styles.confirmText}>
              Are you sure you want to delete "{unitToDelete}"?
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.modalCancelButton}
                onPress={() => setUnitToDelete(null)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.deleteConfirmButton}
                onPress={confirmDeleteUnit}
              >
                <Text style={styles.modalAddText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
  pageTitle: { fontSize: 28, fontWeight: "800", color: colors.text, marginBottom: 16 },
  photoCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 20,
    alignItems: "center",
    marginBottom: 18,
  },
  coverPreview: {
    width: "100%",
    height: 180,
    borderRadius: 12,
    marginBottom: 14,
    backgroundColor: colors.border,
  },
  cameraIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#E6F2F2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  photoTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  photoSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 14,
  },
  photoActions: { flexDirection: "row", gap: 10 },
  photoButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  photoButtonText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  photoButtonSecondary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  photoButtonSecondaryText: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  field: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 8 },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.text,
  },
  categoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  categoryLabel: { marginBottom: 0 },
  addCategoryText: { fontSize: 14, fontWeight: "700", color: colors.primary },
  categoryRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  collapseText: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: "600",
    color: colors.primary,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    position: "relative",
    overflow: "visible",
  },
  categoryDeleteButton: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  categoryChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  categoryChipText: { fontSize: 13, fontWeight: "600", color: colors.text },
  categoryChipTextActive: { color: colors.white },
  timeRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
  timeField: { flex: 1 },
  tabRow: { flexDirection: "row", gap: 10, marginBottom: 14 },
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
  tabButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: 14, fontWeight: "700", color: colors.text },
  tabTextActive: { color: colors.white },
  section: { marginBottom: 20 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  addAction: { fontSize: 14, fontWeight: "700", color: colors.primary },
  emptyState: {
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
    borderRadius: 12,
    paddingVertical: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  emptyStateText: { fontSize: 14, fontWeight: "600", color: colors.textMuted },
  ingredientRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
    backgroundColor: colors.surface,
  },
  rowNoMargin: { marginBottom: 0 },
  portionInput: { flex: 0.9 },
  nameInput: { flex: 1.4 },
  priceInput: { flex: 0.7, textAlign: "center" },
  saveButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveButtonDisabled: {
    opacity: 0.45,
  },
  saveButtonText: { color: colors.white, fontSize: 16, fontWeight: "700" },
  separator: { height: 1, backgroundColor: colors.border, marginVertical: 18 },
  portionButton: {
    justifyContent: "center",
    backgroundColor: "#E6F2F2",
    borderColor: "#BFDCDD",
  },
  portionButtonText: { fontSize: 14, color: colors.primary, fontWeight: "700" },
  portionPlaceholder: { color: colors.primary, fontWeight: "600" },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    padding: 20,
    zIndex: 1000,
  },
  sheetOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "flex-end",
    zIndex: 1000,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 20,
    gap: 14,
  },
  modalTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  modalCancelButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCancelText: { fontSize: 15, fontWeight: "700", color: colors.text },
  modalAddButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  modalAddText: { fontSize: 15, fontWeight: "700", color: colors.white },
  stepDurationSheet: {
    gap: 14,
    paddingBottom: 24,
  },
  stepDurationActions: {
    gap: 10,
    marginTop: 4,
  },
  durationCounterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
  },
  durationStepperButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  durationValueWrap: {
    flex: 1,
    alignItems: "center",
  },
  durationValueText: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
  },
  durationValueHint: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
  },
  durationPresetsLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
    marginBottom: -4,
  },
  durationPresetsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  durationPresetPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  durationPresetPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  durationPresetText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  durationPresetTextActive: {
    color: colors.white,
  },
  stepDurationConfirmButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  clearDurationButton: {
    alignSelf: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  clearDurationText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textMuted,
    textDecorationLine: "underline",
  },
  confirmText: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  deleteConfirmButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  measurementSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 24,
    gap: 14,
  },
  quantitySheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
    maxHeight: "88%",
  },
  dragHandleArea: { alignItems: "center", paddingVertical: 8, marginBottom: 4 },
  dragHandle: { width: 44, height: 5, borderRadius: 999, backgroundColor: colors.border },
  quantityHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 16,
  },
  quantityHeaderText: { flex: 1 },
  quantityDescription: { fontSize: 14, color: colors.textMuted, marginTop: 4 },
  quantityIngredientName: { fontWeight: "700", color: colors.text },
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
  amountCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  amountLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  amountInput: {
    minWidth: 56,
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  amountUnit: { fontSize: 16, fontWeight: "600", color: colors.textMuted },
  counter: { flexDirection: "row", gap: 8 },
  counterButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 10,
    marginTop: 4,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  choiceChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    position: "relative",
    overflow: "visible",
  },
  choiceChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  choiceChipText: { fontSize: 13, fontWeight: "600", color: colors.text },
  choiceChipTextActive: { color: colors.white },
  unitHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
}
