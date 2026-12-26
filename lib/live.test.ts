import { afterEach, expect, it, vi } from "vitest";
import { prepareBars, refreshCandles } from "./aggregate";
import { loadCandles } from "./yahoo";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const listing = { symbol: "SPY", yahooSymbol: "SPY", exchange: "NYSE", name: "SPY", kind: "etf" } as const;

it.each([
  ["1m", "2026-12-17T17:29Z"],
  ["5m", "2026-12-17T17:25Z"],
  ["1h", "2026-12-17T16:30Z"],
  ["1W", "2026-12-14T05:00Z"],
  ["1M", "2026-12-01T05:00Z"],
] as const)("folds the trailing trade into the %s candle", async (interval, start) => {
  const time = Date.parse(start) / 1000;
  const marketTime = Date.parse("2026-12-17T17:29:34Z") / 1000;
  const result = {
    meta: { regularMarketTime: marketTime },
    timestamp: [time, marketTime],
    indicators: { quote: [{ open: [10, 14], high: [12, 14], low: [9, 14], close: [11, 14] }] },
  };
  vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [result] } }));
  const page = await loadCandles(listing, interval, null, true);
  expect(page.marketTime).toBe(marketTime);
  expect(page.candles).toEqual([{ time, open: 10, high: 14, low: 9, close: 14, session: "regular" }]);
});

it("keeps history and observed extremes until a completed bar replaces them", () => {
  const tick = (time: number, price: number) =>
    ({ time, open: price, high: price, low: price, close: price, session: "regular" as const });
  const history = tick(60, 9);
  const first = refreshCandles([history, tick(120, 10)], [tick(120, 12)]);
  expect(first[1]).toMatchObject({ open: 10, low: 10, high: 12, close: 12 });
  const completed = { ...first[1], high: 13 };
  const rolled = refreshCandles(first, [completed, tick(180, 11)]);
  expect(rolled).toEqual([history, completed, tick(180, 11)]);
  expect(refreshCandles(rolled, [completed])).toBe(rolled);
});

function chart(timestamp: (number | null)[], prices: number[]) {
  return {
    timestamp,
    indicators: { quote: [{ open: prices, high: prices, low: prices, close: prices }] },
  };
}

it("filters minutes from 13:00 ET on half days but keeps normal afternoons", async () => {
  const closes = ["2025-07-03T17:00Z", "2026-11-27T18:00Z", "2026-12-24T18:00Z"]
    .map((date) => Date.parse(date) / 1000);
  const normal = ["2026-07-02T17:00Z", "2026-11-20T18:00Z", "2026-12-23T18:00Z"]
    .map((date) => Date.parse(date) / 1000);
  const times = [...closes.flatMap((close) => [close - 60, close]), ...normal].sort((a, b) => a - b);
  const result = chart(times, times.map(() => 10));
  vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [result] } }));
  const { candles } = await loadCandles(listing, "1m", null);
  expect(candles.filter((bar) => bar.session === "post").map((bar) => bar.time)).toEqual(closes);
  expect(prepareBars(candles, "1m", false).map((bar) => bar.time)).toEqual(
    times.filter((time) => !closes.includes(time)),
  );
});

it("keeps a live after-hours trade out of the last regular 1h and 4h candles on a half day", async () => {
  const close = Date.parse("2026-12-24T18:00Z") / 1000;
  const result = chart([close - 1800, close, close + 127], [10, 11, 14]);
  vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [result] } }));
  const { candles } = await loadCandles(listing, "1h", null, true);
  expect(candles).toMatchObject([
    { time: close - 1800, session: "regular", close: 10 },
    { time: close, session: "post", open: 11, close: 14 },
  ]);
  expect(prepareBars(candles, "4h", true)).toMatchObject([
    { time: close - 3.5 * 3600, session: "regular", high: 10 },
    { time: close, session: "post", high: 14 },
  ]);
});

it("skips bad dates and folds the last usable trade even with a trailing null row", async () => {
  const start = Date.parse("2026-03-09T13:30Z") / 1000;
  const result = chart([null, start, start + 127, 1e20], [5, 10, 13, 15]);
  vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [result] } }));
  const page = await loadCandles(listing, "1h", null);
  expect(page.candles).toEqual([{ time: start, open: 10, high: 13, low: 10, close: 13, session: "regular" }]);
});

it("discards rows with the close outside the reported range", async () => {
  const start = Date.parse("2026-11-02T14:30Z") / 1000;
  const data = chart([start, start + 60], [10, 11]);
  data.indicators.quote[0].high = [10, 9];
  data.indicators.quote[0].low = [10, 8];
  vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [data] } }));
  const page = await loadCandles(listing, "1m", null);
  expect(page.candles.map((bar) => bar.close)).toEqual([10]);
});

it("ignores malformed metadata instead of sending an object as a React child", async () => {
  const result = {
    ...chart([Date.parse("2026-11-02T14:30Z") / 1000], [10]),
    meta: { longName: {}, shortName: "SPY", regularMarketTime: 1e20 },
  };
  vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [result] } }));
  const page = await loadCandles(listing, "1m", null);
  expect(page.longName).toBe("SPY");
  expect(page.marketTime).toBeUndefined();
});

it("keeps valid splits when an event record is null", async () => {
  const date = Date.parse("2026-07-02T13:30Z") / 1000;
  const result = {
    ...chart([date - 86400, date], [40, 10]),
    events: { splits: { bad: null, good: { date, numerator: 4, denominator: 1 } } },
  };
  vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [result] } }));
  const page = await loadCandles(listing, "1D", null);
  expect(page.candles.map((bar) => bar.close)).toEqual([10, 10]);
});

it("falls back to query2 on malformed chart data", async () => {
  const valid = chart([Date.parse("2026-07-02T13:30Z") / 1000], [10]);
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ chart: { result: [{}] } }))
    .mockResolvedValueOnce(Response.json({ chart: { result: [valid] } }));
  vi.stubGlobal("fetch", fetch);
  const page = await loadCandles(listing, "1D", null);
  expect(page.candles[0].close).toBe(10);
  expect(fetch.mock.calls.map(([url]) => url.hostname)).toEqual(["query1.finance.yahoo.com", "query2.finance.yahoo.com"]);
});

it("reports unusable provider rows as an upstream failure", async () => {
  const invalid = chart([1e20], [10]);
  vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [invalid] } }));
  await expect(loadCandles(listing, "1D", null)).rejects.toMatchObject({ status: 502 });
});

it("stops pagination when the provider only repeats the cursor or newer bars", async () => {
  const before = Date.parse("2026-12-17T14:30Z") / 1000;
  vi.spyOn(Date, "now").mockReturnValue((before + 86400) * 1000);
  const result = chart([before, before + 60], [10, 11]);
  vi.stubGlobal("fetch", async () => Response.json({ chart: { result: [result] } }));
  await expect(loadCandles(listing, "1m", before)).resolves.toMatchObject({ candles: [], hasMore: false });
});

it("keeps an explicit no-data response distinct from a malformed page", async () => {
  const fetch = vi.fn(async () => Response.json({ chart: { result: [chart([], [])] } }));
  vi.stubGlobal("fetch", fetch);
  await expect(loadCandles(listing, "1D", null)).rejects.toMatchObject({ status: 404 });
  expect(fetch).toHaveBeenCalledTimes(1);
});
