import type { Candle, IntervalId } from "./types";
import { bucket4h } from "./time";

export function aggregate4h(candles: readonly Candle[]): Candle[] {
  const groups = new Map<number, Candle[]>();
  for (const bar of candles) {
    const key = bucket4h(bar.time);
    const group = groups.get(key);
    if (group) group.push(bar);
    else groups.set(key, [bar]);
  }

  const out: Candle[] = [];
  for (const [time, group] of [...groups.entries()].sort((a, b) => a[0] - b[0])) {
    let high = group[0].high;
    let low = group[0].low;
    for (let i = 1; i < group.length; i += 1) {
      if (group[i].high > high) high = group[i].high;
      if (group[i].low < low) low = group[i].low;
    }
    out.push({
      time,
      open: group[0].open,
      high,
      low,
      close: group[group.length - 1].close,
      session: group[0].session,
    });
  }
  return out;
}

/** Bars actually drawn: session filter, then 4h aggregation when requested. */
export function prepareBars(candles: readonly Candle[], interval: IntervalId, extendedHours: boolean): Candle[] {
  const intraday = interval === "1m" || interval === "5m" || interval === "15m" || interval === "1h" || interval === "4h";
  let bars = candles;
  if (intraday && !extendedHours) {
    bars = candles.filter((bar) => bar.session === "regular");
  }
  if (interval === "4h") return aggregate4h(bars);
  return bars.slice();
}

export function mergeCandles(older: readonly Candle[], existing: readonly Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const bar of older) byTime.set(bar.time, bar);
  for (const bar of existing) byTime.set(bar.time, bar);
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

// A trade can arrive alone or folded into a lagging OHLC snapshot.
// Keep observed extremes until the bar rolls over or its open is corrected.
export function refreshCandles(current: Candle[], incoming: Candle[]): Candle[] {
  const last = current.at(-1);
  const next = incoming.at(-1);
  if (!last || !next) return last ? current : incoming;
  if (next.time < last.time) return current;
  const merged = mergeCandles(current, incoming);
  if (next.time === last.time && (next.low === next.high || next.open === last.open)) {
    merged[merged.length - 1] = {
      ...next,
      open: last.open,
      high: Math.max(last.high, next.high),
      low: Math.min(last.low, next.low),
    };
  }
  return merged.length === current.length && merged.every((bar, i) => {
    const old = current[i];
    return bar.time === old.time && bar.open === old.open && bar.high === old.high &&
      bar.low === old.low && bar.close === old.close;
  }) ? current : merged;
}
