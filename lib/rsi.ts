/**
 * Wilder RSI, seeded the way TradingView's `ta.rsi` is.
 *
 * The first average gain and average loss are simple means of the first
 * `period` changes. Every later bar uses Wilder smoothing:
 *   avg = (prev * (period - 1) + current) / period
 * which is Pine's `ta.rma` (`alpha = 1 / period`, SMA seed).
 *
 * Index `period` is the first defined value (the bar that completes the
 * seed). Earlier slots are null. A zero average loss yields 100, and a
 * zero average gain yields 0, matching Pine.
 */
export function wilderRsi(closes: readonly number[], period: number): (number | null)[] {
  const count = closes.length;
  const out: (number | null)[] = Array.from({ length: count }, () => null);
  if (!Number.isInteger(period) || period < 1 || count <= period) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i += 1) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) gainSum += change;
    else lossSum -= change;
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = rsiFromAverages(avgGain, avgLoss);

  for (let i = period + 1; i < count; i += 1) {
    const change = closes[i] - closes[i - 1];
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = rsiFromAverages(avgGain, avgLoss);
  }

  return out;
}

function rsiFromAverages(avgGain: number, avgLoss: number): number {
  if (avgLoss === 0) return 100;
  if (avgGain === 0) return 0;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}
