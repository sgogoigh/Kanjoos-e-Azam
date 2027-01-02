import type { Feather } from "@expo/vector-icons";

export type IconName = React.ComponentProps<typeof Feather>["name"];

/** Category icons, for the bucket picker only. "other" has no glyph and shows the rupee sign as text. */
export const CATEGORY_ICONS: Record<string, IconName> = {
  food_delivery: "package",
  quick_commerce: "truck",
  groceries: "shopping-cart",
  dining: "coffee",
  commute: "navigation",
  bills: "file-text",
  shopping: "shopping-bag",
  entertainment: "film",
  health: "activity",
};
