import { expect, it, vi } from "vitest";
import { refreshCandles } from "./aggregate";
import { loadCandles } from "./yahoo";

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
