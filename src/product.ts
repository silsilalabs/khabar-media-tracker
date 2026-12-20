import type { ThemeProviderProps } from "@silsilalabs/ui";

type Brand = NonNullable<ThemeProviderProps["brand"]>;

// Khabar uses the Cinema Claret brand palette from @silsilalabs/tokens.
export const product = {
  name: "Khabar",
  fullName: "Khabar",
  tagline:
    "What's up, what's new, and what you asked for on the Ghar media server.",
  brand: "khabar" as Brand,
  themeStorageKey: "khabar-theme",
} as const;
