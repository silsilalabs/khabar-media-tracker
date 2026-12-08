export type Theme = "light" | "dark";
export type Route = "status" | "dashboard" | "sign-in";

export function themeFrom(value: unknown, prefersDark: boolean): Theme {
  if (value === "light" || value === "dark") return value;
  return prefersDark ? "dark" : "light";
}

export function routeFrom(hash: string): Route {
  if (hash === "#/dashboard") return "dashboard";
  if (hash === "#/sign-in") return "sign-in";
  return "status";
}

export function oppositeTheme(theme: Theme): Theme {
  return theme === "light" ? "dark" : "light";
}
