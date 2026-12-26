import { size, type CanvasRenderingTarget2D } from "fancy-canvas";
import type { IChartApi } from "lightweight-charts";
import { expect, it, vi } from "vitest";
import { SessionShade } from "../components/primitives";

it("shades just the visible bars, sharing pixel edges at fractional zoom", () => {
  const shade = new SessionShade();
  const timeToCoordinate = vi.fn((time: number) => (time - 500) * 3.4 + 1.7);
  shade.chart = {
    timeScale: () => ({
      options: () => ({ barSpacing: 3.4 }),
      getVisibleLogicalRange: () => ({ from: 500.2, to: 501.8 }),
      timeToCoordinate,
    }),
  } as unknown as IChartApi;
  shade.setCandles(Array.from({ length: 1000 }, (_, time) => ({
    time, session: "pre", open: 1, high: 1, low: 1, close: 1,
  })), "gray");

  const fillRect = vi.fn();
  const target = {
    useBitmapCoordinateSpace: (draw) => draw({
      context: { fillRect } as unknown as CanvasRenderingContext2D,
      horizontalPixelRatio: 1,
      verticalPixelRatio: 1,
      bitmapSize: size({ width: 10, height: 100 }),
      mediaSize: size({ width: 10, height: 100 }),
    }),
  } as CanvasRenderingTarget2D;
  shade.paneViews()[0].renderer()?.drawBackground?.(target);
  expect(timeToCoordinate).toHaveBeenCalledTimes(3);
  expect(fillRect.mock.calls).toEqual([[0, 0, 3, 100], [3, 0, 4, 100], [7, 0, 3, 100]]);
});
