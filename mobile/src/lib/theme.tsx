import React, { createContext, useContext, useEffect, useState } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LIGHT, tokensFor, type Tokens } from "../theme/tokens";

export type MobileThemeMode = "light" | "dark";
export type MobileThemePreference = MobileThemeMode | "system";

interface MobileThemeCtx {
  /** Resolved theme, after "system" is applied. */
  mode: MobileThemeMode;
  preference: MobileThemePreference;
  tokens: Tokens;
  setMode: (next: MobileThemePreference) => void;
}

const KEY = "kanjoos_mobile_theme_v1";

const MobileThemeContext = createContext<MobileThemeCtx>({
  mode: "light",
  preference: "system",
  tokens: LIGHT,
  setMode: () => {},
});

export function MobileThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<MobileThemePreference>("system");
  const system = useColorScheme();

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((val) => {
        if (val === "dark" || val === "light" || val === "system") setPreference(val);
      })
      .catch(() => {});
  }, []);

  function setMode(next: MobileThemePreference) {
    setPreference(next);
    AsyncStorage.setItem(KEY, next).catch(() => {});
  }

  const mode: MobileThemeMode = preference === "system" ? (system === "dark" ? "dark" : "light") : preference;
  return (
    <MobileThemeContext.Provider value={{ mode, preference, tokens: tokensFor(mode), setMode }}>
      {children}
    </MobileThemeContext.Provider>
  );
}

export function useMobileTheme() {
  return useContext(MobileThemeContext);
}
