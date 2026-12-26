/**
 * Wilder RSI, seeded the way TradingView's `ta.rsi` is.
 *
 * The first average gain and average loss are simple means of the first
 * `period` changes. Every later bar uses Wilder smoothing:
 *   avg = (prev * (period - 1) + current) / period
 * which is Pine's `ta.rma` (`alpha = 1 / period`, SMA seed).
 *
 * Index `period` is the first defined value (the bar that completes the
 * seed). A non-finite change restarts the seed. Warm-up slots are null.
 * A zero average loss yields 100, and a zero average gain yields 0,
 * matching Pine.
 */
export function wilderRsi(closes: readonly number[], period: number): (number | null)[] {
  const count = closes.length;
  const out: (number | null)[] = Array.from({ length: count }, () => null);
  if (!Number.isInteger(period) || period < 1 || count <= period) return out;

  let changes = 0;
  let avgGain = 0;
  let avgLoss = 0;
  const decay = (period - 1) / period;
  for (let i = 1; i < count; i += 1) {
    const change = closes[i] - closes[i - 1];
    if (!Number.isFinite(change)) {
      changes = avgGain = avgLoss = 0;
      continue;
    }

    // Divide before accumulating so a finite mean doesn't require a finite sum.
    if (changes < period) {
      changes += 1;
    } else {
      avgGain *= decay;
      avgLoss *= decay;
    }
    if (change > 0) avgGain += change / period;
    else avgLoss -= change / period;
    if (changes === period) out[i] = rsiFromAverages(avgGain, avgLoss);
  }
  return out;
}

function rsiFromAverages(avgGain: number, avgLoss: number): number {
  if (avgLoss === 0) return 100;
  // Use the smaller ratio to avoid overflow and cancellation near zero.
  if (avgGain < avgLoss) {
    const rs = avgGain / avgLoss;
    return (100 * rs) / (1 + rs);
  }
  return 100 / (1 + avgLoss / avgGain);
}
