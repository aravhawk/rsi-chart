import { describe, expect, it } from "vitest";
import { ensureSplitAdjusted } from "./adjust";
import type { Candle } from "./types";

function bar(time: number, close: number): Candle {
  return { time, open: close, high: close + 1, low: close - 1, close, session: "regular" };
}

describe("ensureSplitAdjusted", () => {
  it("scales older bars when the close jumps by the split ratio", () => {
    const candles = [bar(1, 40), bar(2, 42), bar(3, 44), bar(4, 11), bar(5, 12)];
    const adjusted = ensureSplitAdjusted(candles, [{ time: 4, numerator: 4, denominator: 1 }]);
    expect(adjusted.map((item) => item.close)).toEqual([10, 10.5, 11, 11, 12]);
    expect(adjusted[3]).toBe(candles[3]);
  });

  it("leaves an already split-adjusted series unchanged", () => {
    const candles = [bar(1, 10), bar(2, 10.5), bar(3, 11), bar(4, 11.2), bar(5, 11.4)];
    const adjusted = ensureSplitAdjusted(candles, [{ time: 4, numerator: 4, denominator: 1 }]);
    expect(adjusted.map((item) => item.close)).toEqual(candles.map((item) => item.close));
  });

  it("scales a reverse split that is still in raw prices", () => {
    const candles = [bar(1, 5), bar(2, 5.2), bar(3, 50), bar(4, 51)];
    const adjusted = ensureSplitAdjusted(candles, [{ time: 3, numerator: 1, denominator: 10 }]);
    expect(adjusted.map((item) => Number(item.close.toFixed(4)))).toEqual([50, 52, 50, 51]);
  });

  it("only applies raw splits in mixed history, ignoring events beyond the page", () => {
    const bars = [bar(1, 80), bar(2, 40), bar(3, 41), bar(4, 42)];
    const adjusted = ensureSplitAdjusted(bars, [
      { time: 3, numerator: 4, denominator: 1 },
      { time: 2, numerator: 2, denominator: 1 },
      { time: 5, numerator: 3, denominator: 1 },
    ]);
    expect(adjusted.map((item) => item.close)).toEqual([40, 40, 41, 42]);
    expect(adjusted[0]).toMatchObject({ open: 40, high: 40.5, low: 39.5 });
  });

  it("does not mistake unchanged prices for a raw 11:10 split", () => {
    const split = [{ time: 2, numerator: 11, denominator: 10 }];
    expect(ensureSplitAdjusted([bar(1, 100), bar(2, 100)], split)[0].close).toBe(100);
    expect(ensureSplitAdjusted([bar(1, 110), bar(2, 100)], split)[0].close).toBe(100);
  });
});
