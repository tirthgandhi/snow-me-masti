import {
  Bot, Cat, Dog, Flame, Flower2, Gamepad2, Ghost, Music, Pizza, Rocket, Star, Zap,
} from "lucide-react";
import { PLAYER_COLORS } from "@snow-me-masti/shared";

const ICONS = [Rocket, Star, Flame, Zap, Ghost, Cat, Dog, Bot, Music, Pizza, Gamepad2, Flower2];

export default function AvatarBadge({ colorIndex = 0, iconIndex = 0, size = "md", className = "" }) {
  const palette = PLAYER_COLORS[colorIndex % PLAYER_COLORS.length];
  const Icon = ICONS[iconIndex % ICONS.length];
  return (
    <span
      className={`avatar-badge avatar-${size} ${className}`}
      style={{ backgroundColor: palette.bg, boxShadow: `0 3px 0 ${shade(palette.bg)}` }}
      aria-hidden="true"
    >
      <Icon size={size === "sm" ? 15 : size === "lg" ? 28 : 20} strokeWidth={2.5} />
    </span>
  );
}

function shade(hex) {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((num >> 16) & 255) - 60);
  const g = Math.max(0, ((num >> 8) & 255) - 60);
  const b = Math.max(0, (num & 255) - 60);
  return `rgb(${r}, ${g}, ${b})`;
}
