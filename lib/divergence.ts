import type { Divergence } from "./types";

export type PivotSide = "low" | "high";

/**
 * TradingView `ta.pivotlow` / `ta.pivothigh`.
 * The center bar must be strictly beyond every bar in the left and right
 * windows. Ties are not pivots. The pivot is only known once `right` bars
 * have printed, so callers should ignore the last `right` bars.
 */
export function pivotIndexes(
  values: readonly (number | null)[],
  left: number,
  right: number,
  side: PivotSide,
): number[] {
  const found: number[] = [];
  if (left < 1 || right < 1) return found;
  for (let i = left; i < values.length - right; i += 1) {
    const center = values[i];
    if (center == null || !Number.isFinite(center)) continue;
    let ok = true;
    for (let j = i - left; j <= i + right; j += 1) {
      if (j === i) continue;
      const other = values[j];
      if (other == null || !Number.isFinite(other)) {
        ok = false;
        break;
      }
      if (side === "low" ? other <= center : other >= center) {
        ok = false;
        break;
      }
    }
    if (ok) found.push(i);
  }
  return found;
}

export type DivergenceOptions = {
  /** Price highs, aligned with `rsi`. */
  high: readonly number[];
  /** Price lows, aligned with `rsi`. */
  low: readonly number[];
  rsi: readonly (number | null)[];
  left?: number;
  right?: number;
  rangeLower?: number;
  rangeUpper?: number;
};

/**
 * Regular RSI divergences, TradingView style.
 *
 * Pivots are taken on RSI with the usual left/right lookback (default 5).
 * Each confirmed pivot is compared with the previous pivot of the same kind.
 * A pair qualifies when the bars between them are inside the range
 * (default 5–60) and price and RSI disagree:
 *   bullish — price lower low, RSI higher low
 *   bearish — price higher high, RSI lower high
 * Price is read at the RSI pivot bar (low for bullish, high for bearish),
 * which is how TradingView's divergence scripts place the two swings.
 * Hidden divergences are not reported.
 */
export function findRsiDivergences(options: DivergenceOptions): Divergence[] {
  const left = options.left ?? 5;
  const right = options.right ?? 5;
  const rangeLower = options.rangeLower ?? 5;
  const rangeUpper = options.rangeUpper ?? 60;
  const { high, low, rsi } = options;
  const out: Divergence[] = [];

  link(pivotIndexes(rsi, left, right, "low"), "bullish", low, rsi, rangeLower, rangeUpper, out);
  link(pivotIndexes(rsi, left, right, "high"), "bearish", high, rsi, rangeLower, rangeUpper, out);
  return out;
}

function link(
  pivots: readonly number[],
  kind: Divergence["kind"],
  price: readonly number[],
  rsi: readonly (number | null)[],
  rangeLower: number,
  rangeUpper: number,
  out: Divergence[],
): void {
  for (let n = 1; n < pivots.length; n += 1) {
    const from = pivots[n - 1];
    const to = pivots[n];
    const bars = to - from;
    if (bars < rangeLower || bars > rangeUpper) continue;
    const rsiFrom = rsi[from];
    const rsiTo = rsi[to];
    const priceFrom = price[from];
    const priceTo = price[to];
    if (rsiFrom == null || rsiTo == null) continue;
    if (!Number.isFinite(priceFrom) || !Number.isFinite(priceTo)) continue;
    const bullish = kind === "bullish" && priceTo < priceFrom && rsiTo > rsiFrom;
    const bearish = kind === "bearish" && priceTo > priceFrom && rsiTo < rsiFrom;
    if (!bullish && !bearish) continue;
    out.push({ kind, from, to, priceFrom, priceTo, rsiFrom, rsiTo });
  }
}
