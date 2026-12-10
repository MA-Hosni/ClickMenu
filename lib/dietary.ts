import { DIETARY_FLAGS } from "./types";
import type { DietaryFlag, MenuItem } from "./types";

export function toggleDietaryFlag(
  current: readonly DietaryFlag[],
  flag: DietaryFlag,
  checked: boolean,
): DietaryFlag[] {
  const selected = new Set(current);
  if (checked) selected.add(flag);
  else selected.delete(flag);
  return DIETARY_FLAGS.filter((entry) => selected.has(entry));
}

export function hasDietaryFlag(item: MenuItem, flag: DietaryFlag): boolean {
  return item.dietaryFlags.includes(flag);
}

export function filterVegetarianItems(items: readonly MenuItem[]): MenuItem[] {
  return items.filter((item) => hasDietaryFlag(item, "vegetarian"));
}

export function hasPlantBasedFlag(item: MenuItem): boolean {
  return hasDietaryFlag(item, "vegetarian") || hasDietaryFlag(item, "vegan");
}
