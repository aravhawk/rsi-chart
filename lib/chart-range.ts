import type { IRange } from "lightweight-charts";
import type { Candle } from "./types";

export function rangeAfterUpdate(
  range: IRange<number>,
  prior: readonly Pick<Candle, "time">[],
  next: readonly Pick<Candle, "time">[],
): IRange<number> | null {
  if (!prior.length) return null;
  // Timestamp ranges clip empty margins and round fractional bar positions.
  const offset = next[0]?.time === prior[0].time ? 0 : next.findIndex((bar) => bar.time === prior[0].time);
  if (offset < 0 || next[offset + prior.length - 1]?.time !== prior.at(-1)?.time) return null;

  // Follow new bars only when the user was already at the right edge.
  const shift = range.to >= prior.length - 1 ? next.length - prior.length : offset;
  return { from: range.from + shift, to: range.to + shift };
}
