import { expect, it, vi } from "vitest";
import { formatPrice, formatRsi } from "./format";

it("reuses number formats when the crosshair moves to another candle", () => {
  using localeCalls = vi.spyOn(Number.prototype, "toLocaleString");
  using constructors = vi.spyOn(Intl, "NumberFormat");

  const prices = [1, 1234.567, 0.98765, 1.25].map(formatPrice);
  const rsi = formatRsi(42);

  expect(prices).toEqual(["1.00", "1,234.57", "0.9877", "1.25"]);
  expect(rsi).toBe("42.00");
  expect(localeCalls).not.toHaveBeenCalled();
  expect(constructors).not.toHaveBeenCalled();
});
