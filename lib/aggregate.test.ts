import { expect, it, vi } from "vitest";
import { refreshCandles } from "./aggregate";
import { loadCandles } from "./yahoo";

function bar(time: number, close = 10) {
  return { time, open: 10, high: 12, low: 9, close, session: "regular" as const };
}

it("reuses unchanged history but applies a session correction even when prices match", () => {
  const current = [bar(60), bar(120)];
  expect(refreshCandles(current, [bar(120)])).toBe(current);
  const corrected = { ...bar(120), session: "post" as const };
  expect(refreshCandles(current, [corrected])).toEqual([bar(60), corrected]);
});

it("backfills gaps and keeps bars missing from a sparse refresh", () => {
  const current = [bar(60), bar(180), bar(240)];
  const updated = refreshCandles(current, [bar(120), bar(240, 11), bar(300)]);
  expect(updated).toEqual([bar(60), bar(120), bar(180), bar(240, 11), bar(300)]);
});

it("keeps both extremes as trailing trades change over the same partial candle", async () => {
  const time = Date.parse("2026-12-17T17:29Z") / 1000;
  const listing = { symbol: "SPY", yahooSymbol: "SPY", exchange: "NYSE", name: "SPY", kind: "etf" } as const;
  async function poll(seconds: number, trade: number) {
    const result = {
      timestamp: [time, time + seconds],
      indicators: { quote: [{ open: [10, trade], high: [12, trade], low: [9, trade], close: [11, trade] }] },
    };
    vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [result] } }));
    return (await loadCandles(listing, "1m", null, true)).candles;
  }

  try {
    const first = await poll(10, 14);
    const second = refreshCandles(first, await poll(15, 8));
    const third = refreshCandles(second, await poll(20, 11));
    expect(third).toEqual([{ time, open: 10, high: 14, low: 8, close: 11, session: "regular" }]);
  } finally {
    vi.unstubAllGlobals();
  }
});
