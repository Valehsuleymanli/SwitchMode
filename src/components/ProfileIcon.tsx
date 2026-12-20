import React from "react";
import {
  Briefcase,
  Gamepad2,
  BookOpen,
  Code2,
  Music,
  Sparkles,
  Terminal,
  Globe,
  Monitor,
  Headphones,
} from "lucide-react";
import type { ProfileIconId } from "../types";

export const PROFILE_ICONS: ProfileIconId[] = [
  "briefcase",
  "gamepad",
  "book",
  "code",
  "music",
  "sparkles",
  "terminal",
  "globe",
  "monitor",
  "headphones",
];

export const PROFILE_COLORS = [
  "#0067C0",
  "#8B5CF6",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#EC4899",
  "#06B6D4",
  "#6366F1",
];

interface ProfileIconProps {
  icon: string;
  className?: string;
}

export const ProfileIcon: React.FC<ProfileIconProps> = ({
  icon,
  className = "w-4 h-4",
}) => {
  switch (icon) {
    case "briefcase":
      return <Briefcase className={className} />;
    case "gamepad":
      return <Gamepad2 className={className} />;
    case "book":
      return <BookOpen className={className} />;
    case "code":
      return <Code2 className={className} />;
    case "music":
      return <Music className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "terminal":
      return <Terminal className={className} />;
    case "globe":
      return <Globe className={className} />;
    case "monitor":
      return <Monitor className={className} />;
    case "headphones":
      return <Headphones className={className} />;
    default:
      return <Sparkles className={className} />;
  }
};
