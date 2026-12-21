import Constants from "expo-constants";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import {
  BellRing,
  ChefHat,
  Check,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  GitBranch,
  HeartPulse,
  Minus,
  Monitor,
  Moon,
  Pencil,
  PlayCircle,
  Plus,
  RotateCcw,
  Sun,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react-native";
import { toast } from "sonner-native";
import { syncMissingIngredientsForPlannedMeals } from "@/features/pantry/pantryActions";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Animated,
  DeviceEventEmitter,
  Easing,
  Linking,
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

import { type AppColors } from "@/constants/colors";
import {
  listBudgetChanges,
  listBudgetEntries,
  listCustomCategories,
  listDishes,
  listPalengkeItems,
  listPlannedMeals,
  listStockItems,
  replaceBudgetChanges,
  replaceBudgetEntries,
  replaceCustomCategories,
  replaceDishes,
  replacePalengkeItems,
  replacePlannedMeals,
  replaceStockItems,
} from "@/db/repo";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type AppSettings,
  type ThemeMode,
} from "@/features/settings/settingsStore";
import { useTheme } from "@/theme/ThemeProvider";
import { Skeleton } from "@/components/Skeleton";

const GITHUB_REPO = "https://github.com/notLansDEV/MAU";
const GITHUB_RELEASES = `${GITHUB_REPO}/releases`;

type GithubRelease = {
  tag: string;
  name: string;
  date: string;
  body: string;
};

const FALLBACK_RELEASES: GithubRelease[] = [
  {
    tag: "v1.0.0",
    name: "Local-first kusina",
    date: "2026-12-01T00:00:00.000Z",
    body:
      "• Offline-first dish library, pantry, palengke and budget tracking\n" +
      "• Weekly meal plan with 7-day grid\n" +
      "• Custom dish creator with cover photos\n" +
      "• Local SQLite storage — no login required",
  },
];

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: "system", label: "System", icon: Monitor },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
];

function formatAmount(value: number) {
  return value.toLocaleString("en-US");
}

function formatShortDate(iso: string | null) {
  if (!iso) return "No backup yet";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "No backup yet";
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

function Radio({ checked }: { checked: boolean }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={[styles.radio, checked && styles.radioActive]}>
      {checked ? <View style={styles.radioDot} /> : null}
    </View>
  );
}

function SectionTitle({ children, danger }: { children: ReactNode; danger?: boolean }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Text style={[styles.sectionTitle, danger && styles.sectionTitleDanger]}>
      {children}
    </Text>
  );
}

function RadioRow({
  title,
  description,
  checked,
  onPress,
}: {
  title: string;
  description: string;
  checked: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked }}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={onPress}
    >
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDescription}>{description}</Text>
      </View>
      <Radio checked={checked} />
    </Pressable>
  );
}

function Counter({
  value,
  onDecrease,
  onIncrease,
  prefix,
  suffix,
  decreaseDisabled,
  increaseDisabled,
}: {
  value: number;
  onDecrease: () => void;
  onIncrease: () => void;
  prefix?: string;
  suffix?: string;
  decreaseDisabled?: boolean;
  increaseDisabled?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.counter}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Decrease"
        disabled={decreaseDisabled}
        style={[styles.counterButton, decreaseDisabled && styles.counterButtonDisabled]}
        onPress={onDecrease}
        hitSlop={6}
      >
        <Minus color={colors.primary} size={16} />
      </Pressable>
      <Text style={styles.counterValue}>
        {prefix}
        {formatAmount(value)}
        {suffix}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Increase"
        disabled={increaseDisabled}
        style={[styles.counterButton, increaseDisabled && styles.counterButtonDisabled]}
        onPress={onIncrease}
        hitSlop={6}
      >
        <Plus color={colors.primary} size={16} />
      </Pressable>
    </View>
  );
}

function BottomSheet({
  visible,
  onClose,
  children,
  bottomInset,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  bottomInset: number;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const anim = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const animTranslate = useMemo(
    () => anim.interpolate({ inputRange: [0, 1], outputRange: [620, 0] }),
    [anim],
  );

  useEffect(() => {
    if (!visible) return;
    anim.setValue(0);
    dragY.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, anim, dragY]);

  const close = useCallback(() => {
    Animated.parallel([
      Animated.timing(anim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(dragY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) onClose();
    });
  }, [anim, dragY, onClose]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 2,
        onPanResponderMove: (_, gesture) => {
          if (gesture.dy > 0) dragY.setValue(gesture.dy);
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 120 || gesture.vy > 1.2) {
            close();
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
        onPanResponderTerminationRequest: () => false,
      }),
    [close, dragY],
  );

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={close}>
      <View style={styles.modalOverlay}>
        <Pressable style={styles.backdrop} onPress={close} />
        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: Math.max(bottomInset, 16),
              transform: [
                { translateY: animTranslate },
                { translateY: dragY },
              ],
            },
          ]}
        >
          <View style={styles.dragHandleArea} {...panResponder.panHandlers}>
            <View style={styles.dragHandle} />
          </View>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { colors, themeMode, setThemeMode, autoRotate, setAutoRotate } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const hydrated = useRef(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const initialLoadDone = useRef(false);

  const [budgetSheetVisible, setBudgetSheetVisible] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(
    String(DEFAULT_SETTINGS.weeklyBudget),
  );
  const [editingBudget, setEditingBudget] = useState(false);

  const [renameVisible, setRenameVisible] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [confirm, setConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    requireWord?: string;
    onConfirm: () => void | Promise<void>;
  } | null>(null);
  const [confirmInput, setConfirmInput] = useState("");

  const [changelogVisible, setChangelogVisible] = useState(false);
  const [releases, setReleases] = useState<GithubRelease[]>(FALLBACK_RELEASES);
  const [releasesLoading, setReleasesLoading] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [testingSound, setTestingSound] = useState<"timer" | "notification" | null>(null);
  const testPlayerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);

  useEffect(() => {
    return () => {
      try {
        testPlayerRef.current?.remove();
      } catch {
        // ignore
      }
      testPlayerRef.current = null;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const loaded = await loadSettings();
          if (cancelled) return;
          setSettings(loaded);
          hydrated.current = true;
        } finally {
          if (!cancelled && !initialLoadDone.current) {
            initialLoadDone.current = true;
            setInitialLoading(false);
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  useEffect(() => {
    if (!hydrated.current) return;
    void saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!changelogVisible) return;
    let cancelled = false;
    ;(async () => {
      try {
        setReleasesLoading(true);
        const response = await fetch(
          "https://api.github.com/repos/notLansDEV/MAU/releases?per_page=10",
          { headers: { Accept: "application/vnd.github+json" } },
        );
        if (!response.ok) return;
        const data = (await response.json()) as Array<Record<string, unknown>>;
        if (cancelled || !Array.isArray(data) || data.length === 0) return;
        setReleases(
          data.map((item) => ({
            tag: String(item.tag_name ?? "release"),
            name: String(item.name ?? ""),
            date: String(item.published_at ?? ""),
            body: String(item.body ?? ""),
          })) as GithubRelease[]
        );
      } catch {
        // Offline — keep the bundled changelog.
      } finally {
        if (!cancelled) setReleasesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [changelogVisible]);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const openBudgetSheet = () => {
    setBudgetDraft(String(settings.weeklyBudget));
    setEditingBudget(false);
    setBudgetSheetVisible(true);
  };

  const parsedBudget = Math.max(
    0,
    parseInt(budgetDraft.replace(/[^0-9]/g, ""), 10) || 0,
  );

  const saveBudget = () => {
    update("weeklyBudget", parsedBudget);
    setBudgetSheetVisible(false);
  };

  const openRename = () => {
    setNameDraft(settings.kusinaName);
    setRenameVisible(true);
  };

  const saveName = () => {
    const next = nameDraft.trim();
    if (next) update("kusinaName", next);
    setRenameVisible(false);
  };

  const toggleAllergy = (option: string) => {
    setSettings((prev) => {
      const has = prev.allergies.includes(option);
      return {
        ...prev,
        allergies: has
          ? prev.allergies.filter((item) => item !== option)
          : [...prev.allergies, option],
      };
    });
  };

  const toDate = (value: any) => {
    const d = value ? new Date(value) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  };

  const buildBackupPayload = async () => {
    const now = new Date();
    const [
      dishesRows,
      stockRows,
      palengkeRows,
      budgetRows,
      budgetChangeRows,
      plannedRows,
      customCategoryRows,
    ] = await Promise.all([
      listDishes(),
      listStockItems(),
      listPalengkeItems(),
      listBudgetEntries(),
      listBudgetChanges(),
      listPlannedMeals(),
      listCustomCategories(),
    ]);
    return {
      app: "MAU",
      version: Constants.expoConfig?.version ?? "1.0.0",
      createdAt: now.toISOString(),
      includeCoverPhotos: settings.includeCoverPhotos,
      settings,
      data: {
        dishes: dishesRows,
        stockItems: stockRows,
        palengkeItems: palengkeRows,
        budgetEntries: budgetRows,
        budgetChanges: budgetChangeRows,
        plannedMeals: plannedRows,
        customCategories: customCategoryRows,
      },
    };
  };

  const handleBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const payload = await buildBackupPayload();
      const json = JSON.stringify(payload);
      const now = new Date();
      const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, "-");
      const fileName = `mau-backup-${stamp}.json`;

      // Always keep a local copy for quick in-app recovery.
      const directory = FileSystem.documentDirectory;
      if (directory) {
        await FileSystem.writeAsStringAsync(`${directory}mau-kusina-bundle.json`, json);
      }

      let exported = false;
      if (Platform.OS === "android") {
        const permissions =
          await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (permissions.granted) {
          const uri = await FileSystem.StorageAccessFramework.createFileAsync(
            permissions.directoryUri,
            fileName,
            "application/json",
          );
          await FileSystem.writeAsStringAsync(uri, json);
          exported = true;
        }
      } else {
        // iOS/other: write a dated copy to the documents directory (visible in Files when sharing is enabled).
        if (directory) {
          await FileSystem.writeAsStringAsync(`${directory}${fileName}`, json);
          exported = true;
        }
      }

      const sizeMb = Math.max(0.1, Math.round((json.length / (1024 * 1024)) * 10) / 10);
      const next: AppSettings = {
        ...settings,
        lastBackupAt: now.toISOString(),
        backupSizeMb: sizeMb,
      };
      setSettings(next);
      await saveSettings(next);
      toast.success(
        exported
          ? `Backup exported (${sizeMb.toFixed(1)} MB)`
          : `Backup saved locally (${sizeMb.toFixed(1)} MB)`,
      );
    } catch {
      toast.error("Backup failed");
    } finally {
      setBackupBusy(false);
    }
  };

  const applyBackupData = async (parsed: { settings?: Partial<AppSettings>; data?: any }) => {
    if (!parsed || typeof parsed !== "object" || !parsed.settings) {
      throw new Error("Invalid bundle");
    }
    const restored = { ...DEFAULT_SETTINGS, ...parsed.settings };
    setSettings(restored);
    await saveSettings(restored);
    setThemeMode(restored.themeMode);
    setAutoRotate(restored.autoRotate);

    const data = parsed.data ?? {};
    if (Array.isArray(data.dishes)) {
      await replaceDishes(
        data.dishes.map((r: any) => ({
          ...r,
          createdAt: toDate(r.createdAt),
          updatedAt: toDate(r.updatedAt),
        })),
      );
    }
    if (Array.isArray(data.stockItems)) {
      await replaceStockItems(
        data.stockItems.map((r: any) => ({
          ...r,
          createdAt: toDate(r.createdAt),
          updatedAt: toDate(r.updatedAt),
        })),
      );
    }
    if (Array.isArray(data.palengkeItems)) {
      await replacePalengkeItems(
        data.palengkeItems.map((r: any) => ({
          ...r,
          createdAt: toDate(r.createdAt),
          updatedAt: toDate(r.updatedAt),
        })),
      );
    }
    if (Array.isArray(data.budgetEntries)) {
      await replaceBudgetEntries(
        data.budgetEntries.map((r: any) => ({ ...r, createdAt: toDate(r.createdAt) })),
      );
    }
    if (Array.isArray(data.budgetChanges)) {
      await replaceBudgetChanges(
        data.budgetChanges.map((r: any) => ({ ...r, createdAt: toDate(r.createdAt) })),
      );
    }
    if (Array.isArray(data.plannedMeals)) {
      await replacePlannedMeals(
        data.plannedMeals.map((r: any) => ({
          ...r,
          createdAt: toDate(r.createdAt),
          updatedAt: toDate(r.updatedAt),
        })),
      );
    }
    if (Array.isArray(data.customCategories)) {
      await replaceCustomCategories(
        data.customCategories.map((r: any) => ({ ...r, createdAt: toDate(r.createdAt) })),
      );
    }
  };

  const readUriAsString = async (uri: string) => {
    try {
      return await FileSystem.readAsStringAsync(uri);
    } catch {
      // Fallback for content:// or provider URIs.
      const res = await fetch(uri);
      if (!res.ok) throw new Error(`Could not read file (${res.status})`);
      return await res.text();
    }
  };

  const restoreFromPickedFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/json", "text/json", "text/plain", "application/octet-stream", "*/*"],
        copyToCacheDirectory: false,
        multiple: false,
      });
      const canceled = (result as any).canceled ?? (result as any).type === "cancel";
      if (canceled) return;

      const asset = (result as any).assets?.[0] ?? ((result as any).uri ? (result as any) : null);
      const uri = asset?.uri as string | undefined;
      if (!uri) {
        toast.error("No file selected");
        return;
      }

      const raw = await readUriAsString(uri);
      const cleaned = raw.replace(/^\uFEFF/, "").trim();
      const parsed = JSON.parse(cleaned) as {
        app?: string;
        settings?: Partial<AppSettings>;
        data?: any;
      };

      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid backup file format");
      }
      if (parsed.app && parsed.app !== "MAU") {
        throw new Error("This file is not a MAU backup");
      }
      if (!parsed.settings && !parsed.data) {
        throw new Error("Backup file is missing data");
      }

      await applyBackupData(parsed);

      // Refresh the local fallback copy.
      const directory = FileSystem.documentDirectory;
      if (directory) {
        await FileSystem.writeAsStringAsync(`${directory}mau-kusina-bundle.json`, cleaned);
      }

      toast.success("Backup restored successfully");
    } catch (e) {
      console.warn("Restore failed", e);
      const message = e instanceof Error ? e.message : "Unknown error";
      toast.error(`Restore failed: ${message}`);
    }
  };

  const handleRestore = () => {
    setConfirm({
      title: "Restore Backup",
      message:
        "Pick a MAU backup file (.json) to restore. This will replace your current settings and app data.",
      confirmLabel: "Choose File",
      onConfirm: () => {
        setConfirm(null);
        void restoreFromPickedFile();
      },
    });
  };

  const clearWeeklyPlan = () => {
    setConfirmInput("");
    setConfirm({
      title: "Clear Weekly Plan",
      message: "Remove all scheduled meals for this week?",
      confirmLabel: "Clear",
      destructive: true,
      requireWord: "Clear",
      onConfirm: async () => {
        setConfirm(null);
        setConfirmInput("");
        try {
          await replacePlannedMeals([]);
          toast.success("Weekly plan cleared");
        } catch {
          toast.error("Could not clear weekly plan");
        }
      },
    });
  };

  const clearPalengke = () => {
    setConfirmInput("");
    setConfirm({
      title: "Clear Palengke List",
      message: "Remove all market checklist items?",
      confirmLabel: "Clear",
      destructive: true,
      requireWord: "Clear",
      onConfirm: async () => {
        setConfirm(null);
        setConfirmInput("");
        try {
          await replacePalengkeItems([]);
          toast.success("Palengke list cleared");
        } catch {
          toast.error("Could not clear palengke list");
        }
      },
    });
  };

  const clearPantry = () => {
    setConfirmInput("");
    setConfirm({
      title: "Clear Pantry List",
      message: "Remove all pantry items?",
      confirmLabel: "Clear",
      destructive: true,
      requireWord: "Clear",
      onConfirm: async () => {
        setConfirm(null);
        setConfirmInput("");
        try {
          await replaceStockItems([]);
          toast.success("Pantry list cleared");
        } catch {
          toast.error("Could not clear pantry list");
        }
      },
    });
  };

  const showWalkthrough = async () => {
    try {
      const current = await loadSettings();
      await saveSettings({
        ...current,
        hasOnboarded: false,
      });
      DeviceEventEmitter.emit("mau:onboarding-reset");
    } catch {
      toast.error("Could not open walkthrough");
    }
  };

  const pickSound = async (kind: "timer" | "notification") => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "audio/*",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const name = asset.name?.trim() || "Custom sound";
      if (kind === "timer") {
        setSettings((prev) => ({
          ...prev,
          timerSoundUri: asset.uri,
          timerSoundName: name,
        }));
      } else {
        setSettings((prev) => ({
          ...prev,
          notificationSoundUri: asset.uri,
          notificationSoundName: name,
        }));
      }
      toast.success("Sound selected");
    } catch {
      toast.error("Could not open file picker");
    }
  };

  const stopTestSound = () => {
    try {
      testPlayerRef.current?.pause();
      testPlayerRef.current?.remove();
    } catch {
      // ignore
    }
    testPlayerRef.current = null;
    setTestingSound(null);
  };

  const clearSound = (kind: "timer" | "notification") => {
    if (testingSound === kind) stopTestSound();
    if (kind === "timer") {
      setSettings((prev) => ({ ...prev, timerSoundUri: null, timerSoundName: null }));
    } else {
      setSettings((prev) => ({
        ...prev,
        notificationSoundUri: null,
        notificationSoundName: null,
      }));
    }
  };

  const testSound = async (kind: "timer" | "notification", uri: string | null) => {
    if (testingSound === kind) {
      stopTestSound();
      return;
    }
    if (!uri) {
      toast("No custom sound selected");
      return;
    }
    try {
      stopTestSound();
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      const source =
        uri.startsWith("file://") || uri.startsWith("content://") || uri.startsWith("/")
          ? { uri }
          : uri;
      const player = createAudioPlayer(source);
      testPlayerRef.current = player;
      player.volume = 1;
      player.play();
      setTestingSound(kind);
    } catch (e) {
      console.warn("Test sound failed", e);
      stopTestSound();
      toast.error("Could not play this sound file");
    }
  };

  const version = Constants.expoConfig?.version ?? "1.0.0";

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
        <View style={styles.navTitleWrap}>
          <Text style={styles.navTitle}>Settings</Text>
          <Text style={styles.navSubtitle}>MAU configuration</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {initialLoading ? (
          <View style={{ gap: 14 }}>
            <Skeleton height={96} radius={20} />
            <Skeleton height={52} radius={16} />
            <Skeleton height={180} radius={20} />
            <Skeleton height={140} radius={20} />
            <Skeleton height={140} radius={20} />
          </View>
        ) : (
          <>
            <View style={styles.kusinaCard}>
          <View style={styles.kusinaIcon}>
            <ChefHat color={colors.white} size={26} />
          </View>
          <View style={styles.kusinaBody}>
            <Text style={styles.kusinaName} numberOfLines={1}>
              {settings.kusinaName}
            </Text>
            <Text style={styles.kusinaMeta}>
              {settings.defaultServings} pax · P
              {formatAmount(settings.weeklyBudget)}/wk · Cap P
              {formatAmount(settings.budgetCap)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit kusina name"
            style={styles.editButton}
            onPress={openRename}
          >
            <Pencil color={colors.primary} size={18} />
          </Pressable>
        </View>

        <SectionTitle>Appearance &amp; Display</SectionTitle>
        <View style={styles.card}>
          <View style={styles.blockRow}>
            <Text style={styles.rowTitle}>Theme Mode</Text>
            <View style={styles.segments}>
              {THEME_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = themeMode === option.id;
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.segment, active && styles.segmentActive]}
                    onPress={() => {
                      setThemeMode(option.id);
                      update("themeMode", option.id);
                    }}
                  >
                    <Icon
                      color={active ? colors.white : colors.textMuted}
                      size={14}
                    />
                    <Text
                      style={[styles.segmentText, active && styles.segmentTextActive]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={styles.divider} />
          <RadioRow
            title="Auto Rotate"
            description="Allow landscape when you rotate your device"
            checked={autoRotate}
            onPress={() => {
              const next = !autoRotate;
              setAutoRotate(next);
              update("autoRotate", next);
            }}
          />
        </View>

        <SectionTitle>Household &amp; Budget</SectionTitle>
        <View style={styles.card}>
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={openBudgetSheet}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Weekly Food Budget</Text>
              <Text style={styles.rowDescription}>Tap to adjust target</Text>
            </View>
            <View style={styles.rowValue}>
              <Text style={styles.rowValueText}>
                P{formatAmount(settings.weeklyBudget)}
              </Text>
              <ChevronRight color={colors.textMuted} size={18} />
            </View>
          </Pressable>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Swak sa Budget Cap</Text>
              <Text style={styles.rowDescription}>
                Max cost per suggested dish
              </Text>
            </View>
            <Counter
              value={settings.budgetCap}
              prefix="P"
              decreaseDisabled={settings.budgetCap <= 0}
              onDecrease={() =>
                update("budgetCap", Math.max(0, settings.budgetCap - 10))
              }
              onIncrease={() =>
                update("budgetCap", Math.min(5000, settings.budgetCap + 10))
              }
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Default Servings</Text>
              <Text style={styles.rowDescription}>
                Scales recipe ingredients &amp; cost
              </Text>
            </View>
            <Counter
              value={settings.defaultServings}
              suffix=" pax"
              decreaseDisabled={settings.defaultServings <= 1}
              onDecrease={() =>
                update("defaultServings", Math.max(1, settings.defaultServings - 1))
              }
              onIncrease={() =>
                update("defaultServings", Math.min(20, settings.defaultServings + 1))
              }
            />
          </View>
          <View style={styles.divider} />
          <RadioRow
            title="Budget Alert at 80%"
            description="Warn before exceeding weekly target"
            checked={settings.budgetAlert}
            onPress={() => update("budgetAlert", !settings.budgetAlert)}
          />
        </View>

        <SectionTitle>Dish Suggestion</SectionTitle>
        <View style={styles.card}>
          <RadioRow
            title="Pantry-First Matching"
            description="Suggest dishes using stock you already have"
            checked={settings.pantryFirst}
            onPress={() => update("pantryFirst", !settings.pantryFirst)}
          />
          <View style={styles.divider} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View all dishes"
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={() => router.push("/settings/all-dishes" as any)}
          >
            <View style={[styles.rowIcon, styles.rowIconCool]}>
              <ChefHat color={colors.primary} size={18} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>All Dishes</Text>
              <Text style={styles.rowDescription}>Browse, edit, or delete your saved dishes</Text>
            </View>
            <View style={styles.viewButton}>
              <Text style={styles.viewButtonText}>View</Text>
            </View>
          </Pressable>
        </View>

        <SectionTitle>Health &amp; Allergies</SectionTitle>
        <View style={styles.card}>
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={() => router.push("/settings/health-allergies")}
          >
            <View style={[styles.rowIcon, styles.rowIconWarm]}>
              <HeartPulse color={colors.tertiary} size={18} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Allergies &amp; Health Conditions</Text>
              <Text style={styles.rowDescription}>
                {settings.allergies.length > 0
                  ? `${settings.allergies.length} configured · filter dishes`
                  : "Configure allergies, health conditions filter"}
              </Text>
            </View>
            <View style={styles.viewButton}>
              <Text style={styles.viewButtonText}>View</Text>
            </View>
          </Pressable>
          <View style={styles.divider} />
          <RadioRow
            title="Strict Allergen Hide"
            description="Exclude matching dishes from all suggestions"
            checked={settings.strictAllergens}
            onPress={() => update("strictAllergens", !settings.strictAllergens)}
          />
        </View>

        <SectionTitle>Pantry &amp; Palengke</SectionTitle>
        <View style={styles.card}>
          <RadioRow
            title="Auto-deduct pantry when cooked"
            description="Keep stock counts in sync after cooking"
            checked={settings.autoDeductPantry}
            onPress={() => update("autoDeductPantry", !settings.autoDeductPantry)}
          />
          <View style={styles.divider} />
          <RadioRow
            title="Expiration alerts"
            description="Notify 2 days before ingredients expire"
            checked={settings.expiryAlerts}
            onPress={() => update("expiryAlerts", !settings.expiryAlerts)}
          />
          <View style={styles.divider} />
          <RadioRow
            title="Auto-sync missing items to Palengke"
            description="Add missing recipe ingredients automatically"
            checked={settings.autoSyncPalengke}
            onPress={() => {
              const next = !settings.autoSyncPalengke;
              update("autoSyncPalengke", next);
              if (next) {
                void (async () => {
                  try {
                    const result = await syncMissingIngredientsForPlannedMeals({ force: true });
                    if (result.added > 0) {
                      toast.success(`Synced ${result.added} missing item${result.added === 1 ? "" : "s"} to Palengke`);
                    }
                  } catch (e) {
                    console.warn("Auto-sync failed", e);
                  }
                })();
              }
            }}
          />
        </View>

        <SectionTitle>Sound &amp; Alerts</SectionTitle>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={[styles.rowIcon, styles.rowIconCool]}>
              <Timer color={colors.primary} size={18} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Cooking Timer Sound</Text>
              <Text style={styles.rowDescription}>
                Alert tone when step timer finishes
              </Text>
            </View>
            {settings.timerSoundName ? (
              <View style={styles.soundValueWrap}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={testingSound === "timer" ? "Stop cooking timer sound" : "Test cooking timer sound"}
                  style={[styles.testSoundButton, testingSound === "timer" && styles.testSoundButtonActive]}
                  onPress={() => void testSound("timer", settings.timerSoundUri)}
                >
                  <Text style={[styles.testSoundButtonText, testingSound === "timer" && styles.testSoundButtonTextActive]}>
                    {testingSound === "timer" ? "Stop" : "Test"}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Change cooking timer sound"
                  style={styles.soundNamePressable}
                  onPress={() => void pickSound("timer")}
                >
                  <Text style={styles.soundFileName} numberOfLines={1}>
                    {settings.timerSoundName}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear cooking timer sound"
                  hitSlop={8}
                  onPress={() => clearSound("timer")}
                  style={styles.clearSoundButton}
                >
                  <X color={colors.textMuted} size={14} />
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose cooking timer sound"
                style={styles.viewButton}
                onPress={() => void pickSound("timer")}
              >
                <Text style={styles.viewButtonText}>Choose</Text>
              </Pressable>
            )}
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={[styles.rowIcon, styles.rowIconWarm]}>
              <BellRing color={colors.tertiary} size={18} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Notification Sound</Text>
              <Text style={styles.rowDescription}>
                Tone for meal &amp; pantry reminders
              </Text>
            </View>
            {settings.notificationSoundName ? (
              <View style={styles.soundValueWrap}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={testingSound === "notification" ? "Stop notification sound" : "Test notification sound"}
                  style={[styles.testSoundButton, testingSound === "notification" && styles.testSoundButtonActive]}
                  onPress={() => void testSound("notification", settings.notificationSoundUri)}
                >
                  <Text style={[styles.testSoundButtonText, testingSound === "notification" && styles.testSoundButtonTextActive]}>
                    {testingSound === "notification" ? "Stop" : "Test"}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Change notification sound"
                  style={styles.soundNamePressable}
                  onPress={() => void pickSound("notification")}
                >
                  <Text style={styles.soundFileName} numberOfLines={1}>
                    {settings.notificationSoundName}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear notification sound"
                  hitSlop={8}
                  onPress={() => clearSound("notification")}
                  style={styles.clearSoundButton}
                >
                  <X color={colors.textMuted} size={14} />
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose notification sound"
                style={styles.viewButton}
                onPress={() => void pickSound("notification")}
              >
                <Text style={styles.viewButtonText}>Choose</Text>
              </Pressable>
            )}
          </View>
          <View style={styles.divider} />
          <RadioRow
            title="Vibrate on Alert"
            description="Haptic pulse for timers & reminders"
            checked={settings.vibrateOnAlert}
            onPress={() => update("vibrateOnAlert", !settings.vibrateOnAlert)}
          />
        </View>

        <SectionTitle>Offline Backup &amp; Restore</SectionTitle>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={[styles.rowIcon, styles.rowIconCool]}>
              <Database color={colors.primary} size={18} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Local Kusina Bundle</Text>
              <Text style={styles.rowDescription}>
                Last backup: {formatShortDate(settings.lastBackupAt)} · Recipe,
                Pantry {settings.includeCoverPhotos ? "& Photos" : "& Settings"}
              </Text>
            </View>
            <Text style={styles.sizeText}>
              {settings.backupSizeMb.toFixed(1)} MB
            </Text>
          </View>
          <View style={styles.divider} />
          <RadioRow
            title="Include Cover Photos"
            description="Bundle local dish & pantry images"
            checked={settings.includeCoverPhotos}
            onPress={() =>
              update("includeCoverPhotos", !settings.includeCoverPhotos)
            }
          />
          <View style={styles.divider} />
          <View style={styles.backupActions}>
            <Pressable
              accessibilityRole="button"
              style={[styles.primaryButton, backupBusy && styles.buttonDisabled]}
              onPress={handleBackup}
              disabled={backupBusy}
            >
              <Download color={colors.white} size={17} />
              <Text style={styles.primaryButtonText}>
                {backupBusy ? "Backing up..." : "Backup"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={handleRestore}
            >
              <Upload color={colors.primary} size={17} />
              <Text style={styles.secondaryButtonText}>Restore</Text>
            </Pressable>
          </View>
        </View>

        <SectionTitle>Help &amp; Guide</SectionTitle>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={[styles.rowIcon, styles.rowIconWarm]}>
              <PlayCircle color={colors.tertiary} size={18} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Show Walkthrough Again</Text>
              <Text style={styles.rowDescription}>
                Replay the quick kusina tour
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              style={styles.replayButton}
              onPress={showWalkthrough}
            >
              <RotateCcw color={colors.primary} size={14} />
              <Text style={styles.replayButtonText}>Replay</Text>
            </Pressable>
          </View>
        </View>

        <SectionTitle danger>Reset &amp; Clear Data</SectionTitle>
        <View style={[styles.card, styles.dangerCard]}>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Clear Weekly Plan</Text>
              <Text style={styles.rowDescription}>
                Removes scheduled meals this week
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              style={styles.dangerButton}
              onPress={clearWeeklyPlan}
            >
              <Trash2 color="#DC4A4A" size={14} />
              <Text style={styles.dangerButtonText}>Clear</Text>
            </Pressable>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Clear Palengke List</Text>
              <Text style={styles.rowDescription}>
                Remove all market checklist items
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              style={styles.dangerButton}
              onPress={clearPalengke}
            >
              <Trash2 color="#DC4A4A" size={14} />
              <Text style={styles.dangerButtonText}>Clear</Text>
            </Pressable>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Clear Pantry List</Text>
              <Text style={styles.rowDescription}>
                Remove all pantry items
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              style={styles.dangerButton}
              onPress={clearPantry}
            >
              <Trash2 color="#DC4A4A" size={14} />
              <Text style={styles.dangerButtonText}>Clear</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.footer}>
          <Image
            source={require("../../../../assets/images/icon.png")}
            style={styles.footerLogo}
            contentFit="contain"
          />
          <Text style={styles.footerBrand}>MAU - Mau, Ano Ulam?</Text>
          <Pressable onPress={() => void Linking.openURL(GITHUB_REPO)}>
            <Text style={styles.footerVersion}>v{version} · GitHub</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={styles.changelogButton}
            onPress={() => setChangelogVisible(true)}
          >
            <GitBranch color={colors.textMuted} size={14} />
            <Text style={styles.changelogButtonText}>Changelog</Text>
            <ChevronRight color={colors.textMuted} size={14} />
          </Pressable>
          <Text style={styles.copyright}>© 2026 LansDEV</Text>
        </View>
          </>
        )}
      </ScrollView>

      <BottomSheet
        visible={budgetSheetVisible}
        onClose={() => setBudgetSheetVisible(false)}
        bottomInset={insets.bottom}
      >
        <View style={styles.sheetHeader}>
          <View style={styles.sheetHeaderText}>
            <Text style={styles.sheetTitle}>Weekly Food Budget</Text>
            <Text style={styles.sheetSubtitle}>
              Set your kusina target for the week
            </Text>
          </View>
          <Pressable
            style={styles.closeButton}
            onPress={() => setBudgetSheetVisible(false)}
          >
            <X color={colors.text} size={20} />
          </Pressable>
        </View>

        <View style={styles.limitCard}>
          <Text style={styles.limitLabel}>Weekly Limit</Text>
          <View style={styles.limitRow}>
            <Pressable
              style={styles.limitAdjustButton}
              onPress={() =>
                setBudgetDraft(String(Math.max(0, parsedBudget - 100)))
              }
            >
              <Minus color={colors.primary} size={22} />
            </Pressable>
            <Pressable
              style={styles.limitValueWrap}
              onPress={() => setEditingBudget(true)}
            >
              {editingBudget ? (
                <TextInput
                  value={budgetDraft}
                  onChangeText={(value) =>
                    setBudgetDraft(value.replace(/[^0-9]/g, ""))
                  }
                  keyboardType="numeric"
                  autoFocus
                  onBlur={() => setEditingBudget(false)}
                  style={styles.limitInput}
                  selectionColor={colors.primary}
                />
              ) : (
                <Text style={styles.limitValue}>
                  P {formatAmount(parsedBudget)}
                </Text>
              )}
            </Pressable>
            <Pressable
              style={[styles.limitAdjustButton, styles.limitAdjustButtonPrimary]}
              onPress={() => setBudgetDraft(String(parsedBudget + 100))}
            >
              <Plus color={colors.white} size={22} />
            </Pressable>
          </View>
        </View>

        <Text style={styles.presetsLabel}>Quick Presets</Text>
        <View style={styles.presetsRow}>
          {[1500, 2000, 2500, 3500].map((amount) => {
            const active = parsedBudget === amount;
            return (
              <Pressable
                key={amount}
                style={[styles.presetChip, active && styles.presetChipActive]}
                onPress={() => {
                  setBudgetDraft(String(amount));
                  setEditingBudget(false);
                }}
              >
                <Text
                  style={[
                    styles.presetChipText,
                    active && styles.presetChipTextActive,
                  ]}
                >
                  P{formatAmount(amount)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sheetActions}>
          <Pressable
            style={styles.sheetCancelButton}
            onPress={() => setBudgetSheetVisible(false)}
          >
            <Text style={styles.sheetCancelText}>Cancel</Text>
          </Pressable>
          <Pressable style={styles.sheetSaveButton} onPress={saveBudget}>
            <Text style={styles.sheetSaveText}>Save Target</Text>
          </Pressable>
        </View>
      </BottomSheet>

      <BottomSheet
        visible={renameVisible}
        onClose={() => setRenameVisible(false)}
        bottomInset={insets.bottom}
      >
        <View style={styles.sheetHeader}>
          <View style={styles.sheetHeaderText}>
            <Text style={styles.sheetTitle}>Kusina Name</Text>
            <Text style={styles.sheetSubtitle}>
              What should we call your kitchen?
            </Text>
          </View>
          <Pressable
            style={styles.closeButton}
            onPress={() => setRenameVisible(false)}
          >
            <X color={colors.text} size={20} />
          </Pressable>
        </View>
        <TextInput
          value={nameDraft}
          onChangeText={(value) => setNameDraft(value.slice(0, 40))}
          placeholder="e.g. Kusina ni Maria"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          maxLength={40}
          autoFocus
          selectionColor={colors.primary}
        />
        <View style={styles.sheetActions}>
          <Pressable
            style={styles.sheetCancelButton}
            onPress={() => setRenameVisible(false)}
          >
            <Text style={styles.sheetCancelText}>Cancel</Text>
          </Pressable>
          <Pressable style={styles.sheetSaveButton} onPress={saveName}>
            <Text style={styles.sheetSaveText}>Save Name</Text>
          </Pressable>
        </View>
      </BottomSheet>



      <Modal
        visible={changelogVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setChangelogVisible(false)}
      >
        <View style={styles.centerOverlay}>
          <Pressable
            style={styles.backdrop}
            onPress={() => setChangelogVisible(false)}
          />
          <View
            style={[
              styles.centerCard,
              { marginBottom: Math.max(insets.bottom, 16) },
            ]}
          >
            <View style={styles.centerHeader}>
              <View style={styles.centerTitleRow}>
                <GitBranch color={colors.text} size={20} />
                <Text style={styles.centerTitle}>Changelog</Text>
              </View>
              <Pressable
                style={styles.closeButton}
                onPress={() => setChangelogVisible(false)}
              >
                <X color={colors.text} size={20} />
              </Pressable>
            </View>
            <Text style={styles.centerSubtitle}>
              Changes pulled from GitHub releases
              {releasesLoading ? " · syncing..." : ""}
            </Text>
            <ScrollView
              style={styles.changelogScroll}
              showsVerticalScrollIndicator={false}
            >
              {releases.map((release, index) => (
                <View
                  key={`${release.tag}-${index}`}
                  style={styles.releaseCard}
                >
                  <View style={styles.releaseHeader}>
                    <Text style={styles.releaseTag}>{release.tag}</Text>
                    <Text style={styles.releaseDate}>
                      {formatShortDate(release.date)}
                    </Text>
                  </View>
                  {release.name ? (
                    <Text style={styles.releaseName}>{release.name}</Text>
                  ) : null}
                  <Text style={styles.releaseBody}>
                    {release.body.trim() || "No release notes."}
                  </Text>
                </View>
              ))}
            </ScrollView>
            <Pressable
              style={styles.centerDoneButton}
              onPress={() => void Linking.openURL(GITHUB_RELEASES)}
            >
              <Text style={styles.centerDoneText}>View all on GitHub</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!confirm}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setConfirm(null);
          setConfirmInput("");
        }}
      >
        <View style={styles.confirmOverlay}>
          <Pressable
            style={styles.backdrop}
            onPress={() => {
              setConfirm(null);
              setConfirmInput("");
            }}
          />
          <View style={[styles.confirmCard, { marginBottom: Math.max(insets.bottom, 16) }]}>
            <Text style={styles.confirmTitle}>{confirm?.title}</Text>
            <Text style={styles.confirmText}>{confirm?.message}</Text>

            {confirm?.requireWord ? (
              <View style={styles.confirmInputWrap}>
                <Text style={styles.confirmInputLabel}>
                  Type <Text style={styles.confirmInputWord}>{confirm.requireWord}</Text> to confirm
                </Text>
                <TextInput
                  value={confirmInput}
                  onChangeText={setConfirmInput}
                  placeholder={confirm.requireWord}
                  placeholderTextColor={colors.textMuted}
                  style={styles.confirmInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  selectionColor={colors.primary}
                />
              </View>
            ) : null}

            <View style={styles.confirmActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.confirmCancel}
                onPress={() => {
                  setConfirm(null);
                  setConfirmInput("");
                }}
              >
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={[
                  styles.confirmAction,
                  confirm?.destructive && styles.confirmActionDanger,
                  confirm?.requireWord &&
                    confirmInput.trim().toLowerCase() !== confirm.requireWord.toLowerCase() &&
                    styles.confirmActionDisabled,
                ]}
                disabled={
                  !!confirm?.requireWord &&
                  confirmInput.trim().toLowerCase() !== confirm.requireWord.toLowerCase()
                }
                onPress={() => {
                  if (!confirm) return;
                  if (
                    confirm.requireWord &&
                    confirmInput.trim().toLowerCase() !== confirm.requireWord.toLowerCase()
                  ) {
                    return;
                  }
                  confirm.onConfirm();
                }}
              >
                <Text style={styles.confirmActionText}>{confirm?.confirmLabel ?? "Confirm"}</Text>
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
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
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
  navTitleWrap: {
    flex: 1,
  },
  navTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
  },
  navSubtitle: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    marginTop: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 36,
  },
  kusinaCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginTop: 4,
    marginBottom: 22,
  },
  kusinaIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  kusinaBody: {
    flex: 1,
  },
  kusinaName: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.text,
  },
  kusinaMeta: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    marginTop: 4,
  },
  editButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.3,
    color: colors.textMuted,
    marginBottom: 8,
    marginLeft: 4,
    textTransform: "uppercase",
  },
  sectionTitleDanger: {
    color: "#DC4A4A",
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginBottom: 22,
  },
  dangerCard: {
    borderColor: "#7A3A3A",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowPressed: {
    backgroundColor: colors.surface,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
  },
  rowDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
    marginTop: 3,
  },
  rowValue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  rowValueText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.primary,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  rowIconWarm: {
    backgroundColor: colors.surface,
  },
  rowIconCool: {
    backgroundColor: colors.surface,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: 16,
  },
  blockRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  segments: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
  },
  segmentActive: {
    backgroundColor: colors.primary,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textMuted,
  },
  segmentTextActive: {
    color: colors.white,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  radioActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.white,
  },
  confirmOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  confirmCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  confirmTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
  confirmText: { fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 8 },
  confirmInputWrap: { marginTop: 16 },
  confirmInputLabel: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 8 },
  confirmInputWord: { fontWeight: "800", color: "#DC4A4A" },
  confirmInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.text,
  },
  confirmActions: { flexDirection: "row", gap: 10, marginTop: 18 },
  confirmCancel: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmCancelText: { fontSize: 14, fontWeight: "700", color: colors.text },
  confirmAction: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmActionDanger: { backgroundColor: "#DC4A4A" },
  confirmActionDisabled: { opacity: 0.45 },
  confirmActionText: { fontSize: 14, fontWeight: "700", color: colors.white },
  counter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  counterButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  counterButtonDisabled: {
    opacity: 0.4,
  },
  counterValue: {
    minWidth: 46,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
  },
  viewButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  viewButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  soundValueWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: 190,
  },
  soundNamePressable: {
    flexShrink: 1,
  },
  soundFileName: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
    textAlign: "right",
  },
  testSoundButton: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  testSoundButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  testSoundButtonText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary,
  },
  testSoundButtonTextActive: {
    color: colors.white,
  },
  clearSoundButton: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  sizeText: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primary,
  },
  backupActions: {
    flexDirection: "row",
    gap: 10,
    padding: 16,
  },
  primaryButton: {
    flex: 1,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.white,
  },
  secondaryButton: {
    flex: 1,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  replayButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  replayButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  dangerButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#FDECEC",
    borderWidth: 1,
    borderColor: "#7A3A3A",
  },
  dangerButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#DC4A4A",
  },
  footer: {
    alignItems: "center",
    paddingTop: 10,
    gap: 4,
  },
  footerLogo: {
    width: 56,
    height: 56,
    borderRadius: 16,
    marginBottom: 6,
    backgroundColor: colors.white,
  },
  footerBrand: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.text,
  },
  footerVersion: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.primary,
    marginTop: 2,
  },
  changelogButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  changelogButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
  },
  copyright: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 6,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.35)",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
  },
  dragHandleArea: {
    alignItems: "center",
    paddingVertical: 10,
  },
  dragHandle: {
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 16,
  },
  sheetHeaderText: {
    flex: 1,
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.text,
  },
  sheetSubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 3,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  limitCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  limitLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  limitRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 10,
  },
  limitAdjustButton: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  limitAdjustButtonPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  limitValueWrap: {
    flex: 1,
    alignItems: "center",
  },
  limitValue: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
  },
  limitInput: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
    padding: 0,
    minWidth: 120,
  },
  presetsLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
    marginTop: 18,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  presetsRow: {
    flexDirection: "row",
    gap: 8,
  },
  presetChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetChipActive: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
  },
  presetChipTextActive: {
    color: colors.primary,
  },
  sheetActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 20,
  },
  sheetCancelButton: {
    flex: 1,
    height: 48,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetCancelText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  sheetSaveButton: {
    flex: 1,
    height: 48,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetSaveText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.white,
  },
  input: {
    height: 50,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
  },
  centerOverlay: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
  },
  centerCard: {
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: 20,
    maxHeight: "82%",
  },
  centerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  centerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  centerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.text,
  },
  centerSubtitle: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.textMuted,
    marginTop: 6,
  },
  allergyScroll: {
    marginTop: 16,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
  },
  chipTextActive: {
    color: colors.white,
  },
  centerDoneButton: {
    height: 48,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  centerDoneText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.white,
  },
  changelogScroll: {
    marginTop: 14,
  },
  releaseCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 10,
  },
  releaseHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  releaseTag: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primary,
  },
  releaseDate: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textMuted,
  },
  releaseName: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
    marginTop: 6,
  },
  releaseBody: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.textMuted,
    marginTop: 6,
  },
});
}
