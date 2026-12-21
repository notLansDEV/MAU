import type { Entry } from "./types";
import { createBudgetEntry, deleteBudgetEntry, listBudgetEntries } from "@/db/repo";

type Listener = () => void;

let entries: Entry[] = [];
let loaded = false;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

function formatDateLabel(d: Date) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[d.getDay()]} ${d.getDate()}, ${months[d.getMonth()]}`;
}

function formatMonthLabel(d: Date) {
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  return `${months[d.getMonth()]} ${d.getFullYear()}`;
}

export const entriesStore = {
  get() {
    return entries;
  },
  async load() {
    try {
      const rows = await listBudgetEntries();
      entries = rows.map((r) => ({
        id: r.id,
        name: r.name,
        amount: r.amount,
        section: r.section as any,
        kind: r.kind as any,
        date: r.date,
        month: r.month,
        createdAt: r.createdAt,
      }));
      loaded = true;
      notify();
    } catch (e) {
      console.warn("Failed to load budget entries", e);
    }
  },
  set(next: Entry[] | ((prev: Entry[]) => Entry[])) {
    const prev = entries;
    entries = typeof next === "function" ? (next as (prev: Entry[]) => Entry[])(entries) : next;
    notify();

    // persist diff (best-effort)
    const prevIds = new Set(prev.map((e) => e.id));
    const nextIds = new Set(entries.map((e) => e.id));
    const added = entries.filter((e) => !prevIds.has(e.id));
    const removed = prev.filter((e) => !nextIds.has(e.id));
    const now = new Date();
    for (const e of added) {
      const createdAt = e.createdAt ? new Date(e.createdAt) : now;
      createBudgetEntry({
        id: e.id,
        name: e.name,
        amount: e.amount,
        section: e.section,
        kind: e.kind,
        date: e.date || formatDateLabel(createdAt),
        month: e.month || formatMonthLabel(createdAt),
        createdAt,
      }).catch((err) => console.warn("Failed to persist budget entry", err));
    }
    for (const e of removed) {
      deleteBudgetEntry(e.id).catch((err) => console.warn("Failed to delete budget entry", err));
    }
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
