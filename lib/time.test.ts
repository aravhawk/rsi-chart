import { describe, expect, it } from "vitest";
import { aggregate4h, prepareBars } from "./aggregate";
import { bucket4h, nyParts, nyToEpoch, sessionAt } from "./time";
import type { Candle } from "./types";

function at(hour: number, minute: number, close: number): Candle {
  const time = nyToEpoch(2026, 1, 15, hour, minute);
  return { time, open: close, high: close + 2, low: close - 2, close, session: sessionAt(time) };
}

describe("New York time", () => {
  it("round-trips winter and summer wall times", () => {
    const winter = nyToEpoch(2026, 1, 15, 9, 30);
    const summer = nyToEpoch(2026, 7, 15, 9, 30);
    expect(new Date(winter * 1000).toISOString()).toBe("2026-01-15T14:30:00.000Z");
    expect(new Date(summer * 1000).toISOString()).toBe("2026-07-15T13:30:00.000Z");
    expect(nyParts(winter)).toMatchObject({ year: 2026, month: 1, day: 15, hour: 9, minute: 30 });
    expect(nyParts(nyToEpoch(2026, 11, 1, 9, 30))).toMatchObject({ hour: 9, minute: 30 });
  });

  it("classifies the regular session from the bar start", () => {
    expect(sessionAt(nyToEpoch(2026, 1, 15, 9, 0))).toBe("pre");
    expect(sessionAt(nyToEpoch(2026, 1, 15, 9, 30))).toBe("regular");
    expect(sessionAt(nyToEpoch(2026, 1, 15, 15, 30))).toBe("regular");
    expect(sessionAt(nyToEpoch(2026, 1, 15, 16, 0))).toBe("post");
  });
});

describe("4h aggregation", () => {
  it("buckets hourly bars on the US session without crossing the open or the close", () => {
    expect(nyParts(bucket4h(nyToEpoch(2026, 1, 15, 5, 0)))).toMatchObject({ hour: 4, minute: 0 });
    expect(nyParts(bucket4h(nyToEpoch(2026, 1, 15, 8, 30)))).toMatchObject({ hour: 8, minute: 0 });
    expect(nyParts(bucket4h(nyToEpoch(2026, 1, 15, 9, 0)))).toMatchObject({ hour: 8, minute: 0 });
    expect(nyParts(bucket4h(nyToEpoch(2026, 1, 15, 10, 30)))).toMatchObject({ hour: 9, minute: 30 });
    expect(nyParts(bucket4h(nyToEpoch(2026, 1, 15, 14, 0)))).toMatchObject({ hour: 13, minute: 30 });
    expect(nyParts(bucket4h(nyToEpoch(2026, 1, 15, 16, 30)))).toMatchObject({ hour: 16, minute: 0 });
  });

  it("combines the regular-session hours into two candles", () => {
    const hourly = [at(9, 30, 10), at(10, 30, 14), at(11, 30, 12), at(12, 30, 11), at(13, 30, 15), at(15, 30, 9)];
    hourly[1].high = 20;
    hourly[2].low = 4;
    const bars = aggregate4h(hourly);
    expect(bars).toHaveLength(2);
    expect(bars[0]).toMatchObject({ open: 10, high: 20, low: 4, close: 11, session: "regular" });
    expect(nyParts(bars[0].time)).toMatchObject({ hour: 9, minute: 30 });
    expect(bars[1]).toMatchObject({ open: 15, close: 9, session: "regular" });
    expect(nyParts(bars[1].time)).toMatchObject({ hour: 13, minute: 30 });
  });

  it("drops extended-hours bars before aggregating when the toggle is off", () => {
    const hourly = [at(4, 0, 8), at(9, 30, 10), at(10, 30, 11), at(16, 0, 12)];
    const bars = prepareBars(hourly, "4h", false);
    expect(bars).toHaveLength(1);
    expect(bars[0].session).toBe("regular");
    expect(bars[0].open).toBe(10);
    const extended = prepareBars(hourly, "4h", true);
    expect(extended.map((bar) => bar.session)).toEqual(["pre", "regular", "post"]);
  });
});
