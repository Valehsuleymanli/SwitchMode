import React, { useState, useEffect, useRef } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  Play,
  Loader2,
  Trash2,
  FolderOpen,
  ListChecks,
  Globe,
  Volume2,
  BellOff,
  Keyboard,
  ShieldCheck,
  RefreshCw,
  Plus,
  X,
  Search,
  Rocket,
  PowerOff,
  Check,
} from "lucide-react";
import type { AudioDevice, DndMode, Profile, RunningApp } from "../types";
import { PROFILE_COLORS, PROFILE_ICONS, ProfileIcon } from "./ProfileIcon";

type EditorTab = "launch" | "close" | "urls" | "audioDnd" | "shortcut";

interface ProfileEditorProps {
  profile: Profile;
  isActive: boolean;
  isActivating: boolean;
  canDelete: boolean;
  audioDevices: AudioDevice[];
  loadingAudio: boolean;
  t: (key: string, params?: Record<string, string | number>) => string;
  onSaveProfile: (updated: Profile) => Promise<void>;
  onDeleteProfile: (profileId: string) => Promise<void>;
  onActivateProfile: (profileId: string) => Promise<void>;
  onRefreshAudioDevices: () => Promise<void>;
  onLoadRunningApps: () => Promise<RunningApp[]>;
}

const QUICK_URLS = [
  { label: "GitHub", url: "https://github.com" },
  { label: "Notion", url: "https://www.notion.so" },
  { label: "YouTube", url: "https://www.youtube.com" },
  { label: "Gmail", url: "https://mail.google.com" },
  { label: "ChatGPT", url: "https://chatgpt.com" },
];

export const ProfileEditor: React.FC<ProfileEditorProps> = ({
  profile,
  isActive,
  isActivating,
  canDelete,
  audioDevices,
  loadingAudio,
  t,
  onSaveProfile,
  onDeleteProfile,
  onActivateProfile,
  onRefreshAudioDevices,
  onLoadRunningApps,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>("launch");
  const [draft, setDraft] = useState<Profile>(profile);
  const [showAppearance, setShowAppearance] = useState(false);
  const [savedPulse, setSavedPulse] = useState(false);

  // Inputs
  const [newCloseProcess, setNewCloseProcess] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [isRecordingShortcut, setIsRecordingShortcut] = useState(false);

  // Running Apps Modal
  const [runningModalMode, setRunningModalMode] = useState<"launch" | "close" | null>(null);
  const [runningApps, setRunningApps] = useState<RunningApp[]>([]);
  const [loadingRunning, setLoadingRunning] = useState(false);
  const [runningSearch, setRunningSearch] = useState("");

  const appearanceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(profile);
    setShowAppearance(false);
    setIsRecordingShortcut(false);
  }, [profile]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (appearanceRef.current && !appearanceRef.current.contains(e.target as Node)) {
        setShowAppearance(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const persist = async (updated: Profile) => {
    setDraft(updated);
    await onSaveProfile(updated);
    setSavedPulse(true);
    setTimeout(() => setSavedPulse(false), 1400);
  };

  // --- Launch Apps ---
  const handlePickExeFile = async () => {
    try {
      const selected = await openDialog({
        multiple: true,
        filters: [
          { name: "Windows Applications", extensions: ["exe", "lnk", "bat", "cmd"] },
        ],
      });
      if (!selected) return;

      const paths = Array.isArray(selected) ? selected : [selected];
      const nextItems = [...draft.launchApps];

      for (const filePath of paths) {
        if (nextItems.some((item) => item.path.toLowerCase() === filePath.toLowerCase())) {
          continue;
        }
        const fileName = filePath.split(/[\\/]/).pop() ?? "App";
        const displayName = fileName.replace(/\.(exe|lnk|bat|cmd)$/i, "");
        nextItems.push({
          name: displayName,
          path: filePath,
          args: [],
          skipIfRunning: true,
        });
      }

      await persist({ ...draft, launchApps: nextItems });
    } catch {
      // User cancelled or dialog unavailable
    }
  };

  const openRunningAppsPicker = async (mode: "launch" | "close") => {
    setRunningModalMode(mode);
    setRunningSearch("");
    setLoadingRunning(true);
    try {
      const apps = await onLoadRunningApps();
      setRunningApps(apps);
    } finally {
      setLoadingRunning(false);
    }
  };

  const handleAddFromRunning = async (app: RunningApp) => {
    if (runningModalMode === "launch") {
      if (draft.launchApps.some((a) => a.path.toLowerCase() === app.exePath.toLowerCase())) {
        return;
      }
      const displayName = app.name.replace(/\.exe$/i, "");
      await persist({
        ...draft,
        launchApps: [
          ...draft.launchApps,
          { name: displayName, path: app.exePath, args: [], skipIfRunning: true },
        ],
      });
    } else if (runningModalMode === "close") {
      const norm = app.name.toLowerCase().endsWith(".exe")
        ? app.name.toLowerCase()
        : `${app.name.toLowerCase()}.exe`;
      if (draft.closeApps.some((a) => a.processName.toLowerCase() === norm)) {
        return;
      }
      await persist({
        ...draft,
        closeApps: [
          ...draft.closeApps,
          { processName: norm, forceIfUnresponsive: false },
        ],
      });
    }
  };

  // --- Close Apps ---
  const handleAddManualCloseApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCloseProcess.trim();
    if (!trimmed) return;
    await persist({
      ...draft,
      closeApps: [
        ...draft.closeApps,
        { processName: trimmed, forceIfUnresponsive: false },
      ],
    });
    setNewCloseProcess("");
  };

  // --- URLs ---
  const handleAddUrl = async (urlValue?: string) => {
    const raw = (urlValue ?? newUrl).trim();
    if (!raw) return;
    const normalized =
      raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`;
    if (draft.urls.includes(normalized)) {
      setNewUrl("");
      return;
    }
    await persist({
      ...draft,
      urls: [...draft.urls, normalized],
    });
    if (!urlValue) setNewUrl("");
  };

  // --- Global Shortcut Recorder ---
  const handleShortcutKeyDown = async (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isRecordingShortcut) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === "Escape") {
      setIsRecordingShortcut(false);
      return;
    }

    const modifiers: string[] = [];
    if (e.ctrlKey) modifiers.push("Ctrl");
    if (e.altKey) modifiers.push("Alt");
    if (e.shiftKey) modifiers.push("Shift");

    const ignoredKeys = new Set(["Control", "Alt", "Shift", "Meta", "OS"]);
    if (ignoredKeys.has(e.key) || modifiers.length === 0) {
      return;
    }

    let keyLabel = e.key.toUpperCase();
    if (e.code.startsWith("Digit")) {
      keyLabel = e.code.replace("Digit", "");
    } else if (e.code.startsWith("Key")) {
      keyLabel = e.code.replace("Key", "");
    } else if (/^F\d{1,2}$/.test(e.key)) {
      keyLabel = e.key;
    } else if (keyLabel.length > 1) {
      return;
    }

    const combo = [...modifiers, keyLabel].join("+");
    setIsRecordingShortcut(false);
    await persist({ ...draft, shortcut: combo });
  };

  const tabs: { id: EditorTab; label: string; icon: React.ReactNode; count?: number }[] = [
    {
      id: "launch",
      label: t("tabs.launch"),
      icon: <Rocket className="w-3.5 h-3.5" />,
      count: draft.launchApps.length,
    },
    {
      id: "close",
      label: t("tabs.close"),
      icon: <PowerOff className="w-3.5 h-3.5" />,
      count: draft.closeApps.length,
    },
    {
      id: "urls",
      label: t("tabs.urls"),
      icon: <Globe className="w-3.5 h-3.5" />,
      count: draft.urls.length,
    },
    {
      id: "audioDnd",
      label: t("tabs.audioDnd"),
      icon: <Volume2 className="w-3.5 h-3.5" />,
    },
    {
      id: "shortcut",
      label: t("tabs.shortcut"),
      icon: <Keyboard className="w-3.5 h-3.5" />,
    },
  ];

  const filteredRunningApps = runningApps.filter(
    (app) =>
      app.name.toLowerCase().includes(runningSearch.toLowerCase()) ||
      app.exePath.toLowerCase().includes(runningSearch.toLowerCase())
  );

  return (
    <main className="flex-1 h-full flex flex-col min-w-0 bg-fluent-surfaceLight dark:bg-fluent-bgDark">
      {/* Top Profile Header + Prominent Activate CTA */}
      <header className="px-6 pt-5 pb-4 border-b border-fluent-borderLight dark:border-fluent-borderDark flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {/* Icon & Color Picker Trigger */}
          <div className="relative" ref={appearanceRef}>
            <button
              type="button"
              onClick={() => setShowAppearance((prev) => !prev)}
              className="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-sm hover:brightness-110 transition-all shrink-0"
              style={{ backgroundColor: draft.color }}
            >
              <ProfileIcon icon={draft.icon} className="w-5 h-5" />
            </button>

            {showAppearance && (
              <div className="absolute left-0 top-13 z-30 w-60 p-3 rounded-xl border border-fluent-borderLight dark:border-fluent-borderDark bg-white dark:bg-fluent-cardDark shadow-fluent-lg space-y-3">
                <div className="grid grid-cols-5 gap-1.5">
                  {PROFILE_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => persist({ ...draft, icon: ic })}
                      className={`p-2 rounded-lg flex items-center justify-center transition-colors ${
                        draft.icon === ic
                          ? "bg-fluent-accent/15 text-fluent-accent dark:bg-fluent-accentDark/20 dark:text-fluent-accentDark"
                          : "text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700"
                      }`}
                    >
                      <ProfileIcon icon={ic} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-neutral-200 dark:border-neutral-700">
                  {PROFILE_COLORS.map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onClick={() => persist({ ...draft, color: clr })}
                      className={`w-5 h-5 rounded-full transition-transform ${
                        draft.color === clr ? "scale-125 ring-2 ring-offset-1 ring-neutral-400" : ""
                      }`}
                      style={{ backgroundColor: clr }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Editable Profile Name */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                onBlur={() => {
                  if (draft.name.trim() && draft.name !== profile.name) {
                    persist(draft);
                  } else if (!draft.name.trim()) {
                    setDraft({ ...draft, name: profile.name });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                className="text-lg font-semibold bg-transparent border-b border-transparent hover:border-neutral-300 dark:hover:border-neutral-600 focus:border-fluent-accent dark:focus:border-fluent-accentDark focus:outline-none text-neutral-900 dark:text-white w-full max-w-[240px] truncate"
              />
              {isActive && (
                <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                  {t("app.active")}
                </span>
              )}
              {savedPulse && (
                <span className="text-[11px] text-neutral-400 flex items-center gap-1 shrink-0">
                  <Check className="w-3 h-3 text-emerald-500" />
                  {t("app.saved")}
                </span>
              )}
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
              {draft.launchApps.length} {t("tabs.launch").toLowerCase()} •{" "}
              {draft.closeApps.length} {t("tabs.close").toLowerCase()} •{" "}
              {draft.urls.length} {t("tabs.urls").toLowerCase()}
            </p>
          </div>
        </div>

        {/* Right Actions: Delete + Big Activate Button */}
        <div className="flex items-center gap-2 shrink-0">
          {canDelete && (
            <button
              type="button"
              title={t("app.deleteProfile")}
              onClick={() => onDeleteProfile(profile.id)}
              className="p-2.5 rounded-lg border border-fluent-borderLight dark:border-fluent-borderDark text-neutral-500 hover:text-red-500 hover:border-red-500/40 hover:bg-red-500/5 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            disabled={isActivating}
            onClick={() => onActivateProfile(profile.id)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm text-white shadow-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-60 transition-all"
            style={{ backgroundColor: draft.color }}
          >
            {isActivating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t("app.activating")}</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>{t("app.activate")}</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Section Tabs */}
      <nav className="px-6 pt-2.5 flex items-center gap-1 border-b border-fluent-borderLight dark:border-fluent-borderDark overflow-x-auto">
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-t-md transition-colors whitespace-nowrap ${
                selected
                  ? "text-fluent-accent dark:text-fluent-accentDark"
                  : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.count === "number" && tab.count > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-neutral-200/80 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-200">
                  {tab.count}
                </span>
              )}
              {selected && (
                <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-fluent-accent dark:bg-fluent-accentDark" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Tab Content Area */}
      <section className="flex-1 overflow-y-auto p-6">
        {/* 1. LAUNCH APPS */}
        {activeTab === "launch" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">{t("launch.title")}</h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {t("launch.subtitle")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePickExeFile}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-fluent-accent text-white hover:brightness-110 transition-all"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{t("launch.pickFile")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openRunningAppsPicker("launch")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-fluent-borderLight dark:border-fluent-borderDark bg-white dark:bg-fluent-cardDark hover:bg-neutral-50 dark:hover:bg-neutral-700/60 transition-colors"
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>{t("launch.pickRunning")}</span>
                </button>
              </div>
            </div>

            {draft.launchApps.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                {t("launch.empty")}
              </div>
            ) : (
              <div className="space-y-2">
                {draft.launchApps.map((app, index) => (
                  <div
                    key={`${app.path}-${index}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-fluent-borderLight dark:border-fluent-borderDark bg-fluent-cardLight dark:bg-fluent-cardDark"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{app.name}</p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate font-mono">
                        {app.path}
                      </p>
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-300 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={app.skipIfRunning}
                        onChange={(e) => {
                          const next = draft.launchApps.map((item, i) =>
                            i === index
                              ? { ...item, skipIfRunning: e.target.checked }
                              : item
                          );
                          persist({ ...draft, launchApps: next });
                        }}
                        className="rounded border-neutral-400 text-fluent-accent focus:ring-0"
                      />
                      <span>{t("launch.skipIfRunning")}</span>
                    </label>
                    <button
                      type="button"
                      title={t("launch.remove")}
                      onClick={() => {
                        const next = draft.launchApps.filter((_, i) => i !== index);
                        persist({ ...draft, launchApps: next });
                      }}
                      className="p-1.5 rounded-md text-neutral-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. CLOSE APPS */}
        {activeTab === "close" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">{t("close.title")}</h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {t("close.subtitle")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openRunningAppsPicker("close")}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-fluent-borderLight dark:border-fluent-borderDark bg-white dark:bg-fluent-cardDark hover:bg-neutral-50 dark:hover:bg-neutral-700/60 transition-colors"
              >
                <ListChecks className="w-3.5 h-3.5" />
                <span>{t("close.pickRunning")}</span>
              </button>
            </div>

            <form onSubmit={handleAddManualCloseApp} className="flex gap-2">
              <input
                type="text"
                value={newCloseProcess}
                onChange={(e) => setNewCloseProcess(e.target.value)}
                placeholder={t("close.placeholder")}
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-fluent-borderLight dark:border-fluent-borderDark bg-white dark:bg-fluent-cardDark focus:outline-none focus:border-fluent-accent dark:focus:border-fluent-accentDark"
              />
              <button
                type="submit"
                className="flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-medium bg-fluent-accent text-white hover:brightness-110 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t("close.add")}</span>
              </button>
            </form>

            {draft.closeApps.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 p-7 text-center text-xs text-neutral-500 dark:text-neutral-400">
                {t("close.empty")}
              </div>
            ) : (
              <div className="space-y-2">
                {draft.closeApps.map((item, index) => (
                  <div
                    key={`${item.processName}-${index}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-fluent-borderLight dark:border-fluent-borderDark bg-fluent-cardLight dark:bg-fluent-cardDark"
                  >
                    <span className="text-xs font-mono font-medium truncate">
                      {item.processName}
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      <label className="flex items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.forceIfUnresponsive}
                          onChange={(e) => {
                            const next = draft.closeApps.map((c, i) =>
                              i === index
                                ? { ...c, forceIfUnresponsive: e.target.checked }
                                : c
                            );
                            persist({ ...draft, closeApps: next });
                          }}
                          className="rounded border-neutral-400 text-fluent-accent focus:ring-0"
                        />
                        <span>{t("close.forceClose")}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const next = draft.closeApps.filter((_, i) => i !== index);
                          persist({ ...draft, closeApps: next });
                        }}
                        className="p-1.5 rounded-md text-neutral-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Safelist Notice */}
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t("close.safelistNotice")}</span>
            </div>
          </div>
        )}

        {/* 3. URLS */}
        {activeTab === "urls" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold">{t("urls.title")}</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {t("urls.subtitle")}
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddUrl();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder={t("urls.placeholder")}
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-fluent-borderLight dark:border-fluent-borderDark bg-white dark:bg-fluent-cardDark focus:outline-none focus:border-fluent-accent dark:focus:border-fluent-accentDark"
              />
              <button
                type="submit"
                className="flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-medium bg-fluent-accent text-white hover:brightness-110 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t("urls.add")}</span>
              </button>
            </form>

            {/* Quick preset chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 mr-1">
                {t("urls.quickAdd")}
              </span>
              {QUICK_URLS.map((q) => (
                <button
                  key={q.url}
                  type="button"
                  onClick={() => handleAddUrl(q.url)}
                  className="px-2.5 py-1 rounded-full text-[11px] border border-fluent-borderLight dark:border-fluent-borderDark bg-white dark:bg-fluent-cardDark hover:border-fluent-accent dark:hover:border-fluent-accentDark transition-colors"
                >
                  + {q.label}
                </button>
              ))}
            </div>

            {draft.urls.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 p-7 text-center text-xs text-neutral-500 dark:text-neutral-400">
                {t("urls.empty")}
              </div>
            ) : (
              <div className="space-y-2">
                {draft.urls.map((url, index) => (
                  <div
                    key={`${url}-${index}`}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-fluent-borderLight dark:border-fluent-borderDark bg-fluent-cardLight dark:bg-fluent-cardDark"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Globe className="w-3.5 h-3.5 text-fluent-accent dark:text-fluent-accentDark shrink-0" />
                      <span className="text-xs truncate">{url}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = draft.urls.filter((_, i) => i !== index);
                        persist({ ...draft, urls: next });
                      }}
                      className="p-1 rounded-md text-neutral-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. AUDIO & DND */}
        {activeTab === "audioDnd" && (
          <div className="space-y-4">
            {/* Audio Output Device */}
            <div className="p-4 rounded-xl border border-fluent-borderLight dark:border-fluent-borderDark bg-fluent-cardLight dark:bg-fluent-cardDark space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-fluent-accent dark:text-fluent-accentDark" />
                    {t("audioDnd.audioTitle")}
                  </h3>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {t("audioDnd.audioSubtitle")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRefreshAudioDevices}
                  disabled={loadingAudio}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium border border-fluent-borderLight dark:border-fluent-borderDark hover:bg-neutral-100 dark:hover:bg-neutral-700/60 transition-colors"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingAudio ? "animate-spin" : ""}`} />
                  <span>{t("audioDnd.refreshDevices")}</span>
                </button>
              </div>

              <select
                value={draft.audioDeviceId ?? ""}
                onChange={(e) => {
                  const id = e.target.value || null;
                  const found = audioDevices.find((d) => d.id === id);
                  persist({
                    ...draft,
                    audioDeviceId: id,
                    audioDeviceName: found ? found.name : null,
                  });
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-fluent-borderLight dark:border-fluent-borderDark bg-white dark:bg-[#222222] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-fluent-accent dark:focus:border-fluent-accentDark"
              >
                <option value="">{t("audioDnd.noChange")}</option>
                {audioDevices.map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.name} {dev.isDefault ? `(${t("audioDnd.defaultTag")})` : ""}
                  </option>
                ))}
              </select>

              {/* Master Volume Slider */}
              <div className="pt-2 border-t border-fluent-borderLight dark:border-fluent-borderDark space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-medium">{t("audioDnd.volumeEnable")}</span>
                  <input
                    type="checkbox"
                    checked={draft.volume !== null}
                    onChange={(e) => {
                      persist({
                        ...draft,
                        volume: e.target.checked ? 65 : null,
                      });
                    }}
                    className="rounded border-neutral-400 text-fluent-accent focus:ring-0"
                  />
                </label>

                {draft.volume !== null && (
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={draft.volume}
                      onChange={(e) =>
                        setDraft({ ...draft, volume: Number(e.target.value) })
                      }
                      onMouseUp={() => persist(draft)}
                      onTouchEnd={() => persist(draft)}
                      className="flex-1 cursor-pointer"
                    />
                    <span className="w-10 text-right text-xs font-semibold tabular-nums">
                      {draft.volume}%
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Focus Assist / Do Not Disturb */}
            <div className="p-4 rounded-xl border border-fluent-borderLight dark:border-fluent-borderDark bg-fluent-cardLight dark:bg-fluent-cardDark space-y-3">
              <div>
                <h3 className="text-xs font-semibold flex items-center gap-1.5">
                  <BellOff className="w-4 h-4 text-fluent-accent dark:text-fluent-accentDark" />
                  {t("audioDnd.dndTitle")}
                </h3>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {t("audioDnd.dndSubtitle")}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: "unchanged", label: t("audioDnd.dndUnchanged") },
                    { value: "enable", label: t("audioDnd.dndEnable") },
                    { value: "disable", label: t("audioDnd.dndDisable") },
                  ] as { value: DndMode; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => persist({ ...draft, dndMode: opt.value })}
                    className={`py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
                      draft.dndMode === opt.value
                        ? "border-fluent-accent dark:border-fluent-accentDark bg-fluent-accent/10 dark:bg-fluent-accentDark/15 text-fluent-accent dark:text-fluent-accentDark"
                        : "border-fluent-borderLight dark:border-fluent-borderDark bg-white dark:bg-[#222222] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 5. GLOBAL SHORTCUT */}
        {activeTab === "shortcut" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold">{t("shortcut.title")}</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {t("shortcut.subtitle")}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-fluent-borderLight dark:border-fluent-borderDark bg-fluent-cardLight dark:bg-fluent-cardDark space-y-3">
              <div
                tabIndex={0}
                onKeyDown={handleShortcutKeyDown}
                onClick={() => setIsRecordingShortcut(true)}
                onBlur={() => setIsRecordingShortcut(false)}
                className={`p-4 rounded-lg border-2 text-center cursor-pointer transition-all outline-none ${
                  isRecordingShortcut
                    ? "border-fluent-accent dark:border-fluent-accentDark bg-fluent-accent/5 dark:bg-fluent-accentDark/10"
                    : "border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-400 dark:hover:border-neutral-500"
                }`}
              >
                {isRecordingShortcut ? (
                  <p className="text-xs font-medium text-fluent-accent dark:text-fluent-accentDark animate-pulse">
                    {t("shortcut.recording")}
                  </p>
                ) : draft.shortcut ? (
                  <div className="flex items-center justify-center gap-1.5">
                    {draft.shortcut.split("+").map((keyPart) => (
                      <kbd
                        key={keyPart}
                        className="px-2.5 py-1 text-xs font-mono font-semibold rounded-md bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 shadow-xs"
                      >
                        {keyPart}
                      </kbd>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {t("shortcut.record")}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {t("shortcut.hint")}
                </p>
                {draft.shortcut && (
                  <button
                    type="button"
                    onClick={() => persist({ ...draft, shortcut: null })}
                    className="px-3 py-1.5 rounded-md text-xs font-medium text-red-500 hover:bg-red-500/10 transition-colors shrink-0"
                  >
                    {t("shortcut.clear")}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Running Apps Picker Modal */}
      {runningModalMode && (
        <div className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[80vh] flex flex-col rounded-2xl border border-fluent-borderLight dark:border-fluent-borderDark bg-white dark:bg-fluent-cardDark shadow-fluent-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-fluent-borderLight dark:border-fluent-borderDark flex items-center justify-between">
              <h3 className="text-sm font-semibold">{t("runningModal.title")}</h3>
              <button
                type="button"
                onClick={() => setRunningModalMode(null)}
                className="p-1 rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-fluent-borderLight dark:border-fluent-borderDark">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={runningSearch}
                  onChange={(e) => setRunningSearch(e.target.value)}
                  placeholder={t("runningModal.searchPlaceholder")}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-fluent-borderLight dark:border-fluent-borderDark bg-neutral-50 dark:bg-[#222222] focus:outline-none focus:border-fluent-accent dark:focus:border-fluent-accentDark"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {loadingRunning ? (
                <div className="py-10 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-fluent-accent dark:text-fluent-accentDark" />
                </div>
              ) : filteredRunningApps.length === 0 ? (
                <p className="py-8 text-center text-xs text-neutral-500">
                  {t("runningModal.empty")}
                </p>
              ) : (
                filteredRunningApps.map((app) => {
                  const alreadyAdded =
                    runningModalMode === "launch"
                      ? draft.launchApps.some(
                          (a) => a.path.toLowerCase() === app.exePath.toLowerCase()
                        )
                      : draft.closeApps.some(
                          (a) =>
                            a.processName.toLowerCase() === app.name.toLowerCase() ||
                            a.processName.toLowerCase() ===
                              `${app.name.toLowerCase()}.exe`
                        );

                  return (
                    <div
                      key={`${app.pid}-${app.name}`}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-fluent-borderLight dark:border-fluent-borderDark bg-fluent-cardLight dark:bg-[#252525]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{app.name}</p>
                        <p className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate font-mono">
                          {app.exePath}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => handleAddFromRunning(app)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors shrink-0 ${
                          alreadyAdded
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-default"
                            : "bg-fluent-accent text-white hover:brightness-110"
                        }`}
                      >
                        {alreadyAdded ? t("runningModal.added") : t("runningModal.add")}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-fluent-borderLight dark:border-fluent-borderDark flex justify-end">
              <button
                type="button"
                onClick={() => setRunningModalMode(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-fluent-borderLight dark:border-fluent-borderDark hover:bg-neutral-100 dark:hover:bg-neutral-700/60"
              >
                {t("runningModal.close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
