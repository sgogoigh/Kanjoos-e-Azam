import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DARK_COLORS, LIGHT_COLORS, type ThemePalette } from "../theme/colors";

export type MobileThemeMode = "light" | "dark";

interface MobileThemeCtx {
  mode: MobileThemeMode;
  colors: ThemePalette;
  setMode: (mode: MobileThemeMode) => void;
  toggleMode: () => void;
}

const KEY = "kanjoos_mobile_theme_v1";

const MobileThemeContext = createContext<MobileThemeCtx>({
  mode: "light",
  colors: LIGHT_COLORS,
  setMode: () => {},
  toggleMode: () => {},
});

export function MobileThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<MobileThemeMode>("light");

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((val) => {
        if (val === "dark" || val === "light") setModeState(val);
      })
      .catch(() => {});
  }, []);

  function setMode(next: MobileThemeMode) {
    setModeState(next);
    AsyncStorage.setItem(KEY, next).catch(() => {});
  }

  function toggleMode() {
    setMode(mode === "dark" ? "light" : "dark");
  }

  const colors = mode === "dark" ? DARK_COLORS : LIGHT_COLORS;
  return (
    <MobileThemeContext.Provider value={{ mode, colors, setMode, toggleMode }}>
      {children}
    </MobileThemeContext.Provider>
  );
}

export function useMobileTheme() {
  return useContext(MobileThemeContext);
}
