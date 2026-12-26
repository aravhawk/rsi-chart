import { expect, it } from "vitest";
import { rangeAfterUpdate } from "./chart-range";

it("preserves zoom when history loads and follows live appends only at the right edge", () => {
  const prior = [{ time: 3 }, { time: 4 }, { time: 5 }];
  const next = [{ time: 1 }, { time: 2 }, ...prior, { time: 6 }];
  expect(rangeAfterUpdate({ from: -1.25, to: 1.5 }, prior, next)).toEqual({ from: 0.75, to: 3.5 });
  expect(rangeAfterUpdate({ from: 1, to: 3.5 }, prior, next)).toEqual({ from: 4, to: 6.5 });
});
