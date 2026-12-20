import React from "react";
import { Plus, Moon, Sun, Play, Zap } from "lucide-react";
import type { Profile } from "../types";
import type { Language } from "../i18n";
import { ProfileIcon } from "./ProfileIcon";

interface SidebarProps {
  profiles: Profile[];
  selectedProfileId: string | null;
  activeProfileId: string | null;
  activatingProfileId: string | null;
  theme: "dark" | "light";
  language: Language;
  t: (key: string, params?: Record<string, string | number>) => string;
  onSelectProfile: (id: string) => void;
  onQuickActivate: (id: string) => void;
  onCreateProfile: () => void;
  onToggleTheme: () => void;
  onChangeLanguage: (lang: Language) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  profiles,
  selectedProfileId,
  activeProfileId,
  activatingProfileId,
  theme,
  language,
  t,
  onSelectProfile,
  onQuickActivate,
  onCreateProfile,
  onToggleTheme,
  onChangeLanguage,
}) => {
  return (
    <aside className="w-[236px] shrink-0 h-full flex flex-col border-r border-fluent-borderLight dark:border-fluent-borderDark bg-fluent-bgLight/90 dark:bg-[#1C1C1C]">
      {/* Brand Header */}
      <div className="px-4 pt-4 pb-3 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#0067C0] to-[#0099BC] flex items-center justify-center text-white shadow-sm">
          <Zap className="w-4 h-4 fill-current" />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold tracking-tight leading-tight text-neutral-900 dark:text-neutral-100">
            {t("app.title")}
          </h1>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
            {t("app.subtitle")}
          </p>
        </div>
      </div>

      {/* Profiles List */}
      <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-1">
        {profiles.map((profile) => {
          const isSelected = profile.id === selectedProfileId;
          const isActive = profile.id === activeProfileId;
          const isActivating = profile.id === activatingProfileId;

          return (
            <div
              key={profile.id}
              onClick={() => onSelectProfile(profile.id)}
              className={`group relative flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition-all duration-150 ${
                isSelected
                  ? "bg-white dark:bg-fluent-cardDark shadow-fluent text-neutral-900 dark:text-white"
                  : "text-neutral-700 dark:text-neutral-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
              }`}
            >
              {/* Left Fluent Selection Pill */}
              {isSelected && (
                <span
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full"
                  style={{ backgroundColor: profile.color }}
                />
              )}

              {/* Icon Badge */}
              <div
                className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 text-white shadow-xs"
                style={{ backgroundColor: profile.color }}
              >
                <ProfileIcon icon={profile.icon} className="w-4 h-4" />
              </div>

              {/* Name & Shortcut */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-medium truncate">
                    {profile.name}
                  </span>
                  {isActive && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                      title={t("app.active")}
                    />
                  )}
                </div>
                {profile.shortcut && (
                  <span className="text-[10px] font-mono text-neutral-400 dark:text-neutral-500 block truncate">
                    {profile.shortcut}
                  </span>
                )}
              </div>

              {/* Quick 1-click activate button */}
              <button
                type="button"
                title={t("app.quickActivate")}
                disabled={isActivating}
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickActivate(profile.id);
                }}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-md text-neutral-500 hover:text-white hover:bg-fluent-accent dark:hover:bg-fluent-accentDark dark:hover:text-neutral-900 transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
              </button>
            </div>
          );
        })}

        {/* Add New Profile Button */}
        <button
          type="button"
          onClick={onCreateProfile}
          className="w-full mt-2 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-fluent-accent dark:hover:text-fluent-accentDark hover:border-fluent-accent/60 dark:hover:border-fluent-accentDark/60 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t("app.newProfile")}</span>
        </button>
      </div>

      {/* Footer: Theme & Language Controls */}
      <div className="p-3 border-t border-fluent-borderLight dark:border-fluent-borderDark space-y-2">
        <div className="flex items-center justify-between gap-2">
          {/* Theme Switcher */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === "dark" ? t("app.lightTheme") : t("app.darkTheme")}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-medium bg-white dark:bg-fluent-cardDark border border-fluent-borderLight dark:border-fluent-borderDark text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-700/60 transition-colors"
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-indigo-500" />
                <span>Dark</span>
              </>
            )}
          </button>

          {/* Language Switcher (AZ / EN) */}
          <div className="flex rounded-md p-0.5 bg-neutral-200/80 dark:bg-neutral-800 border border-fluent-borderLight dark:border-fluent-borderDark">
            {(["az", "en"] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => onChangeLanguage(lang)}
                className={`px-2 py-1 text-[11px] font-semibold uppercase rounded transition-colors ${
                  language === lang
                    ? "bg-white dark:bg-fluent-cardDark text-fluent-accent dark:text-fluent-accentDark shadow-xs"
                    : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200"
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[10px] text-center text-neutral-400 dark:text-neutral-500">
          {t("app.trayHint")}
        </p>
      </div>
    </aside>
  );
};
