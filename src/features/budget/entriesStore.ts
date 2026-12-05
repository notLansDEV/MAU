import { INITIAL_ENTRIES } from "./constants";
import type { Entry } from "./types";
import { createBudgetEntry, deleteBudgetEntry, listBudgetEntries } from "@/db/repo";

type Listener = () => void;

let entries: Entry[] = [...INITIAL_ENTRIES];
let loaded = false;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

export const entriesStore = {
  get() {
    return entries;
  },
  async load() {
    try {
      const rows = await listBudgetEntries();
      if (rows.length > 0) {
        entries = rows.map((r) => ({
          id: r.id,
          name: r.name,
          amount: r.amount,
          section: r.section as any,
          kind: r.kind as any,
        }));
      } else if (!loaded) {
        // seed defaults
        const now = new Date();
        for (const e of INITIAL_ENTRIES) {
          await createBudgetEntry({
            id: e.id,
            name: e.name,
            amount: e.amount,
            section: e.section,
            kind: e.kind,
            date: "Sat 5, Dec",
            month: "December 2026",
            createdAt: now,
          });
        }
        entries = [...INITIAL_ENTRIES];
      }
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
      createBudgetEntry({
        id: e.id,
        name: e.name,
        amount: e.amount,
        section: e.section,
        kind: e.kind,
        date: "Sat 5, Dec",
        month: "December 2026",
        createdAt: now,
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
