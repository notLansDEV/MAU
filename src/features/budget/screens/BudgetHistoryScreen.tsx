import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import {
  ArrowLeft,
  Banknote,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Flame,
  Fish,
  Gift,
  Leaf,
  Pencil,
  Search,
  ShoppingBasket,
  Trash2,
  Archive,
  Wallet,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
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

import { type AppColors } from "@/constants/colors";
import { useTheme } from "@/theme/ThemeProvider";
import { entriesStore } from "@/features/budget/entriesStore";
import { SECTION_META, BUDGET_ICONS } from "@/features/budget/constants";
import type { Entry } from "@/features/budget/types";
import { listCustomCategories } from "@/db/repo";
import { DEFAULT_SETTINGS, loadSettings } from "@/features/settings/settingsStore";
import { Skeleton } from "@/components/Skeleton";

type Kind = "add" | "minus";

type HistoryItem = {
  id: string;
  kind: "add" | "minus" | "target";
  category: string;
  amount: number;
  date: string; // display group
  month: string;
  time: string;
  was?: number;
  now?: number;
  leftAfter?: number;
  icon: typeof Leaf;
  color: string;
};

const FILTERS = ["All", "Add", "Minus", "Condiments", "Gulay", "Karne", "Isda", "Seafood"] as const;
const MONTH_OPTIONS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const YEARS = [2023,2024,2025,2026,2027,2028,2029,2030,2031,2032,2033,2034];

export default function BudgetHistoryScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const [storeEntries, setStoreEntries] = useState<Entry[]>(entriesStore.get());
  const [customCats, setCustomCats] = useState<any[]>([]);
  const [baseBudget, setBaseBudget] = useState<number>(DEFAULT_SETTINGS.weeklyBudget);
  const [initialLoading, setInitialLoading] = useState(true);
  const initialLoadDone = useRef(false);

  useEffect(() => { const unsub = entriesStore.subscribe(() => { setStoreEntries(entriesStore.get()); }); return () => { unsub(); }; }, []);
  const loadExtras = useCallback(async () => {
    try {
      const [cats, settings] = await Promise.all([listCustomCategories(), loadSettings()]);
      setCustomCats(cats as any[]);
      if (Number.isFinite(settings.weeklyBudget) && settings.weeklyBudget >= 0) {
        setBaseBudget(settings.weeklyBudget);
      }
    } catch (e) {
      console.warn("Failed to load history extras", e);
    } finally {
      if (!initialLoadDone.current) {
        initialLoadDone.current = true;
        setInitialLoading(false);
      }
    }
  }, []);
  useFocusEffect(useCallback(() => { void entriesStore.load(); void loadExtras(); }, [loadExtras]));

  const formatDateLabel = (d: Date) => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${days[d.getDay()]} ${d.getDate()}, ${months[d.getMonth()]}`;
  };
  const formatMonthLabel = (d: Date) => {
    const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    return `${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const items: HistoryItem[] = useMemo(() => {
    // oldest -> newest for accurate running balance
    const sorted = [...storeEntries].sort((a, b) => {
      const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const db = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return da - db;
    });

    let running = 0; // running net balance from transaction history
    const byId = new Map<string, { leftAfter?: number }>();

    for (const e of sorted) {
      const isAdd = e.kind === "add";
      const isExpense = e.kind === "expense";
      if (isAdd) running += Number(e.amount) || 0;
      else if (isExpense) running -= Number(e.amount) || 0;
      // target changes don't affect spend/receive balance in this model
      byId.set(e.id, { leftAfter: (isAdd || isExpense) ? running : undefined });
    }

    // display newest first (store is already desc, but keep stable)
    const display = [...storeEntries].sort((a, b) => {
      const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const db = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return db - da;
    });

    return display.map((e) => {
      const created = e.createdAt ? new Date(e.createdAt) : new Date();
      const time = created.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
      const isAdd = e.kind === "add";
      const isTarget = (e.kind as any) === "target" || e.section === "Target Budget";
      const custom = customCats.find((c: any) => c.label === e.section && (c.scope === (isAdd ? "add" : "minus") || isTarget));
      const customIcon = custom ? (BUDGET_ICONS.find((i) => i.id === custom.iconId)?.icon ?? Wallet) : null;
      const customColor = custom?.color;

      const meta = !isAdd && !isTarget ? SECTION_META[e.section as keyof typeof SECTION_META] : null;
      const addMeta = isAdd ? (e.section === "Income" ? { icon: Wallet, color: "#2E7D6B" } : e.section === "Gift" ? { icon: Gift, color: "#E07A2F" } : e.section === "Other" ? { icon: Banknote, color: "#3B82C4" } : null) : null;

      const icon = (customIcon ?? (isTarget ? Wallet : isAdd ? (addMeta?.icon ?? Wallet) : (meta?.icon ?? Leaf))) as typeof Leaf;
      const color = customColor ?? (isTarget ? "#6B7280" : isAdd ? (addMeta?.color ?? "#2E7D6B") : (meta?.color ?? colors.textMuted));

      const snap = byId.get(e.id);
      // Was/Now only for target budget changes where previousTarget !== newTarget
      const was = isTarget && (e as any).was != null ? Number((e as any).was) : undefined;
      const now = isTarget && (e as any).now != null ? Number((e as any).now) : undefined;
      const showWasNow = isTarget && was !== undefined && now !== undefined && was !== now;

      return {
        id: e.id,
        kind: (isTarget ? "target" : (isAdd ? "add" : "minus")) as "add" | "minus" | "target",
        category: e.section,
        amount: Number(e.amount) || 0,
        date: e.date || formatDateLabel(created),
        month: e.month || formatMonthLabel(created),
        time,
        was: showWasNow ? was : undefined,
        now: showWasNow ? now : undefined,
        leftAfter: (!isTarget && (isAdd || e.kind === "expense")) ? snap?.leftAfter : undefined,
        icon,
        color,
      };
    });
  }, [storeEntries, customCats, colors.textMuted]);
  const setItems = (next: HistoryItem[] | ((prev: HistoryItem[]) => HistoryItem[])) => {
    const resolved = typeof next === "function" ? (next as any)(items) : next;
    const ids = new Set(resolved.map((i: HistoryItem) => i.id));
    entriesStore.set(entriesStore.get().filter((e) => ids.has(e.id)));
  };
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterDragY = useState(() => new Animated.Value(0))[0];
  const filterAnim = useState(() => new Animated.Value(0))[0];
  const filterTranslate = filterAnim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] });
  const openFilter = () => { setFilterOpen(true); filterAnim.setValue(0); filterDragY.setValue(0); Animated.timing(filterAnim,{toValue:1,duration:220,useNativeDriver:true}).start(); };
  const closeFilter = () => { Animated.parallel([Animated.timing(filterAnim,{toValue:0,duration:180,useNativeDriver:true}),Animated.timing(filterDragY,{toValue:0,duration:180,useNativeDriver:true})]).start(({finished})=>{ if(finished) setFilterOpen(false);}); };
  const filterPan = PanResponder.create({ onStartShouldSetPanResponder:()=>true, onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dy)>2, onPanResponderMove:(_,g)=>{ if(g.dy>0) filterDragY.setValue(g.dy); }, onPanResponderRelease:(_,g)=>{ if(g.dy>120||g.vy>1.2){ closeFilter(); return; } Animated.spring(filterDragY,{toValue:0,useNativeDriver:true,bounciness:0}).start(); }, onPanResponderTerminate:()=>Animated.spring(filterDragY,{toValue:0,useNativeDriver:true,bounciness:0}).start() });
  const [month, setMonth] = useState("All Months");
  const [monthOpen, setMonthOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<"Day" | "Range" | "Month" | "Year">("Day");
  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState(11); // Dec
  const [selectedDay, setSelectedDay] = useState<number | null>(8);
  const [rangeStart, setRangeStart] = useState<number | null>(1);
  const [rangeEnd, setRangeEnd] = useState<number | null>(5);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (month !== "All Months" && item.month !== month) return false;
      if (filter === "Add" && item.kind !== "add") return false;
      if (filter === "Minus" && item.kind !== "minus") return false;
      if (!["All", "Add", "Minus"].includes(filter) && item.category !== filter) return false;
      if (q && !`${item.category} ${item.amount}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, month, filter, query]);

  const totalAdd = filtered.filter((i) => i.kind === "add").reduce((s, i) => s + i.amount, 0);
  const totalMinus = filtered.filter((i) => i.kind === "minus").reduce((s, i) => s + i.amount, 0);

  const grouped = useMemo(() => {
    const map = new Map<string, HistoryItem[]>();
    for (const item of filtered) {
      const arr = map.get(item.date) ?? [];
      arr.push(item);
      map.set(item.date, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const allSelected = filtered.length > 0 && filtered.every((i) => selectedIds.includes(i.id));
  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(filtered.map((i) => i.id));
  };
  const deleteSelected = () => {
    setItems((prev) => prev.filter((i) => !selectedIds.includes(i.id)));
    setSelectedIds([]);
  };
  const archiveSelected = () => {
    // demo: archive behaves as remove from current list
    setItems((prev) => prev.filter((i) => !selectedIds.includes(i.id)));
    setSelectedIds([]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft color={colors.text} size={22} />
        </Pressable>
        <Text style={styles.title}>Full History</Text>
        <View style={styles.headerActions}>
          <Pressable style={styles.iconBtn} onPress={() => setSearchOpen((v) => !v)}>
            {searchOpen ? <X color={colors.text} size={18} /> : <Search color={colors.text} size={18} />}
          </Pressable>
          <Pressable style={[styles.iconBtn, editMode && styles.iconBtnActive]} onPress={() => { setEditMode((v) => !v); setSelectedIds([]); }}>
            <Pencil color={editMode ? colors.primary : colors.text} size={18} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {searchOpen ? (
          <View style={styles.searchBar}>
            <Search color={colors.textMuted} size={16} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search category or amount"
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
            />
          </View>
        ) : null}

        <View style={styles.filtersRow}>
          <Pressable style={styles.filterBtn} onPress={openFilter}>
            <Text style={styles.filterBtnText}>Filter: {filter}</Text>
            <ChevronDown color={colors.text} size={14} />
          </Pressable>
          <Pressable style={styles.filterBtn} onPress={() => setMonthOpen(true)}>
            <Calendar color={colors.text} size={14} />
            <Text style={styles.filterBtnText}>Date</Text>
          </Pressable>
        </View>

        <View style={styles.monthSummaryRow}>
          <Text style={styles.monthSummaryLabel}>{month === "All Months" ? "All Months" : month}</Text>
          <View style={styles.monthSummaryTotals}>
            <Text style={styles.totalAdd}>+₱{totalAdd.toLocaleString("en-PH")}</Text>
            <Text style={styles.totalMinus}>-₱{totalMinus.toLocaleString("en-PH")}</Text>
          </View>
        </View>
        <View style={styles.monthSeparator} />

        {editMode ? (
          <View style={styles.bulkRow}>
            <Pressable style={styles.bulkBtn} onPress={toggleSelectAll}>
              <Text style={styles.bulkBtnText}>{allSelected ? "Unselect all" : "Select all"}</Text>
            </Pressable>
            <Pressable style={styles.bulkBtn} onPress={archiveSelected}>
              <Archive color={colors.text} size={14} />
              <Text style={styles.bulkBtnText}>Archive</Text>
            </Pressable>
            <Pressable style={[styles.bulkBtn, styles.bulkBtnDanger]} onPress={deleteSelected}>
              <Trash2 color="#DC4A4A" size={14} />
              <Text style={[styles.bulkBtnText, styles.bulkBtnTextDanger]}>Delete</Text>
            </Pressable>
          </View>
        ) : null}

        {initialLoading ? (
          <View style={{ gap: 10, marginTop: 8 }}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={`history-skel-${i}`} height={72} radius={16} />
            ))}
          </View>
        ) : filtered.length === 0 ? (
          <View style={{ paddingVertical: 28, alignItems: "center" }}>
            <Text style={{ color: colors.textMuted, fontSize: 14, fontWeight: "500" }}>No budget entries yet.</Text>
          </View>
        ) : null}
        {!initialLoading && grouped.map(([date, list]) => {
          const dayAdd = list.filter((i) => i.kind === "add").reduce((sum, i) => sum + i.amount, 0);
          const dayMinus = list.filter((i) => i.kind === "minus").reduce((sum, i) => sum + i.amount, 0);
          return (
          <View key={date} style={styles.group}>
            <View style={styles.dateRow}>
              <Text style={styles.dateLabel}>{date}</Text>
              <View style={styles.dayTotals}>
                <Text style={styles.dayTotalAdd}>+₱{dayAdd.toLocaleString("en-PH")}</Text>
                <Text style={styles.dayTotalMinus}>-₱{dayMinus.toLocaleString("en-PH")}</Text>
              </View>
            </View>
            <View style={styles.dayGroupCard}>
            {list.map((item, index) => {
              const Icon = item.icon;
              const expanded = expandedId === item.id;
              const selected = selectedIds.includes(item.id);
              return (
                <View key={item.id} style={styles.itemWrap}>
                  <Pressable
                    style={[styles.itemRow, expanded && !editMode && styles.itemRowExpanded]}
                    onPress={() => {
                      if (editMode) { toggleSelect(item.id); return; }
                      setExpandedId(expanded ? null : item.id);
                    }}
                  >
                    {editMode ? (
                      <Pressable style={[styles.radio, selected && styles.radioSelected]} onPress={() => toggleSelect(item.id)}>
                        {selected ? <Check color={colors.white} size={12} /> : null}
                      </Pressable>
                    ) : null}
                    <View style={[styles.catIcon, { backgroundColor: item.color }]}>
                      <Icon color={colors.white} size={18} />
                    </View>
                    <Text style={styles.catName}>{item.category}</Text>
                    <Text style={[styles.amount, item.kind === "add" ? styles.amountAdd : styles.amountMinus]}>
                      {item.kind === "add" ? "+" : "-"}₱{Number(item.amount).toLocaleString("en-PH")}
                    </Text>
                  </Pressable>
                  {expanded && !editMode ? (
                    <View style={styles.detailCardAttached}>
                      <View style={styles.addedAtRow}>
                        <Clock color={colors.textMuted} size={13} />
                        <Text style={styles.addedAtText}>Added at {item.time}</Text>
                      </View>
                      {item.kind === "target" && item.was !== undefined && item.now !== undefined && item.was !== item.now ? (
                        <View style={styles.changeRowWrap}>
                          <View style={styles.changeCard}>
                            <Text style={styles.changeLabel}>Was</Text>
                            <Text style={styles.wasText}>₱{Number(item.was).toLocaleString("en-PH")}</Text>
                          </View>
                          <View style={styles.changeCard}>
                            <Text style={styles.changeLabel}>Now</Text>
                            <Text style={styles.nowText}>₱{Number(item.now).toLocaleString("en-PH")}</Text>
                          </View>
                        </View>
                      ) : item.kind === "add" || item.kind === "minus" ? (
                        <View style={styles.leftCard}>
                          <Text style={styles.changeLabel}>Left After</Text>
                          <Text style={styles.nowText}>{(Number(item.leftAfter ?? 0) < 0 ? "-₱" : "₱") + Math.abs(Number(item.leftAfter ?? 0)).toLocaleString("en-PH")}</Text>
                        </View>
                      ) : null}
                      <View style={styles.detailActions}>
                        <Pressable style={styles.entryActionBtn}>
                          <Pencil color={colors.primary} size={14} />
                          <Text style={styles.entryActionText}>Edit</Text>
                        </Pressable>
                        <Pressable style={[styles.entryActionBtn, styles.entryActionBtnDanger]} onPress={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}>
                          <Trash2 color="#DC4A4A" size={14} />
                          <Text style={[styles.entryActionText, styles.entryActionTextDanger]}>Delete</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
            </View>
          </View>
          );
        })}
      </ScrollView>

      <Modal visible={filterOpen} transparent animationType="none" onRequestClose={closeFilter}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.backdrop} onPress={closeFilter} />
          <Animated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: filterTranslate }, { translateY: filterDragY }] }]}>
            <View style={styles.dragHandleArea} {...filterPan.panHandlers}><View style={styles.dragHandle} /></View>
            <Text style={styles.sheetTitle}>Filter</Text>
            {FILTERS.map((f) => (
              <Pressable key={f} style={styles.sheetRow} onPress={() => { setFilter(f); closeFilter(); }}>
                <Text style={[styles.sheetRowText, filter === f && styles.sheetRowTextActive]}>{f}</Text>
              </Pressable>
            ))}
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={monthOpen} transparent animationType="fade" onRequestClose={() => setMonthOpen(false)}>
        <View style={styles.centerModalOverlay}>
          <Pressable style={styles.backdrop} onPress={() => setMonthOpen(false)} />
          <View style={[styles.centerSheet, { paddingBottom: 16 }]}>
            <View style={styles.pickerTabs}>
              {(["Day", "Range", "Month", "Year"] as const).map((tab, idx, arr) => (
                <View key={tab} style={styles.pickerTabWrap}>
                  <Pressable style={styles.pickerTab} onPress={() => setPickerMode(tab)}>
                    <Text style={[styles.pickerTabText, pickerMode === tab && styles.pickerTabTextActive]}>{tab}</Text>
                    <View style={[styles.pickerTabLine, pickerMode === tab && styles.pickerTabLineActive]} />
                  </Pressable>
                  {idx < arr.length - 1 ? <View style={styles.pickerTabDivider} /> : null}
                </View>
              ))}
            </View>

            {pickerMode === "Day" ? (
              <View style={styles.dayGrid}>
                {Array.from({ length: new Date(selectedYear, selectedMonthIndex + 1, 0).getDate() }, (_, i) => i + 1).map((d) => {
                  const active = selectedDay === d;
                  return (
                    <Pressable key={d} style={styles.dayCell} onPress={() => setSelectedDay(d)}>
                      <Text style={[styles.dayCellText, active && styles.dayCellTextActive]}>{d}</Text>
                      <View style={[styles.selectionLine, active && styles.selectionLineActive]} />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {pickerMode === "Range" ? (
              <View>
                <Text style={styles.rangeHint}>
                  {rangeStart && rangeEnd ? `${MONTH_OPTIONS[selectedMonthIndex].slice(0,3)} ${Math.min(rangeStart,rangeEnd)} - ${Math.max(rangeStart,rangeEnd)}` : "Select start and end date"}
                </Text>
                <View style={styles.dayGrid}>
                  {Array.from({ length: new Date(selectedYear, selectedMonthIndex + 1, 0).getDate() }, (_, i) => i + 1).map((d) => {
                    const start = rangeStart !== null && rangeEnd !== null ? Math.min(rangeStart, rangeEnd) : rangeStart;
                    const end = rangeStart !== null && rangeEnd !== null ? Math.max(rangeStart, rangeEnd) : rangeStart;
                    const inRange = start !== null && end !== null && d >= start && d <= end;
                    const isStart = start !== null && d === start;
                    const isEnd = end !== null && d === end;
                    return (
                      <Pressable
                        key={d}
                        style={styles.dayCell}
                        onPress={() => {
                          if (rangeStart === null || (rangeStart !== null && rangeEnd !== null)) {
                            setRangeStart(d); setRangeEnd(null);
                          } else {
                            setRangeEnd(d);
                          }
                        }}
                      >
                        <View style={[
                          styles.rangeBg,
                          inRange && styles.rangeBgActive,
                          isStart && styles.rangeBgStart,
                          isEnd && styles.rangeBgEnd,
                          start !== null && end === null && isStart && styles.rangeBgSingle,
                        ]} />
                        <Text style={[styles.dayCellText, inRange && styles.dayCellTextActive]}>{d}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {pickerMode === "Month" ? (
              <View>
                <View style={styles.yearHeader}>
                  <Pressable onPress={() => setSelectedYear((y) => y - 1)} style={styles.yearNav}><Text style={styles.yearNavText}>‹</Text></Pressable>
                  <Text style={styles.yearTitle}>{selectedYear}</Text>
                  <Pressable onPress={() => setSelectedYear((y) => y + 1)} style={styles.yearNav}><Text style={styles.yearNavText}>›</Text></Pressable>
                </View>
                <View style={styles.monthGrid}>
                  {MONTH_OPTIONS.map((m, idx) => {
                    const active = idx === selectedMonthIndex;
                    return (
                      <Pressable key={m} style={styles.monthCell} onPress={() => { setSelectedMonthIndex(idx); setMonth(`${m} ${selectedYear}`); }}>
                        <Text style={[styles.monthCellText, active && styles.monthCellTextActive]}>{m.slice(0,3)}</Text>
                        <View style={[styles.selectionLine, active && styles.selectionLineActive]} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {pickerMode === "Year" ? (
              <View style={styles.yearGrid}>
                {YEARS.map((y) => {
                  const active = y === selectedYear;
                  return (
                    <Pressable key={y} style={styles.yearCell} onPress={() => { setSelectedYear(y); setMonth(`${MONTH_OPTIONS[selectedMonthIndex]} ${y}`); }}>
                      <Text style={[styles.yearCellText, active && styles.yearCellTextActive]}>{y}</Text>
                      <View style={[styles.selectionLine, active && styles.selectionLineActive]} />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.pickerActions}>
              <Pressable style={styles.textActionBtn} onPress={() => { setMonth("All Months"); setMonthOpen(false); }}>
                <Text style={styles.todayBtnText}>All Months</Text>
              </Pressable>
              <Pressable style={styles.textActionBtn} onPress={() => setMonthOpen(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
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
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 24, fontWeight: "800", color: colors.text },
  headerActions: { flexDirection: "row", gap: 8 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  iconBtnActive: { backgroundColor: colors.surface, borderColor: colors.primary },
  content: { paddingHorizontal: 20, paddingBottom: 28 },
  monthSummaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10, marginTop: 2 },
  monthSummaryLabel: { fontSize: 15, fontWeight: "800", color: colors.text },
  monthSummaryTotals: { alignItems: "flex-end" },
  totalAdd: { fontSize: 16, fontWeight: "800", color: "#22A06A" },
  totalMinus: { fontSize: 15, fontWeight: "800", color: "#DC4A4A", marginTop: 2 },
  monthSeparator: { height: 1, backgroundColor: colors.border, marginBottom: 12 },
  searchBar: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, height: 44, marginBottom: 12 },
  searchInput: { flex: 1, fontSize: 14, color: colors.text },
  filtersRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  filterBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  filterBtnText: { fontSize: 13, fontWeight: "600", color: colors.text },
  bulkRow: { flexDirection: "row", gap: 8, marginBottom: 12, flexWrap: "wrap" },
  bulkBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  bulkBtnDanger: { backgroundColor: "#FDECEC", borderColor: "#F3CACA" },
  bulkBtnText: { fontSize: 12, fontWeight: "700", color: colors.text },
  bulkBtnTextDanger: { color: "#DC4A4A" },
  group: { marginBottom: 10 },
  dateRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  dateLabel: { fontSize: 13, fontWeight: "700", color: colors.textMuted },
  dayTotals: { alignItems: "flex-end" },
  dayTotalAdd: { fontSize: 13, fontWeight: "800", color: "#22A06A" },
  dayTotalMinus: { fontSize: 12, fontWeight: "800", color: "#DC4A4A", marginTop: 1 },
  dayGroupCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 14, overflow: "hidden" },
  itemWrap: { marginBottom: 0 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.white, paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  itemRowExpanded: { borderBottomColor: colors.border },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.white },
  radioSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  catIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  catName: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.text },
  amount: { fontSize: 15, fontWeight: "800" },
  amountAdd: { color: "#22A06A" },
  amountMinus: { color: "#DC4A4A" },
  detailCardAttached: { backgroundColor: colors.white, borderTopWidth: 0, borderBottomWidth: 1, borderColor: colors.border, padding: 10 },
  addedAtRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 },
  addedAtText: { fontSize: 12, color: colors.textMuted, fontWeight: "500" },
  changeRowWrap: { flexDirection: "row", gap: 10 },
  changeCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10 },
  changeLabel: { fontSize: 11, color: colors.textMuted, fontWeight: "600", marginBottom: 2 },
  wasText: { fontSize: 15, fontWeight: "700", color: colors.textMuted },
  nowText: { fontSize: 15, fontWeight: "800", color: colors.text },
  leftCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10 },
  detailActions: { flexDirection: "row", justifyContent: "space-between", gap: 10, marginTop: 10 },
  entryActionBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  entryActionBtnDanger: { backgroundColor: "#FDECEC" },
  entryActionText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  entryActionTextDanger: { color: "#DC4A4A" },
  modalOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.35)" },
  centerModalOverlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.35)", padding: 20 },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16 },
  centerSheet: { width: "100%", maxWidth: 420, backgroundColor: colors.white, borderRadius: 20, padding: 16 },
  dragHandleArea: { alignItems: "center", paddingVertical: 8 },
  dragHandle: { width: 44, height: 5, borderRadius: 999, backgroundColor: "#D7DFDF" },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: colors.text, marginBottom: 10 },
  sheetRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#EDF2F2" },
  sheetRowText: { fontSize: 15, color: colors.text, fontWeight: "500" },
  sheetRowTextActive: { color: colors.primary, fontWeight: "800" },
  pickerTabs: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginBottom: 18 },
  pickerTabWrap: { flexDirection: "row", alignItems: "center" },
  pickerTab: { paddingHorizontal: 14, paddingVertical: 8, alignItems: "center" },
  pickerTabDivider: { width: 1, height: 18, backgroundColor: colors.border },
  pickerTabText: { fontSize: 14, fontWeight: "700", color: colors.textMuted },
  pickerTabTextActive: { color: colors.primary },
  pickerTabLine: { marginTop: 6, height: 2, width: "100%", backgroundColor: "transparent" },
  pickerTabLineActive: { backgroundColor: colors.primary },
  dayGrid: { flexDirection: "row", flexWrap: "wrap", gap: 4, justifyContent: "center" },
  dayCell: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  dayCellText: { fontSize: 14, fontWeight: "600", color: colors.text },
  dayCellTextActive: { color: colors.primary, fontWeight: "800" },
  selectionLine: { position: "absolute", bottom: 6, width: 16, height: 2, backgroundColor: "transparent", borderRadius: 1 },
  selectionLineActive: { backgroundColor: colors.primary },
  rangeHint: { fontSize: 13, fontWeight: "700", color: colors.text, marginBottom: 10, textAlign: "center" },
  rangeBg: { position: "absolute", left: 0, right: 0, top: 4, bottom: 4, backgroundColor: "transparent" },
  rangeBgActive: { backgroundColor: "rgba(46,125,107,0.12)" },
  rangeBgStart: { borderTopLeftRadius: 20, borderBottomLeftRadius: 20, backgroundColor: "rgba(46,125,107,0.18)" },
  rangeBgEnd: { borderTopRightRadius: 20, borderBottomRightRadius: 20, backgroundColor: "rgba(46,125,107,0.18)" },
  rangeBgSingle: { borderRadius: 20 },
  yearHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  yearNav: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  yearNavText: { fontSize: 20, color: colors.text, fontWeight: "700" },
  yearTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  monthGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 8 },
  monthCell: { width: "33.33%", paddingVertical: 12, alignItems: "center" },
  monthCellText: { fontSize: 15, fontWeight: "600", color: colors.text },
  monthCellTextActive: { color: colors.primary, fontWeight: "800" },
  yearGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 8 },
  yearCell: { width: "25%", paddingVertical: 12, alignItems: "center" },
  yearCellText: { fontSize: 15, fontWeight: "600", color: colors.text },
  yearCellTextActive: { color: colors.primary, fontWeight: "800" },
  pickerActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 18 },
  textActionBtn: { paddingVertical: 8, paddingHorizontal: 4 },
  todayBtnText: { fontSize: 14, fontWeight: "700", color: colors.primary },
  cancelBtnText: { fontSize: 14, fontWeight: "700", color: colors.textMuted },
});
}
