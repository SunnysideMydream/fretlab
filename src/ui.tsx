import { type CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
export function Icon({
  icon: I,
  label,
  action,
  active = false,
  disabled = false,
  size = 18,
}: {
  icon: LucideIcon;
  label: string;
  action: () => void;
  active?: boolean;
  disabled?: boolean;
  size?: number;
}) {
  return (
    <button
      className={"icon " + (active ? "active" : "")}
      title={label}
      aria-label={label}
      onClick={action}
      disabled={disabled}
    >
      <I size={size} />
    </button>
  );
}
export function Slider({
  value,
  set,
  label,
  max = 1,
  color = "var(--mint)",
  min = 0,
}: {
  value: number;
  set: (v: number) => void;
  label: string;
  max?: number;
  color?: string;
  min?: number;
}) {
  return (
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step="0.001"
      value={value}
      onChange={(e) => set(+e.target.value)}
      style={
        {
          "--fill": ((value - min) / (max - min)) * 100 + "%",
          "--ink": color,
        } as CSSProperties
      }
    />
  );
}
export function time(t: number) {
  return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}
