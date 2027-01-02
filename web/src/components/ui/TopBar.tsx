"use client";

import { BookOpen, ChevronDown, Layers, Moon, Settings, Sun, Wrench } from "lucide-react";
import type { Destination } from "@/lib/routes";
import { LANGUAGE_NATIVE, visibleLanguageCodes } from "@/lib/languages";

interface Props {
  current: Destination;
  onNavigate: (dest: Destination) => void;
  labels: Record<Destination, string>;
  languageCode: string;
  onLanguageChange: (code: string) => void;
  languageBusy?: boolean;
  theme: "light" | "dark";
  themeLabels: { light: string; dark: string };
  onToggleTheme: () => void;
}

const ICONS = { ledger: BookOpen, buckets: Layers, tools: Wrench, settings: Settings } as const;
const ORDER: Destination[] = ["ledger", "buckets", "tools", "settings"];

export default function TopBar({ current, onNavigate, labels, languageCode, onLanguageChange, languageBusy, theme, themeLabels, onToggleTheme }: Props) {
  const codes = visibleLanguageCodes();
  if (!codes.includes(languageCode)) codes.unshift(languageCode);
  return (
    <header className="bar">
      <span className="wordmark" lang="en">
        Kanjoos-e-<b>Azam</b>
      </span>
      <nav className="tabs" aria-label="Main">
        {ORDER.map((dest) => {
          const Icon = ICONS[dest];
          return (
            <a
              key={dest}
              href={`#${dest}`}
              className="tab"
              aria-current={current === dest ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(dest);
              }}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
              {labels[dest]}
            </a>
          );
        })}
      </nav>
      <div className="bar-end">
        <label className="select-wrap">
          <span className="sr-only">Language</span>
          <select
            className="quiet lang-select"
            value={languageCode}
            disabled={languageBusy}
            onChange={(e) => onLanguageChange(e.target.value)}
          >
            {codes.map((code) => (
              <option key={code} value={code} lang={code}>
                {LANGUAGE_NATIVE[code] || code}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" size={16} strokeWidth={1.75} />
        </label>
        <button
          type="button"
          className="quiet"
          onClick={onToggleTheme}
          aria-label={theme === "dark" ? themeLabels.light : themeLabels.dark}
          title={theme === "dark" ? themeLabels.light : themeLabels.dark}
        >
          {theme === "dark" ? <Sun aria-hidden="true" size={18} strokeWidth={1.75} /> : <Moon aria-hidden="true" size={18} strokeWidth={1.75} />}
        </button>
      </div>
    </header>
  );
}
