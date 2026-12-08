import { describe, expect, it } from "vitest";
import { findRsiDivergences, pivotIndexes } from "./divergence";

function valley(length: number, at: number, floor: number): number[] {
  const values = Array.from({ length }, () => floor + 20);
  for (let offset = -5; offset <= 5; offset += 1) {
    const index = at + offset;
    if (index >= 0 && index < length) values[index] = floor + Math.abs(offset);
  }
  return values;
}

describe("pivotIndexes", () => {
  it("requires a strict extreme across the left and right bars", () => {
    expect(pivotIndexes([5, 1, 4], 1, 1, "low")).toEqual([1]);
    expect(pivotIndexes([5, 1, 1, 4], 1, 1, "low")).toEqual([]);
    expect(pivotIndexes([1, 5, 2], 1, 1, "high")).toEqual([1]);
  });
});

describe("findRsiDivergences", () => {
  it("finds a regular bullish divergence between RSI pivot lows", () => {
    const length = 80;
    const rsi = valley(length, 20, 30).map((value, index) => {
      const later = valley(length, 40, 40);
      return index >= 35 && index <= 45 ? later[index] : value;
    });
    const low = valley(length, 20, 90).map((value, index) => {
      const later = valley(length, 40, 70);
      return index >= 35 && index <= 45 ? later[index] : value;
    });
    const high = low.map((value) => value + 5);
    const found = findRsiDivergences({ high, low, rsi });
    expect(found).toEqual([
      expect.objectContaining({
        kind: "bullish",
        from: 20,
        to: 40,
        priceFrom: 90,
        priceTo: 70,
        rsiFrom: 30,
        rsiTo: 40,
      }),
    ]);
  });

  it("finds a regular bearish divergence and ignores hidden ones", () => {
    const length = 80;
    const rsi = Array.from({ length }, () => 40);
    const high = Array.from({ length }, () => 50);
    for (let offset = -5; offset <= 5; offset += 1) {
      rsi[20 + offset] = 70 - Math.abs(offset);
      rsi[45 + offset] = 60 - Math.abs(offset);
      high[20 + offset] = 100 - Math.abs(offset);
      high[45 + offset] = 120 - Math.abs(offset);
    }
    const low = high.map((value) => value - 4);
    const found = findRsiDivergences({ high, low, rsi });
    expect(found.map((item) => item.kind)).toEqual(["bearish"]);
    expect(found[0]).toMatchObject({ from: 20, to: 45, priceFrom: 100, priceTo: 120, rsiFrom: 70, rsiTo: 60 });
  });

  it("keeps pairs only inside the 5 to 60 bar range", () => {
    const rsi = Array.from({ length: 90 }, () => 50);
    const low = Array.from({ length: 90 }, () => 20);
    const paint = (at: number, rsiValue: number, price: number) => {
      rsi[at - 1] = rsiValue + 5;
      rsi[at] = rsiValue;
      rsi[at + 1] = rsiValue + 5;
      low[at] = price;
    };
    paint(5, 30, 10);
    paint(10, 40, 8);
    paint(72, 45, 7);
    const high = low.map((value) => value + 1);
    const found = findRsiDivergences({ high, low, rsi, left: 1, right: 1 });
    expect(found.map((item) => [item.from, item.to])).toEqual([[5, 10]]);
  });

  it("links only consecutive pivots", () => {
    const rsi = Array.from({ length: 40 }, () => 50);
    const low = Array.from({ length: 40 }, () => 20);
    const paint = (at: number, rsiValue: number, price: number) => {
      rsi[at - 1] = rsiValue + 4;
      rsi[at] = rsiValue;
      rsi[at + 1] = rsiValue + 4;
      low[at] = price;
    };
    paint(5, 40, 10);
    paint(15, 30, 9);
    paint(25, 35, 8);
    const high = low.map((value) => value + 1);
    const found = findRsiDivergences({ high, low, rsi, left: 1, right: 1 });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ from: 15, to: 25, kind: "bullish" });
  });

  it("does not treat a lower RSI low as bullish", () => {
    const length = 50;
    const rsi = valley(length, 12, 40).map((value, index) => {
      const later = valley(length, 28, 25);
      return index >= 23 && index <= 33 ? later[index] : value;
    });
    const low = valley(length, 12, 80).map((value, index) => {
      const later = valley(length, 28, 60);
      return index >= 23 && index <= 33 ? later[index] : value;
    });
    const high = low.map((value) => value + 2);
    expect(findRsiDivergences({ high, low, rsi })).toEqual([]);
  });
});
