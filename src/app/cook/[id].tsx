import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import * as Notifications from "expo-notifications";
import { router, useLocalSearchParams } from "expo-router";
import { Check, ChevronLeft, ChevronRight, Clock, Pause, Play, RotateCcw, X } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, Vibration, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { toast } from "sonner-native";

import { type AppColors } from "@/constants/colors";
import { applyPantryToDish, mapDishRowToDish } from "@/data/dishMapper";
import { getDishById, type Ingredient } from "@/data/dishes";
import { db } from "@/db/client";
import { listStockItems } from "@/db/repo";
import { dishes } from "@/db/schema";
import { entriesStore } from "@/features/budget/entriesStore";
import { getHiddenBuiltinDishIds } from "@/features/dishes/builtinDishStore";
import { deductPantryForIngredients } from "@/features/pantry/pantryActions";
import { loadSettings } from "@/features/settings/settingsStore";
import { useTheme } from "@/theme/ThemeProvider";
import { eq } from "drizzle-orm";
import { Skeleton } from "@/components/Skeleton";

type CookStep = { text: string; durationMinutes?: number };

type CookDish = {
  id: string;
  title: string;
  baseServings: number;
  price: number;
  ingredients: Ingredient[];
  steps: CookStep[];
};

function scaleAmount(amount: string, factor: number): string {
  if (!amount || factor === 1) return amount;
  // Scale leading numeric token (supports "1", "1.5", "1/2", "1 1/2")
  const trimmed = amount.trim();
  const mixed = trimmed.match(/^(\d+)\s+(\d+)\/(\d+)(\s.*|$)/);
  if (mixed) {
    const whole = Number(mixed[1]);
    const num = Number(mixed[2]);
    const den = Number(mixed[3]) || 1;
    const scaled = (whole + num / den) * factor;
    return formatScaled(scaled) + (mixed[4] ?? "");
  }
  const frac = trimmed.match(/^(\d+)\/(\d+)(\s.*|$)/);
  if (frac) {
    const scaled = (Number(frac[1]) / (Number(frac[2]) || 1)) * factor;
    return formatScaled(scaled) + (frac[3] ?? "");
  }
  const numMatch = trimmed.match(/^(\d+(?:\.\d+)?)(\s.*|$)/);
  if (numMatch) {
    const scaled = Number(numMatch[1]) * factor;
    return formatScaled(scaled) + (numMatch[2] ?? "");
  }
  return amount;
}

function formatScaled(value: number): string {
  if (Number.isNaN(value) || !Number.isFinite(value)) return String(value);
  const rounded = Math.round(value * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 0.01) return String(Math.round(rounded));
  // Prefer simple fractions for common cooking values
  const denominators = [2, 3, 4, 8];
  const whole = Math.floor(rounded);
  const remainder = rounded - whole;
  for (const den of denominators) {
    const num = Math.round(remainder * den);
    if (num > 0 && Math.abs(remainder - num / den) < 0.02) {
      const frac = `${num}/${den}`;
      return whole > 0 ? `${whole} ${frac}` : frac;
    }
  }
  return String(Number(rounded.toFixed(2)));
}

function makeLocalId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function CookScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { id, servings: servingsParam } = useLocalSearchParams<{ id: string; servings?: string }>();

  const [dish, setDish] = useState<CookDish | null>(null);
  const [loading, setLoading] = useState(true);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  // 0 = prep, 1..N = cooking steps
  const [stepIndex, setStepIndex] = useState(0);
  const [stepTimers, setStepTimers] = useState<Record<number, { remaining: number; running: boolean }>>({});
  const stepTimersRef = useRef<Record<number, { remaining: number; running: boolean }>>({});
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    stepTimersRef.current = stepTimers;
  }, [stepTimers]);

  const timerSoundUriRef = useRef<string | null>(null);
  const vibrateOnAlertRef = useRef(true);
  const alertPlayerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const timerNotificationIdRef = useRef<string | null>(null);
  const [alertPlaying, setAlertPlaying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const settings = await loadSettings();
        if (cancelled) return;
        timerSoundUriRef.current = settings.timerSoundUri ?? null;
        vibrateOnAlertRef.current = settings.vibrateOnAlert ?? true;
      } catch {
        // Keep defaults when settings can't be loaded.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    return () => {
      Vibration.cancel();
      try {
        alertPlayerRef.current?.remove();
      } catch {
        // ignore
      }
      alertPlayerRef.current = null;
    };
  }, []);

  const requestedServings = useMemo(() => {
    const raw = typeof servingsParam === "string" ? parseInt(servingsParam, 10) : NaN;
    if (!Number.isFinite(raw) || raw < 1) return null;
    return Math.min(99, raw);
  }, [servingsParam]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (typeof id !== "string") return;
        const [hidden, stockRows] = await Promise.all([getHiddenBuiltinDishIds(), listStockItems()]);
        if (cancelled) return;
        const pantry = new Set(stockRows.filter((s) => s.status !== "Out of Stock").map((s) => s.name));

        const base = getDishById(id);
        if (base && !hidden.includes(base.id)) {
          const mapped = applyPantryToDish(base, pantry);
          setDish({
            id: mapped.id,
            title: mapped.title,
            baseServings: mapped.servings || 1,
            price: Number(mapped.price) || 0,
            ingredients: mapped.ingredients ?? [],
            steps: mapped.steps ?? [],
          });
          return;
        }

        const rows = await db.select().from(dishes).where(eq(dishes.id, id)).limit(1);
        if (rows[0] && !cancelled) {
          const mapped = mapDishRowToDish(rows[0], pantry);
          setDish({
            id: mapped.id,
            title: mapped.title,
            baseServings: mapped.servings || 1,
            price: Number(mapped.price) || 0,
            ingredients: mapped.ingredients ?? [],
            steps: mapped.steps ?? [],
          });
        }
      } catch (e) {
        console.warn("Failed to load dish for cooking", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const servings = requestedServings ?? dish?.baseServings ?? 1;
  const totalSteps = 1 + (dish?.steps.length ?? 0);
  const isPrep = stepIndex === 0;
  const currentCookingStep = !isPrep ? dish?.steps[stepIndex - 1] : undefined;
  const factor = dish ? servings / (dish.baseServings || 1) : 1;

  const allChecked = dish ? dish.ingredients.length > 0 && dish.ingredients.every((i) => checked[i.id]) : false;

  const stopTimerAlert = () => {
    Vibration.cancel();
    try {
      alertPlayerRef.current?.pause();
      alertPlayerRef.current?.remove();
    } catch {
      // ignore
    }
    alertPlayerRef.current = null;
    setAlertPlaying(false);
    const notifId = timerNotificationIdRef.current;
    timerNotificationIdRef.current = null;
    if (notifId) {
      void Notifications.dismissNotificationAsync(notifId).catch(() => {});
    }
  };

  const showTimerFinishedNotification = async () => {
    try {
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("timer-alerts", {
          name: "Timer alerts",
          importance: Notifications.AndroidImportance.HIGH,
          sound: null,
        }).catch(() => {});
      }
      await Notifications.setNotificationCategoryAsync("timer-alert", [
        {
          identifier: "STOP_TIMER_SOUND",
          buttonTitle: "Stop",
          options: { opensAppToForeground: true },
        },
      ]).catch(() => {});

      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: "Timer finished",
          body: "Your cooking step timer is done. Tap Stop to silence the sound.",
          sound: false,
          data: { action: "stop-timer-sound" },
          categoryIdentifier: "timer-alert",
        },
        trigger: null,
      });
      timerNotificationIdRef.current = id;
    } catch (e) {
      console.warn("Failed to show timer notification", e);
    }
  };

  const playTimerAlert = () => {
    void showTimerFinishedNotification();

    if (vibrateOnAlertRef.current) {
      // Repeating pattern: wait, vibrate, pause, vibrate...
      // (No cancel() before vibrate — on some Android/Expo Go builds cancel() can race and drop the vibration.)
      Vibration.vibrate([0, 600, 300, 600, 300, 600], true);
    }

    const uri = timerSoundUriRef.current;
    if (!uri) {
      setAlertPlaying(false);
      return;
    }

    try {
      try {
        alertPlayerRef.current?.pause();
        alertPlayerRef.current?.remove();
      } catch {
        // ignore previous player cleanup errors
      }
      const source =
        uri.startsWith("file://") ||
        uri.startsWith("content://") ||
        uri.startsWith("/")
          ? { uri }
          : uri;
      const player = createAudioPlayer(source);
      alertPlayerRef.current = player;
      player.volume = 1;
      player.play();
      setAlertPlaying(true);
      // Retry shortly in case the source was still loading on first play().
      setTimeout(() => {
        try {
          if (!player.playing) player.play();
        } catch {
          // ignore
        }
      }, 400);
    } catch (e) {
      console.warn("Failed to play timer sound", e);
      setAlertPlaying(false);
      toast.error("Timer finished, but sound could not be played");
    }
  };

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    void (async () => {
      try {
        const perms = await Notifications.getPermissionsAsync();
        if (perms.status !== "granted") {
          await Notifications.requestPermissionsAsync().catch(() => null);
        }
        if (Platform.OS === "android") {
          await Notifications.setNotificationChannelAsync("timer-alerts", {
            name: "Timer alerts",
            importance: Notifications.AndroidImportance.HIGH,
            sound: null,
          }).catch(() => {});
        }
        await Notifications.setNotificationCategoryAsync("timer-alert", [
          {
            identifier: "STOP_TIMER_SOUND",
            buttonTitle: "Stop",
            options: { opensAppToForeground: true },
          },
        ]).catch(() => {});
      } catch {
        // notifications unavailable
      }
    })();

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      try {
        const actionId = response.actionIdentifier;
        const data = response.notification.request.content.data as Record<string, unknown> | undefined;
        if (actionId === "STOP_TIMER_SOUND" || data?.action === "stop-timer-sound") {
          stopTimerAlert();
          void Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => {});
        }
      } catch {
        // ignore
      }
    });

    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const prev = stepTimersRef.current;
      const hasRunning = Object.values(prev).some((t) => t.running && t.remaining > 0);
      if (!hasRunning) return;

      let changed = false;
      let finishedNow = false;
      const next: typeof prev = {};
      for (const [k, timer] of Object.entries(prev)) {
        const key = Number(k);
        if (timer.running && timer.remaining > 0) {
          const remaining = timer.remaining - 1;
          next[key] = { remaining, running: remaining > 0 };
          changed = true;
          if (remaining === 0) finishedNow = true;
        } else {
          next[key] = timer;
        }
      }

      if (changed) {
        stepTimersRef.current = next;
        setStepTimers(next);
      }
      if (finishedNow) playTimerAlert();
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const toggleIngredient = (ingredientId: string) => {
    setChecked((prev) => ({ ...prev, [ingredientId]: !prev[ingredientId] }));
  };

  const close = () => {
    router.back();
  };

  const finishCooking = async () => {
    if (!dish || finishing) return;
    setFinishing(true);
    try {
      // Deduct pantry ingredients used for this dish.
      const deduction = await deductPantryForIngredients(dish.ingredients ?? []);

      // Sync spend for the selected dish into Budget (expense entry).
      const amount = Number(dish.price) || 0;
      if (amount > 0) {
        const now = new Date();
        entriesStore.set((prev) => [
          {
            id: `cook-${dish.id}-${makeLocalId()}`,
            name: dish.title,
            amount,
            section: "Ulam",
            kind: "expense",
            date: now.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" }),
            month: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
            createdAt: now,
          },
          ...prev,
        ]);
      }

      if (deduction.skipped === "disabled") {
        toast.success(amount > 0 ? "Cooking finished. Spend saved to Budget." : "Cooking finished.");
      } else if (deduction.deducted > 0) {
        toast.success(`Cooking finished. Deducted ${deduction.deducted} pantry item${deduction.deducted === 1 ? "" : "s"}${amount > 0 ? " and saved spend." : "."}`);
      } else {
        toast.success(amount > 0 ? "Cooking finished. Spend saved to Budget." : "Cooking finished.");
      }
      router.back();
    } catch (e) {
      console.warn("Failed to finish cooking sync", e);
      toast.error("Could not finish cooking sync");
      setFinishing(false);
    }
  };

  const goNext = () => {
    setStepIndex((s) => Math.min(s + 1, totalSteps - 1));
  };
  const goPrev = () => {
    setStepIndex((s) => Math.max(s - 1, 0));
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <View style={styles.topBar}>
          <View style={styles.topBarLeft}>
            <View style={styles.closeButton} />
            <Skeleton width={120} height={20} />
          </View>
        </View>
        <View style={styles.divider} />
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          <Skeleton width="45%" height={14} />
          <Skeleton width="80%" height={34} style={{ marginTop: 12 }} />
          <Skeleton width="55%" height={14} style={{ marginTop: 10 }} />
          <View style={{ marginTop: 28, gap: 12 }}>
            <Skeleton width="100%" height={72} radius={18} />
            <Skeleton width="100%" height={72} radius={18} />
            <Skeleton width="100%" height={72} radius={18} />
            <Skeleton width="100%" height={72} radius={18} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!dish) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <View style={styles.topBar}>
          <View style={styles.topBarLeft}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close cooking mode" style={styles.closeButton} onPress={close}>
              <X color={colors.text} size={20} />
            </Pressable>
            <Text style={styles.modeText}>Cooking Mode</Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.centerState}>
          <Text style={styles.stateText}>Dish not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close cooking mode"
            style={styles.closeButton}
            onPress={close}
            hitSlop={8}
          >
            <X color={colors.text} size={20} />
          </Pressable>
          <Text style={styles.modeText} numberOfLines={1}>
            Cooking Mode · {servings} {servings === 1 ? "serving" : "servings"}
          </Text>
        </View>
        <View style={styles.stepBadge}>
          <Text style={styles.stepBadgeText}>
            Step {stepIndex + 1} of {totalSteps}
          </Text>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.progressRow}>
        {Array.from({ length: totalSteps }).map((_, idx) => {
          const active = idx === stepIndex;
          const done = idx < stepIndex;
          return (
            <View
              key={`seg-${idx}`}
              style={[
                styles.progressSegment,
                (active || done) && styles.progressSegmentActive,
                active && styles.progressSegmentCurrent,
              ]}
            />
          );
        })}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.dishTitle} numberOfLines={2}>{dish.title}</Text>
        <Text style={styles.phaseLabel}>{isPrep ? "Prep" : `Cooking Step ${stepIndex}`}</Text>
        <Text style={styles.phaseTitle}>
          {isPrep ? "Get your ingredients ready" : `Step ${stepIndex}`}
        </Text>
        <Text style={styles.phaseSubtitle}>
          {isPrep
            ? "Check off each ingredient as you prep it. Portions are adjusted for your serving size."
            : "Follow this step, then move on when you're ready."}
        </Text>

        {isPrep ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Ingredients to prepare</Text>
              <Text style={styles.cardCount}>
                {Object.values(checked).filter(Boolean).length}/{dish.ingredients.length}
              </Text>
            </View>

            <View style={styles.ingredientList}>
              {dish.ingredients.map((ingredient, index) => {
                const isChecked = !!checked[ingredient.id];
                const scaledAmount = scaleAmount(ingredient.amount, factor);
                const portionParts = [scaledAmount, ingredient.pieces].filter(Boolean);
                const isLast = index === dish.ingredients.length - 1;
                return (
                  <Pressable
                    key={ingredient.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isChecked }}
                    accessibilityLabel={`${ingredient.name}, ${portionParts.join(", ") || "as needed"}`}
                    style={[styles.ingredientRow, isLast && styles.ingredientRowLast]}
                    onPress={() => toggleIngredient(ingredient.id)}
                  >
                    <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                      {isChecked ? <Check color={colors.white} size={14} strokeWidth={3} /> : null}
                    </View>
                    <View style={styles.ingredientTextWrap}>
                      <Text style={[styles.ingredientName, isChecked && styles.ingredientNameChecked]} numberOfLines={2}>
                        {ingredient.name}
                      </Text>
                      <Text style={[styles.ingredientPortion, isChecked && styles.ingredientPortionChecked]} numberOfLines={2}>
                        {portionParts.join(" · ") || "As needed"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
              {dish.ingredients.length === 0 ? (
                <Text style={styles.emptyText}>No ingredients listed for this dish.</Text>
              ) : null}
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.stepCardHeader}>
              <View style={styles.stepNumberPill}>
                <Text style={styles.stepNumberPillText}>{stepIndex}</Text>
              </View>
              <View style={styles.stepCardHeaderText}>
                <Text style={styles.cardTitle}>Cooking instruction</Text>
                {currentCookingStep?.durationMinutes ? (
                  <Text style={styles.stepDurationMeta}>{currentCookingStep.durationMinutes} min timer</Text>
                ) : null}
              </View>
            </View>
            <Text style={styles.stepBody}>{currentCookingStep?.text || "No instruction for this step."}</Text>

            {currentCookingStep?.durationMinutes ? (() => {
              const totalSeconds = Math.max(1, Math.round(currentCookingStep.durationMinutes * 60));
              const timer = stepTimers[stepIndex];
              const remaining = timer?.remaining ?? totalSeconds;
              const running = !!timer?.running;
              const minutes = Math.floor(remaining / 60);
              const seconds = remaining % 60;
              const timeLabel = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
              return (
                <View style={styles.timerCard}>
                  <View style={styles.timerMetaRow}>
                    <Clock color={colors.primary} size={16} />
                    <Text style={styles.timerTime}>{timeLabel}</Text>
                    <Text style={styles.timerAssigned}>/ {currentCookingStep.durationMinutes} min</Text>
                  </View>
                  <View style={styles.timerActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${running ? "Pause" : "Start"} step timer`}
                      style={[styles.timerButton, styles.timerButtonPrimary]}
                      onPress={() => {
                        setStepTimers((prev) => {
                          const current = prev[stepIndex] ?? { remaining: totalSeconds, running: false };
                          const nextRemaining = current.remaining <= 0 ? totalSeconds : current.remaining;
                          const next = { ...prev, [stepIndex]: { remaining: nextRemaining, running: !current.running } };
                          stepTimersRef.current = next;
                          return next;
                        });
                      }}
                    >
                      {running ? <Pause color={colors.white} size={14} /> : <Play color={colors.white} size={14} />}
                      <Text style={styles.timerButtonPrimaryText}>{running ? "Pause" : remaining < totalSeconds ? "Resume" : "Start"}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Reset step timer"
                      style={styles.timerButton}
                      onPress={() => {
                        setStepTimers((prev) => {
                          const next = { ...prev, [stepIndex]: { remaining: totalSeconds, running: false } };
                          stepTimersRef.current = next;
                          return next;
                        });
                      }}
                    >
                      <RotateCcw color={colors.primary} size={14} />
                      <Text style={styles.timerButtonText}>Reset</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })() : null}
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {alertPlaying ? (
          <View style={styles.alertBanner}>
            <View style={styles.alertBannerTextWrap}>
              <Text style={styles.alertBannerTitle}>Timer finished</Text>
              <Text style={styles.alertBannerBody}>Your step timer is done.</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Stop timer sound"
              style={styles.alertStopButton}
              onPress={stopTimerAlert}
            >
              <Text style={styles.alertStopButtonText}>Stop</Text>
            </Pressable>
          </View>
        ) : null}
        {isPrep ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start Step 1"
            style={[styles.primaryButton, dish.steps.length === 0 && styles.primaryButtonDisabled]}
            onPress={goNext}
            disabled={dish.steps.length === 0}
          >
            <Text style={styles.primaryButtonText}>Start Step 1</Text>
            <ChevronRight color={colors.white} size={18} />
          </Pressable>
        ) : (
          <View style={styles.footerRow}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous step" style={styles.secondaryButton} onPress={goPrev}>
              <ChevronLeft color={colors.primary} size={18} />
              <Text style={styles.secondaryButtonText}>Back</Text>
            </Pressable>
            {stepIndex < totalSteps - 1 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Next step" style={[styles.primaryButton, styles.primaryButtonFlex]} onPress={goNext}>
                <Text style={styles.primaryButtonText}>Next step</Text>
                <ChevronRight color={colors.white} size={18} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Finish cooking"
                style={[styles.primaryButton, styles.primaryButtonFlex, finishing && styles.primaryButtonDisabled]}
                onPress={() => void finishCooking()}
                disabled={finishing}
              >
                <Text style={styles.primaryButtonText}>{finishing ? "Finishing..." : "Finish cooking"}</Text>
                <Check color={colors.white} size={18} />
              </Pressable>
            )}
          </View>
        )}
        {isPrep && !allChecked && dish.ingredients.length > 0 ? (
          <Text style={styles.footerHint}>You can still start before checking everything off.</Text>
        ) : null}
        {isPrep && dish.steps.length === 0 ? (
          <Text style={styles.footerHint}>No cooking steps were added for this dish yet.</Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    topBar: {
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    topBarLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
      minWidth: 0,
    },
    closeButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    modeText: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.textMuted,
      flexShrink: 1,
    },
    stepBadge: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      flexShrink: 0,
    },
    stepBadgeText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.primary,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
    },
    progressRow: {
      flexDirection: "row",
      gap: 6,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 4,
    },
    progressSegment: {
      flex: 1,
      height: 6,
      borderRadius: 999,
      backgroundColor: colors.border,
    },
    progressSegmentActive: {
      backgroundColor: colors.primary,
      opacity: 0.35,
    },
    progressSegmentCurrent: {
      opacity: 1,
    },
    scroll: {
      flex: 1,
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 16,
    },
    dishTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.secondary,
      textTransform: "uppercase",
      letterSpacing: 0.8,
      marginBottom: 6,
    },
    phaseLabel: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.primary,
      marginBottom: 4,
    },
    phaseTitle: {
      fontSize: 28,
      fontWeight: "800",
      color: colors.text,
      lineHeight: 34,
    },
    phaseSubtitle: {
      marginTop: 8,
      fontSize: 14,
      lineHeight: 21,
      color: colors.textMuted,
    },
    card: {
      marginTop: 20,
      backgroundColor: colors.white,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
    },
    cardHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      marginBottom: 8,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.text,
      flex: 1,
    },
    cardCount: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.textMuted,
    },
    ingredientList: {
      marginTop: 4,
    },
    ingredientRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    ingredientRowLast: {
      borderBottomWidth: 0,
      paddingBottom: 2,
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 7,
      borderWidth: 2,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    checkboxChecked: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    ingredientTextWrap: {
      flex: 1,
      minWidth: 0,
    },
    ingredientName: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.text,
    },
    ingredientNameChecked: {
      color: colors.textMuted,
      textDecorationLine: "line-through",
    },
    ingredientPortion: {
      marginTop: 3,
      fontSize: 13,
      color: colors.textMuted,
      fontWeight: "500",
    },
    ingredientPortionChecked: {
      opacity: 0.7,
      textDecorationLine: "line-through",
    },
    emptyText: {
      fontSize: 14,
      color: colors.textMuted,
      paddingVertical: 8,
    },
    stepCardHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 14,
    },
    stepCardHeaderText: {
      flex: 1,
    },
    stepDurationMeta: {
      marginTop: 4,
      fontSize: 12,
      fontWeight: "600",
      color: colors.textMuted,
    },
    timerCard: {
      marginTop: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 14,
      gap: 12,
    },
    timerMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    timerTime: {
      fontSize: 24,
      fontWeight: "800",
      color: colors.text,
      fontVariant: ["tabular-nums"],
    },
    timerAssigned: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.textMuted,
    },
    timerActions: {
      flexDirection: "row",
      gap: 10,
    },
    timerButton: {
      minHeight: 42,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.white,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      flex: 1,
    },
    timerButtonPrimary: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    timerButtonText: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.primary,
    },
    timerButtonPrimaryText: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.white,
    },
    stepNumberPill: {
      minWidth: 30,
      height: 30,
      paddingHorizontal: 8,
      borderRadius: 10,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    stepNumberPillText: {
      color: colors.white,
      fontSize: 14,
      fontWeight: "800",
    },
    stepBody: {
      fontSize: 17,
      lineHeight: 28,
      color: colors.text,
      fontWeight: "500",
    },
    alertBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
      marginBottom: 10,
    },
    alertBannerTextWrap: {
      flex: 1,
    },
    alertBannerTitle: {
      fontSize: 14,
      fontWeight: "800",
      color: colors.text,
    },
    alertBannerBody: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    alertStopButton: {
      minHeight: 36,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    alertStopButtonText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: "800",
    },
    footer: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 20,
      paddingTop: 12,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    footerRow: {
      flexDirection: "row",
      gap: 10,
      alignItems: "center",
    },
    primaryButton: {
      minHeight: 52,
      borderRadius: 14,
      backgroundColor: colors.primary,
      paddingHorizontal: 18,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    primaryButtonFlex: {
      flex: 1,
    },
    primaryButtonDisabled: {
      opacity: 0.5,
    },
    primaryButtonText: {
      color: colors.white,
      fontSize: 16,
      fontWeight: "800",
    },
    secondaryButton: {
      minHeight: 52,
      minWidth: 104,
      borderRadius: 14,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    secondaryButtonText: {
      color: colors.primary,
      fontSize: 15,
      fontWeight: "700",
    },
    footerHint: {
      marginTop: 10,
      fontSize: 12,
      color: colors.textMuted,
      textAlign: "center",
    },
    centerState: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 24,
    },
    stateText: {
      fontSize: 15,
      color: colors.textMuted,
      textAlign: "center",
    },
  });
}
