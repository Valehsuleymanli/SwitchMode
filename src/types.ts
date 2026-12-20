export interface AppLaunchItem {
  name: string;
  path: string;
  args: string[];
  skipIfRunning: boolean;
}

export interface AppCloseItem {
  processName: string;
  forceIfUnresponsive: boolean;
}

export type DndMode = "unchanged" | "enable" | "disable";

export type ProfileIconId =
  | "briefcase"
  | "gamepad"
  | "book"
  | "code"
  | "music"
  | "sparkles"
  | "terminal"
  | "globe"
  | "monitor"
  | "headphones";

export interface Profile {
  id: string;
  name: string;
  icon: string;
  color: string;
  launchApps: AppLaunchItem[];
  closeApps: AppCloseItem[];
  urls: string[];
  audioDeviceId: string | null;
  audioDeviceName: string | null;
  volume: number | null;
  dndMode: DndMode;
  shortcut: string | null;
}

export interface AppSettings {
  language: "az" | "en";
  theme: "dark" | "light";
  minimizeToTray: boolean;
  activeProfileId: string | null;
}

export interface AppConfig {
  version: number;
  settings: AppSettings;
  profiles: Profile[];
}

export interface AudioDevice {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface RunningApp {
  name: string;
  exePath: string;
  pid: number;
}

export interface SwitchResult {
  profileId: string;
  profileName: string;
  appsLaunched: string[];
  appsSkipped: string[];
  appsClosed: string[];
  urlsOpened: number;
  audioSwitchedTo: string | null;
  volumeSetTo: number | null;
  dndStatus: string | null;
  warnings: string[];
}

export interface ToastMessage {
  id: string;
  type: "success" | "warning" | "error" | "info";
  title: string;
  description: string;
  warnings?: string[];
}
