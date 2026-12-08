import type { IntervalId } from "./types";

export type IntervalSpec = {
  id: IntervalId;
  label: string;
  /** Yahoo chart interval used to fetch bars. 4h is aggregated from 1h. */
  yahoo: "1m" | "5m" | "15m" | "1h" | "1d" | "1wk" | "1mo";
  intraday: boolean;
  /** Null means the full history Yahoo publishes. */
  maxAgeSec: number | null;
  chunkSec: number;
  initialSec: number;
  note: string;
};

const DAY = 86400;

export const INTERVALS: readonly IntervalSpec[] = [
  {
    id: "1m",
    label: "1m",
    yahoo: "1m",
    intraday: true,
    maxAgeSec: 29 * DAY,
    chunkSec: 7 * DAY,
    initialSec: 5 * DAY,
    note: "1-minute bars cover about 30 days. Yahoo returns at most 8 days per request, so older bars load as you pan left.",
  },
  {
    id: "5m",
    label: "5m",
    yahoo: "5m",
    intraday: true,
    maxAgeSec: 58 * DAY,
    chunkSec: 25 * DAY,
    initialSec: 15 * DAY,
    note: "5-minute bars cover about 60 days. Older bars load as you pan left.",
  },
  {
    id: "15m",
    label: "15m",
    yahoo: "15m",
    intraday: true,
    maxAgeSec: 58 * DAY,
    chunkSec: 40 * DAY,
    initialSec: 30 * DAY,
    note: "15-minute bars cover about 60 days. Older bars load as you pan left.",
  },
  {
    id: "1h",
    label: "1h",
    yahoo: "1h",
    intraday: true,
    maxAgeSec: 728 * DAY,
    chunkSec: 120 * DAY,
    initialSec: 180 * DAY,
    note: "1-hour bars cover about 730 days. Older bars load as you pan left.",
  },
  {
    id: "4h",
    label: "4h",
    yahoo: "1h",
    intraday: true,
    maxAgeSec: 728 * DAY,
    chunkSec: 160 * DAY,
    initialSec: 240 * DAY,
    note: "4-hour bars are built from 1-hour bars (about 730 days), aligned to the US session at 4:00, 8:00, 9:30, 13:30, and 16:00 ET. Older bars load as you pan left.",
  },
  {
    id: "1D",
    label: "1D",
    yahoo: "1d",
    intraday: false,
    maxAgeSec: null,
    chunkSec: 0,
    initialSec: 0,
    note: "Daily bars are the full split-adjusted history Yahoo publishes, back to the first session.",
  },
  {
    id: "1W",
    label: "1W",
    yahoo: "1wk",
    intraday: false,
    maxAgeSec: null,
    chunkSec: 0,
    initialSec: 0,
    note: "Weekly bars are the full history Yahoo publishes.",
  },
  {
    id: "1M",
    label: "1M",
    yahoo: "1mo",
    intraday: false,
    maxAgeSec: null,
    chunkSec: 0,
    initialSec: 0,
    note: "Monthly bars are the full history Yahoo publishes. That series can start later than the first daily bar.",
  },
];

const BY_ID = new Map(INTERVALS.map((spec) => [spec.id, spec]));

export function isInterval(value: string): value is IntervalId {
  return BY_ID.has(value as IntervalId);
}

export function intervalSpec(id: IntervalId): IntervalSpec {
  const spec = BY_ID.get(id);
  if (!spec) throw new Error(`Unknown interval ${id}`);
  return spec;
}

/** How many recent bars to show before the user zooms out. */
export function initialVisibleBars(id: IntervalId): number {
  switch (id) {
    case "1m":
      return 240;
    case "5m":
      return 160;
    case "15m":
      return 130;
    case "1h":
      return 160;
    case "4h":
      return 140;
    case "1D":
      return 252;
    case "1W":
      return 156;
    case "1M":
      return 120;
  }
}
