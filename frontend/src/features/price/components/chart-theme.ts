import { ColorType, CrosshairMode, LineStyle, type ChartOptions, type DeepPartial, type Time } from "lightweight-charts";

/** Chart colors read from the CSS tokens so the canvas matches the rest of the UI. */
export interface ChartPalette {
  grid: string;
  text: string;
  muted: string;
  faint: string;
  border: string;
  surface2: string;
  surface3: string;
  up: string;
  down: string;
  mulligan: string;
  mono: string;
  sans: string;
}

export function readPalette(element: HTMLElement): ChartPalette {
  const styles = getComputedStyle(element);
  const cssVar = (name: string) => styles.getPropertyValue(name).trim();
  return {
    grid: "rgba(255, 255, 255, 0.07)",
    text: cssVar("--color-text"),
    muted: cssVar("--color-muted"),
    faint: cssVar("--color-faint"),
    border: cssVar("--color-border"),
    surface2: cssVar("--color-surface-2"),
    surface3: cssVar("--color-surface-3"),
    up: cssVar("--color-up"),
    down: cssVar("--color-down"),
    mulligan: cssVar("--color-mulligan"),
    mono: cssVar("--font-plex-mono") || "monospace",
    sans: cssVar("--font-inter") || "sans-serif",
  };
}

/** Hex "#rrggbb" plus alpha 0..1 to rgba(). */
export function alpha(hex: string, a: number): string {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const localTime = (time: Time, withSeconds = false) =>
  typeof time === "number"
    ? new Date(time * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: withSeconds ? "2-digit" : undefined })
    : String(time);

export function chartOptions(p: ChartPalette): DeepPartial<ChartOptions> {
  return {
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: "transparent" },
      textColor: p.muted,
      fontFamily: p.sans,
      fontSize: 11.5,
      attributionLogo: true,
    },
    grid: { vertLines: { color: "rgba(255,255,255,0.035)" }, horzLines: { color: p.grid } },
    rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.2 } },
    timeScale: {
      borderVisible: false,
      timeVisible: true,
      secondsVisible: false,
      rightOffset: 8,
      barSpacing: 7,
      tickMarkFormatter: (time: Time) => localTime(time),
    },
    localization: { timeFormatter: (time: Time) => localTime(time, true) },
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: { color: "rgba(47, 210, 122, 0.55)", style: LineStyle.Solid, width: 1, labelVisible: false },
      horzLine: { visible: false, labelVisible: false },
    },
  };
}
