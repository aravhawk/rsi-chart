import { expect, it, vi } from "vitest";
import { bucket4h } from "./time";

it("resolves New York time once per session day across both DST changes", () => {
  const days = ["2026-03-06T09:00Z", "2026-03-09T08:00Z", "2026-10-30T08:00Z", "2026-11-02T09:00Z"];
  const conversions = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
  try {
    for (const day of days) {
      const start = Date.parse(day) / 1000;
      // Minutes since 04:00 ET, including seconds just before each boundary.
      for (const [minute, bucket] of [
        [0, 0], [239, 0], [240, 240], [329, 240], [330, 330],
        [569, 330], [570, 570], [719, 570], [720, 720], [959, 720],
      ]) {
        expect(bucket4h(start + minute * 60 + 59)).toBe(start + bucket * 60);
      }
    }
    expect(conversions.mock.calls.length).toBeLessThanOrEqual(days.length * 3);
  } finally {
    conversions.mockRestore();
  }
});
