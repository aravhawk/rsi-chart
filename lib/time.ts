const NY = "America/New_York";

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: NY,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export type NyParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

export function nyParts(epochSec: number): NyParts {
  const parts = partsFormat.formatToParts(new Date(epochSec * 1000));
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  let hour = pick("hour");
  if (hour === 24) hour = 0;
  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour,
    minute: pick("minute"),
  };
}

/** Convert a New York wall-clock time to a UTC epoch second. */
export function nyToEpoch(year: number, month: number, day: number, hour: number, minute: number): number {
  let utc = Date.UTC(year, month - 1, day, hour, minute, 0);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const shown = nyParts(Math.floor(utc / 1000));
    const shownUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, 0);
    const target = Date.UTC(year, month - 1, day, hour, minute, 0);
    const diff = shownUtc - target;
    if (diff === 0) break;
    utc -= diff;
  }
  return Math.floor(utc / 1000);
}

const OPEN = 9 * 60 + 30;
const CLOSE = 16 * 60;

export function sessionAt(epochSec: number): "pre" | "regular" | "post" {
  const { hour, minute } = nyParts(epochSec);
  const mins = hour * 60 + minute;
  if (mins >= OPEN && mins < CLOSE) return "regular";
  if (mins < OPEN) return "pre";
  return "post";
}

/**
 * Session-aligned 4-hour bucket start, in epoch seconds.
 * Premarket: 4:00 and 8:00. Regular: 9:30 and 13:30. After-hours: 16:00.
 * Buckets do not cross the open or the close, so a candle is entirely
 * regular or entirely extended.
 */
export function bucket4h(epochSec: number): number {
  const { year, month, day, hour, minute } = nyParts(epochSec);
  const mins = hour * 60 + minute;
  let bucketHour = 16;
  let bucketMinute = 0;
  if (mins < 8 * 60) {
    bucketHour = 4;
  } else if (mins < OPEN) {
    bucketHour = 8;
  } else if (mins < 13 * 60 + 30) {
    bucketHour = 9;
    bucketMinute = 30;
  } else if (mins < CLOSE) {
    bucketHour = 13;
    bucketMinute = 30;
  }
  return nyToEpoch(year, month, day, bucketHour, bucketMinute);
}
