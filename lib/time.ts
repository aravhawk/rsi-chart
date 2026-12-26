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

// NYSE and Nasdaq equities close at 13:00 ET on the Friday after the
// fourth Thursday of November, and on July 3 and Dec 24 when open.
function isHalfDay({ year, month, day }: NyParts): boolean {
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  if (month === 11) return weekday === 5 && day >= 23 && day <= 29;
  // When July 4 or Christmas falls on Saturday, Friday is a full holiday.
  return weekday >= 1 && weekday <= 4 && ((month === 7 && day === 3) || (month === 12 && day === 24));
}

// New York's DST changes precede 04:00. Reuse that day's offset only
// from the start of premarket through the end of the local day.
let cachedSession: { premarket: number; open: number; close: number } | undefined;

function sessionBounds(epochSec: number) {
  if (cachedSession && epochSec >= cachedSession.premarket && epochSec < cachedSession.premarket + 20 * 3600) {
    return cachedSession;
  }
  const date = nyParts(epochSec);
  // After 04:00 the bar itself gives us the day's UTC offset.
  const minutesSincePremarket = (date.hour - 4) * 60 + date.minute;
  const premarket = minutesSincePremarket >= 0
    ? (Math.floor(epochSec / 60) - minutesSincePremarket) * 60
    : nyToEpoch(date.year, date.month, date.day, 4, 0);
  const closeHour = isHalfDay(date) ? 13 : 16;
  cachedSession = {
    premarket,
    open: premarket + (9.5 - 4) * 3600,
    close: premarket + (closeHour - 4) * 3600,
  };
  return cachedSession;
}

export function sessionAt(epochSec: number): "pre" | "regular" | "post" {
  const { open, close } = sessionBounds(epochSec);
  if (epochSec < open) return "pre";
  return epochSec < close ? "regular" : "post";
}

/**
 * Session-aligned 4-hour bucket start, in epoch seconds.
 * Premarket: 4:00 and 8:00. Regular: 9:30 and, on full days, 13:30.
 * After-hours starts at the regular close (13:00 or 16:00).
 * Buckets do not cross the open or the close, so a candle is entirely
 * regular or entirely extended.
 */
export function bucket4h(epochSec: number): number {
  const { premarket, open, close } = sessionBounds(epochSec);
  const fourHours = 4 * 3600;
  if (epochSec < premarket + fourHours) return premarket;
  if (epochSec < open) return premarket + fourHours;
  if (epochSec >= close) return close;
  if (epochSec < open + fourHours) return open;
  return open + fourHours;
}
