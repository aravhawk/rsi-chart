import { nyParts } from "./time";
import type { IntervalId, Session } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const weekdayFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
});

const twoDecimals = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fourDecimals = new Intl.NumberFormat("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

export function isIntraday(interval: IntervalId): boolean {
  return interval === "1m" || interval === "5m" || interval === "15m" || interval === "1h" || interval === "4h";
}

export function formatPrice(value: number): string {
  return (Math.abs(value) >= 1 ? twoDecimals : fourDecimals).format(value);
}

export function formatRsi(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return twoDecimals.format(value);
}

export function formatBarTime(epoch: number, interval: IntervalId): string {
  const parts = nyParts(epoch);
  const date = `${weekdayFormat.format(new Date(epoch * 1000))}, ${MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
  if (!isIntraday(interval)) return date;
  const hh = String(parts.hour).padStart(2, "0");
  const mm = String(parts.minute).padStart(2, "0");
  return `${date} · ${hh}:${mm} ET`;
}

export function formatTick(epoch: number, interval: IntervalId, mark: "year" | "month" | "day" | "time"): string {
  const parts = nyParts(epoch);
  if (mark === "year") return String(parts.year);
  if (mark === "month") return MONTHS[parts.month - 1];
  if (!isIntraday(interval) || mark === "day") return `${MONTHS[parts.month - 1]} ${parts.day}`;
  return `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
}

export function sessionLabel(session: Session, interval: IntervalId): string | null {
  if (!isIntraday(interval) || session === "regular") return null;
  return session === "pre" ? "Pre-market" : "After hours";
}
