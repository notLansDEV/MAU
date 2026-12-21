import { getSetting, setSetting } from "@/db/repo";

const HIDDEN_BUILTIN_DISHES_KEY = "hidden_builtin_dishes";

export async function getHiddenBuiltinDishIds(): Promise<string[]> {
  try {
    const raw = await getSetting(HIDDEN_BUILTIN_DISHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function hideBuiltinDish(id: string) {
  const current = await getHiddenBuiltinDishIds();
  if (current.includes(id)) return;
  await setSetting(HIDDEN_BUILTIN_DISHES_KEY, JSON.stringify([...current, id]));
}

export async function isBuiltinDishHidden(id: string) {
  const current = await getHiddenBuiltinDishIds();
  return current.includes(id);
}
