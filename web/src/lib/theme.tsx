"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type ThemeMode = "light" | "dark";
/** What the user picked. "system" follows prefers-color-scheme; `theme` is always the resolved mode. */
export type ThemePreference = ThemeMode | "system";

interface ThemeContextValue {
  theme: ThemeMode;
  preference: ThemePreference;
  setTheme: (mode: ThemePreference) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = "kanjoos_theme_v1";

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  preference: "system",
  setTheme: () => {},
  toggleTheme: () => {},
});

const DARK_QUERY = "(prefers-color-scheme: dark)";

function systemTheme(): ThemeMode {
  return window.matchMedia && window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [preference, setPreference] = useState<ThemePreference>("system");

  function apply(mode: ThemeMode) {
    setThemeState(mode);
    document.documentElement.setAttribute("data-theme", mode);
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const pref: ThemePreference = saved === "dark" || saved === "light" ? saved : "system";
      setPreference(pref);
      apply(pref === "system" ? systemTheme() : pref);
    } catch {}
  }, []);

  useEffect(() => {
    if (preference !== "system" || !window.matchMedia) return;
    const query = window.matchMedia(DARK_QUERY);
    const follow = () => apply(query.matches ? "dark" : "light");
    query.addEventListener?.("change", follow);
    return () => query.removeEventListener?.("change", follow);
  }, [preference]);

  function setTheme(mode: ThemePreference) {
    setPreference(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
      apply(mode === "system" ? systemTheme() : mode);
    } catch {}
  }

  function toggleTheme() {
    setTheme(theme === "dark" ? "light" : "dark");
  }

  return <ThemeContext.Provider value={{ theme, preference, setTheme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
