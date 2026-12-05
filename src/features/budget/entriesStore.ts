import { INITIAL_ENTRIES } from "./constants";
import type { Entry } from "./types";

type Listener = () => void;

let entries: Entry[] = [...INITIAL_ENTRIES];
const listeners = new Set<Listener>();

export const entriesStore = {
  get() {
    return entries;
  },
  set(next: Entry[] | ((prev: Entry[]) => Entry[])) {
    entries = typeof next === "function" ? (next as (prev: Entry[]) => Entry[])(entries) : next;
    listeners.forEach((l) => l());
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
