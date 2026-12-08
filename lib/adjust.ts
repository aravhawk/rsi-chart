import type { Candle, Split } from "./types";

/**
 * Yahoo's chart OHLC is split-adjusted (not dividend-adjusted). If a future
 * response is raw, the close across a split jumps by about the split ratio.
 * Detect that and scale older bars into post-split prices. Already-adjusted
 * series are left untouched.
 */
export function ensureSplitAdjusted(candles: readonly Candle[], splits: readonly Split[]): Candle[] {
  if (candles.length < 2 || splits.length === 0) return candles.slice();
  const ordered = splits
    .filter((split) => split.numerator > 0 && split.denominator > 0 && split.numerator !== split.denominator)
    .sort((a, b) => a.time - b.time);
  if (ordered.length === 0) return candles.slice();

  const unadjusted = ordered.some((split) => splitLooksUnadjusted(candles, split));
  if (!unadjusted) return candles.slice();

  const desc = [...ordered].sort((a, b) => b.time - a.time);
  let factor = 1;
  let splitIndex = 0;
  const out = new Array<Candle>(candles.length);
  for (let i = candles.length - 1; i >= 0; i -= 1) {
    const bar = candles[i];
    while (splitIndex < desc.length && bar.time < desc[splitIndex].time) {
      factor *= desc[splitIndex].denominator / desc[splitIndex].numerator;
      splitIndex += 1;
    }
    out[i] = scaleCandle(bar, factor);
  }
  return out;
}

function splitLooksUnadjusted(candles: readonly Candle[], split: Split): boolean {
  let before: Candle | undefined;
  let after: Candle | undefined;
  for (const bar of candles) {
    if (bar.time < split.time) before = bar;
    else {
      after = bar;
      break;
    }
  }
  if (!before || !after || before.close === 0 || after.close === 0) return false;
  const ratio = split.numerator / split.denominator;
  const jump = before.close / after.close;
  const slack = 0.15;
  return jump > ratio * (1 - slack) && jump < ratio * (1 + slack);
}

function scaleCandle(bar: Candle, factor: number): Candle {
  if (factor === 1) return bar;
  return {
    ...bar,
    open: bar.open * factor,
    high: bar.high * factor,
    low: bar.low * factor,
    close: bar.close * factor,
  };
}
