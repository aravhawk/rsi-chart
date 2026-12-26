import { describe, expect, it } from "vitest";
import { wilderRsi } from "./rsi";

describe("wilderRsi", () => {
  it("matches the StockCharts / Wilder RSI(14) worked example", () => {
    // First 15 closes of the canonical worked example. The seed is the SMA of
    // the first 14 changes, which is the TradingView `ta.rsi` definition.
    // Gains sum to 3.3374 and losses to 1.3943, so RSI = 70.5328.
    const closes = [
      44.3389, 44.0902, 44.1497, 43.6124, 44.3278, 44.8264, 45.0955, 45.4245, 45.8433, 46.0826, 45.8931,
      46.0328, 45.614, 46.282, 46.282,
    ];
    const rsi = wilderRsi(closes, 14);
    expect(rsi.slice(0, 14).every((value) => value === null)).toBe(true);
    expect(rsi[14]).toBeCloseTo(70.5328, 3);
  });

  it("seeds with an SMA and then applies Wilder smoothing", () => {
    const closes = [10, 11, 12, 11, 10, 9, 10, 11, 12, 13];
    const rsi = wilderRsi(closes, 3);
    expect(rsi.slice(0, 3)).toEqual([null, null, null]);
    // Hand-checked from avgGain/avgLoss = 2/3 and 1/3, then Wilder updates.
    expect(rsi[3]).toBeCloseTo(66.6666666667, 8);
    expect(rsi[4]).toBeCloseTo(44.4444444444, 8);
    expect(rsi[5]).toBeCloseTo(29.6296296296, 8);
    expect(rsi[6]).toBeCloseTo(53.0864197531, 8);
  });

  it("is 100 on a pure rise and 0 on a pure decline", () => {
    const up = Array.from({ length: 20 }, (_, i) => 100 + i);
    const down = Array.from({ length: 20 }, (_, i) => 100 - i);
    expect(wilderRsi(up, 14).at(-1)).toBe(100);
    expect(wilderRsi(down, 14).at(-1)).toBe(0);
  });

  it("is 100 when price does not move, matching Pine's avgLoss == 0 branch", () => {
    const flat = Array.from({ length: 20 }, () => 50);
    expect(wilderRsi(flat, 14).at(-1)).toBe(100);
  });

  it("stays empty until there are enough changes", () => {
    expect(wilderRsi([1, 2, 3], 14).every((value) => value === null)).toBe(true);
    expect(wilderRsi([1, 2, 3], 0).every((value) => value === null)).toBe(true);
  });

  it.each([NaN, Infinity, -Infinity])("restarts the seed after a %s gap", (gap) => {
    // Two changes after each gap are required. +3, -1 seeds 75, then -2 gives 37.5.
    expect(wilderRsi([10, gap, 9, 12, 11, 9, gap, 5, 6, 5], 2)).toEqual([
      null, null, null, null, 75, 37.5, null, null, null, 50,
    ]);
  });

  it("preserves small gains relative to losses", () => {
    const value = wilderRsi([1e17, 1, 2], 2)[2];
    expect(value).toBeCloseTo(1e-15, 25);
  });

  it("keeps the seed and smoothing finite when sums overflow", () => {
    expect(wilderRsi([0, 1e308, 0, 1e308, 0, 1e308], 4)).toEqual([
      null, null, null, null, 50, 62.5,
    ]);
  });
});
