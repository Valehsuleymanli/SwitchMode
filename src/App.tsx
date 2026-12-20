import React, { useEffect, useState, useCallback, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Plus, Layers } from "lucide-react";
import { Sidebar } from "./components/Sidebar";
import { ProfileEditor } from "./components/ProfileEditor";
import { Toast } from "./components/Toast";
import { createTranslator, type Language } from "./i18n";
import { PROFILE_COLORS, PROFILE_ICONS } from "./components/ProfileIcon";
import type {
  AppConfig,
  AudioDevice,
  Profile,
  RunningApp,
  SwitchResult,
  ToastMessage,
} from "./types";

export const App: React.FC = () => {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [activatingProfileId, setActivatingProfileId] = useState<string | null>(null);
  const [audioDevices, setAudioDevices] = useState<AudioDevice[]>([]);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const language: Language = config?.settings.language ?? "az";
  const theme: "dark" | "light" = config?.settings.theme ?? "dark";
  const t = useMemo(() => createTranslator(language), [language]);

  const pushToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 6000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const buildSummaryText = useCallback(
    (res: SwitchResult): string => {
      const parts: string[] = [];
      if (res.appsLaunched.length > 0) {
        parts.push(t("toast.appsLaunched", { count: res.appsLaunched.length }));
      }
      if (res.appsSkipped.length > 0) {
        parts.push(t("toast.appsSkipped", { count: res.appsSkipped.length }));
      }
      if (res.appsClosed.length > 0) {
        parts.push(t("toast.appsClosed", { count: res.appsClosed.length }));
      }
      if (res.urlsOpened > 0) {
        parts.push(t("toast.urlsOpened", { count: res.urlsOpened }));
      }
      if (res.audioSwitchedTo) {
        parts.push(t("toast.audioSwitched", { device: res.audioSwitchedTo }));
      }
      if (res.volumeSetTo !== null) {
        parts.push(t("toast.volumeSet", { volume: res.volumeSetTo }));
      }
      if (res.dndStatus?.startsWith("enabled")) {
        parts.push(t("toast.dndEnabled"));
      } else if (res.dndStatus?.startsWith("disabled")) {
        parts.push(t("toast.dndDisabled"));
      }

      return parts.length > 0 ? parts.join(", ") : t("toast.noActions");
    },
    [t]
  );

  // Sync Tailwind dark class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  const loadAudioDevices = useCallback(async () => {
    setLoadingAudio(true);
    try {
      const devices = await invoke<AudioDevice[]>("get_audio_devices");
      setAudioDevices(devices);
    } catch {
      setAudioDevices([]);
    } finally {
      setLoadingAudio(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    (async () => {
      try {
        const cfg = await invoke<AppConfig>("get_config");
        setConfig(cfg);
        setSelectedProfileId(
          cfg.settings.activeProfileId ?? cfg.profiles[0]?.id ?? null
        );
      } catch (err) {
        pushToast({
          type: "error",
          title: "SwitchMode",
          description: String(err),
        });
      }
    })();
    loadAudioDevices();
  }, [loadAudioDevices, pushToast]);

  // Listen for profile activation triggered from System Tray or Global Shortcuts
  useEffect(() => {
    let unlisten: (() => void) | undefined;

    listen<SwitchResult>("profile-activated", (event) => {
      const res = event.payload;
      setConfig((prev) =>
        prev
          ? {
              ...prev,
              settings: { ...prev.settings, activeProfileId: res.profileId },
            }
          : prev
      );
      pushToast({
        type: res.warnings.length > 0 ? "warning" : "success",
        title: t("toast.modeActive", { name: res.profileName }),
        description: buildSummaryText(res),
        warnings: res.warnings.length > 0 ? res.warnings : undefined,
      });
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, [buildSummaryText, pushToast, t]);

  const handleSaveProfile = async (updated: Profile) => {
    try {
      const nextCfg = await invoke<AppConfig>("save_profile", { profile: updated });
      setConfig(nextCfg);
    } catch (err) {
      pushToast({
        type: "error",
        title: t("toast.errorTitle"),
        description: String(err),
      });
    }
  };

  const handleCreateProfile = async () => {
    if (!config) return;
    const idx = config.profiles.length;
    const newProfile: Profile = {
      id: `profile-${Date.now()}`,
      name: `${t("app.defaultNewProfileName")} ${idx + 1}`,
      icon: PROFILE_ICONS[idx % PROFILE_ICONS.length],
      color: PROFILE_COLORS[idx % PROFILE_COLORS.length],
      launchApps: [],
      closeApps: [],
      urls: [],
      audioDeviceId: null,
      audioDeviceName: null,
      volume: null,
      dndMode: "unchanged",
      shortcut: null,
    };

    try {
      const nextCfg = await invoke<AppConfig>("save_profile", { profile: newProfile });
      setConfig(nextCfg);
      setSelectedProfileId(newProfile.id);
    } catch (err) {
      pushToast({
        type: "error",
        title: t("toast.errorTitle"),
        description: String(err),
      });
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    if (!config) return;
    try {
      const nextCfg = await invoke<AppConfig>("delete_profile", { profileId });
      setConfig(nextCfg);
      setSelectedProfileId(nextCfg.profiles[0]?.id ?? null);
    } catch (err) {
      pushToast({
        type: "error",
        title: t("toast.errorTitle"),
        description: String(err),
      });
    }
  };

  const handleActivateProfile = async (profileId: string) => {
    setActivatingProfileId(profileId);
    try {
      await invoke<SwitchResult>("activate_profile", { profileId });
      // Toast & active state are updated via the 'profile-activated' event emitted by backend
    } catch (err) {
      pushToast({
        type: "error",
        title: t("toast.errorTitle"),
        description: String(err),
      });
    } finally {
      setActivatingProfileId(null);
    }
  };

  const handleUpdateSettings = async (patch: Partial<AppConfig["settings"]>) => {
    if (!config) return;
    const nextSettings = { ...config.settings, ...patch };
    try {
      const nextCfg = await invoke<AppConfig>("update_settings", {
        settings: nextSettings,
      });
      setConfig(nextCfg);
    } catch (err) {
      pushToast({
        type: "error",
        title: t("toast.errorTitle"),
        description: String(err),
      });
    }
  };

  const handleLoadRunningApps = async (): Promise<RunningApp[]> => {
    try {
      return await invoke<RunningApp[]>("get_running_apps");
    } catch {
      return [];
    }
  };

  if (!config) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-fluent-bgLight dark:bg-fluent-bgDark text-neutral-500 text-xs">
        SwitchMode...
      </div>
    );
  }

  const selectedProfile =
    config.profiles.find((p) => p.id === selectedProfileId) ??
    config.profiles[0] ??
    null;

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-fluent-bgLight dark:bg-fluent-bgDark text-neutral-900 dark:text-neutral-100">
      <Sidebar
        profiles={config.profiles}
        selectedProfileId={selectedProfile?.id ?? null}
        activeProfileId={config.settings.activeProfileId}
        activatingProfileId={activatingProfileId}
        theme={theme}
        language={language}
        t={t}
        onSelectProfile={setSelectedProfileId}
        onQuickActivate={handleActivateProfile}
        onCreateProfile={handleCreateProfile}
        onToggleTheme={() =>
          handleUpdateSettings({ theme: theme === "dark" ? "light" : "dark" })
        }
        onChangeLanguage={(lang) => handleUpdateSettings({ language: lang })}
      />

      {selectedProfile ? (
        <ProfileEditor
          profile={selectedProfile}
          isActive={config.settings.activeProfileId === selectedProfile.id}
          isActivating={activatingProfileId === selectedProfile.id}
          canDelete={true}
          audioDevices={audioDevices}
          loadingAudio={loadingAudio}
          t={t}
          onSaveProfile={handleSaveProfile}
          onDeleteProfile={handleDeleteProfile}
          onActivateProfile={handleActivateProfile}
          onRefreshAudioDevices={loadAudioDevices}
          onLoadRunningApps={handleLoadRunningApps}
        />
      ) : (
        <main className="flex-1 h-full flex items-center justify-center p-8 bg-fluent-surfaceLight dark:bg-fluent-bgDark">
          <div className="max-w-sm text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-fluent-accent/10 dark:bg-fluent-accentDark/15 text-fluent-accent dark:text-fluent-accentDark flex items-center justify-center">
              <Layers className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                {t("app.emptyTitle")}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                {t("app.emptySubtitle")}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-fluent-accent text-white hover:brightness-110 active:scale-[0.98] shadow-sm transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>{t("app.createFirstProfile")}</span>
            </button>
          </div>
        </main>
      )}

      <Toast
        toasts={toasts}
        onDismiss={dismissToast}
        warningsTitle={t("toast.warningsTitle")}
      />
    </div>
  );
};

export default App;
