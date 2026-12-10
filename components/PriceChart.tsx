"use client";

import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  TickMarkType,
  createChart,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { formatBarTime, formatPrice, formatRsi, formatTick, isIntraday, sessionLabel } from "@/lib/format";
import { initialVisibleBars } from "@/lib/intervals";
import type { Candle, Divergence, IntervalId } from "@/lib/types";
import { DivergenceLines, SessionShade, divergenceSegments, type OverlayColors } from "./primitives";

type Props = {
  candles: Candle[];
  rsi: (number | null)[];
  divergences: Divergence[];
  showDivergences: boolean;
  interval: IntervalId;
  resetKey: string;
  hasMore: boolean;
  onNeedOlder: () => void;
};

type Palette = OverlayColors & {
  bg: string;
  ink: string;
  muted: string;
  grid: string;
  line: string;
  up: string;
  down: string;
  upSoft: string;
  downSoft: string;
  rsi: string;
  cross: string;
  level: string;
  mono: string;
};

type Model = {
  candles: Candle[];
  rsi: (number | null)[];
  divergences: Divergence[];
  showDivergences: boolean;
  interval: IntervalId;
  resetKey: string;
};

type Hover = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  session: Candle["session"];
  rsi: number | null;
};

type ChartApi = {
  paintSeries: (allowInitialRange: boolean) => void;
  paintOverlays: () => void;
};

function palette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const pick = (name: string) => style.getPropertyValue(name).trim();
  return {
    bg: pick("--plot"),
    ink: pick("--plot-ink"),
    muted: pick("--plot-muted"),
    grid: pick("--plot-grid"),
    line: pick("--plot-line"),
    up: pick("--up"),
    down: pick("--down"),
    upSoft: pick("--up-soft"),
    downSoft: pick("--down-soft"),
    rsi: pick("--rsi"),
    shade: pick("--shade"),
    cross: pick("--cross"),
    level: pick("--level"),
    bull: pick("--up"),
    bear: pick("--down"),
    mono: pick("--font-mono"),
  };
}

function epochOf(time: Time): number | null {
  return typeof time === "number" ? time : null;
}

function tickKind(type: TickMarkType): "year" | "month" | "day" | "time" {
  if (type === TickMarkType.Year) return "year";
  if (type === TickMarkType.Month) return "month";
  if (type === TickMarkType.DayOfMonth) return "day";
  return "time";
}

function candlePoint(candle: Candle, colors: Palette) {
  const point = {
    time: candle.time as UTCTimestamp,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
  };
  if (candle.session === "regular") return point;
  const color = candle.close >= candle.open ? colors.upSoft : colors.downSoft;
  return { ...point, color, wickColor: color, borderColor: color };
}

export function PriceChart({
  candles,
  rsi,
  divergences,
  showDivergences,
  interval,
  resetKey,
  hasMore,
  onNeedOlder,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<ChartApi | null>(null);
  const modelRef = useRef<Model>({ candles, rsi, divergences, showDivergences, interval, resetKey });
  const hasMoreRef = useRef(hasMore);
  const onNeedOlderRef = useRef(onNeedOlder);
  const [hover, setHover] = useState<Hover | null>(null);

  useEffect(() => {
    modelRef.current = { candles, rsi, divergences, showDivergences, interval, resetKey };
    hasMoreRef.current = hasMore;
    onNeedOlderRef.current = onNeedOlder;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const colors = palette();
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: colors.bg },
        textColor: colors.muted,
        fontFamily: colors.mono,
        fontSize: 11,
        attributionLogo: false,
        panes: {
          enableResize: true,
          separatorColor: colors.line,
          separatorHoverColor: colors.muted,
        },
      },
      grid: {
        vertLines: { color: colors.grid },
        horzLines: { color: colors.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: colors.cross, width: 1, labelBackgroundColor: colors.ink },
        horzLine: { color: colors.cross, width: 1, labelBackgroundColor: colors.ink },
      },
      rightPriceScale: { borderColor: colors.line },
      timeScale: {
        borderColor: colors.line,
        rightOffset: 6,
        secondsVisible: false,
        timeVisible: false,
        tickMarkFormatter: (time: Time, type: TickMarkType) => {
          const epoch = epochOf(time);
          if (epoch == null) return "";
          return formatTick(epoch, modelRef.current.interval, tickKind(type));
        },
      },
      localization: {
        timeFormatter: (time: Time) => {
          const epoch = epochOf(time);
          if (epoch == null) return "";
          return formatBarTime(epoch, modelRef.current.interval);
        },
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: { time: true, price: true },
        axisDoubleClickReset: { time: true, price: true },
      },
      kineticScroll: { touch: true, mouse: false },
    });

    const candleSeries = chart.addSeries(
      CandlestickSeries,
      {
        upColor: colors.up,
        downColor: colors.down,
        wickUpColor: colors.up,
        wickDownColor: colors.down,
        borderVisible: false,
        priceLineVisible: false,
        lastValueVisible: true,
      },
      0,
    );
    const rsiSeries = chart.addSeries(
      LineSeries,
      {
        color: colors.rsi,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 3,
        priceFormat: { type: "price", precision: 2, minMove: 0.01 },
        autoscaleInfoProvider: () => ({
          priceRange: { minValue: 0, maxValue: 100 },
        }),
      },
      1,
    );
    chart.panes()[0].setStretchFactor(3.2);
    chart.panes()[1].setStretchFactor(1);
    const levelLines = [70, 30].map((price) =>
      rsiSeries.createPriceLine({
        price,
        color: colors.level,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "",
      }),
    );

    const shade = new SessionShade();
    const priceDiv = new DivergenceLines("price");
    const rsiDiv = new DivergenceLines("rsi");
    candleSeries.attachPrimitive(shade);
    candleSeries.attachPrimitive(priceDiv);
    rsiSeries.attachPrimitive(rsiDiv);

    let fittedKey = "";
    let sawBars = false;

    const applyInitialRange = () => {
      const model = modelRef.current;
      const count = model.candles.length;
      if (count === 0) return;
      const span = initialVisibleBars(model.interval);
      if (count > span) {
        chart.timeScale().setVisibleLogicalRange({
          from: count - span,
          to: count + 6,
        });
      } else {
        chart.timeScale().fitContent();
      }
      candleSeries.priceScale().setAutoScale(true);
    };

    const paintOverlays = () => {
      const model = modelRef.current;
      const next = palette();
      shade.setCandles(model.candles, next.shade);
      const segments = model.showDivergences ? divergenceSegments(model.candles, model.divergences) : [];
      priceDiv.setSegments(segments, next);
      rsiDiv.setSegments(segments, next);
    };

    const paintSeries = (allowInitialRange: boolean) => {
      const model = modelRef.current;
      const next = palette();
      const visible = chart.timeScale().getVisibleRange();
      candleSeries.setData(model.candles.map((candle) => candlePoint(candle, next)));
      rsiSeries.setData(
        model.candles.flatMap((candle, index) => {
          const value = model.rsi[index];
          if (value == null || !Number.isFinite(value)) return [];
          return [{ time: candle.time as UTCTimestamp, value }];
        }),
      );
      const last = model.candles[model.candles.length - 1];
      if (last) {
        const digits = Math.abs(last.close) >= 1 ? 2 : 4;
        candleSeries.applyOptions({
          priceFormat: { type: "price", precision: digits, minMove: digits === 2 ? 0.01 : 0.0001 },
        });
      }
      chart.timeScale().applyOptions({
        timeVisible: isIntraday(model.interval),
        secondsVisible: false,
      });
      if (model.candles.length === 0) {
        sawBars = false;
        paintOverlays();
        return;
      }
      const fresh = !sawBars || fittedKey !== model.resetKey;
      if (allowInitialRange && fresh) {
        fittedKey = model.resetKey;
        applyInitialRange();
      } else if (visible) {
        chart.timeScale().setVisibleRange(visible);
      }
      sawBars = true;
      paintOverlays();
    };

    const paintTheme = () => {
      const next = palette();
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: next.bg },
          textColor: next.muted,
          fontFamily: next.mono,
          fontSize: 11,
          panes: { separatorColor: next.line, separatorHoverColor: next.muted },
        },
        grid: {
          vertLines: { color: next.grid },
          horzLines: { color: next.grid },
        },
        crosshair: {
          vertLine: { color: next.cross, labelBackgroundColor: next.ink },
          horzLine: { color: next.cross, labelBackgroundColor: next.ink },
        },
        rightPriceScale: { borderColor: next.line },
        timeScale: { borderColor: next.line },
      });
      candleSeries.applyOptions({
        upColor: next.up,
        downColor: next.down,
        wickUpColor: next.up,
        wickDownColor: next.down,
      });
      rsiSeries.applyOptions({ color: next.rsi });
      for (const line of levelLines) line.applyOptions({ color: next.level });
      const visible = chart.timeScale().getVisibleRange();
      candleSeries.setData(modelRef.current.candles.map((candle) => candlePoint(candle, next)));
      if (visible) chart.timeScale().setVisibleRange(visible);
      paintOverlays();
    };

    const onCrosshair = (param: MouseEventParams<Time>) => {
      const epoch = param.time == null ? null : epochOf(param.time);
      const bar = epoch == null ? undefined : param.seriesData.get(candleSeries);
      const rsiBar = epoch == null ? undefined : param.seriesData.get(rsiSeries);
      const ohlc = readOhlc(bar);
      if (!ohlc || epoch == null) {
        setHover(null);
        return;
      }
      const session = modelRef.current.candles.find((candle) => candle.time === epoch)?.session ?? "regular";
      setHover({
        time: epoch,
        ...ohlc,
        session,
        rsi: readValue(rsiBar),
      });
    };

    const onRange = () => {
      if (!hasMoreRef.current) return;
      const range = chart.timeScale().getVisibleLogicalRange();
      if (!range) return;
      const info = candleSeries.barsInLogicalRange(range);
      if (info && info.barsBefore < 40) onNeedOlderRef.current();
    };

    const onDoubleClick = () => {
      applyInitialRange();
    };

    chart.subscribeCrosshairMove(onCrosshair);
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange);
    container.addEventListener("dblclick", onDoubleClick);
    const observer = new MutationObserver(() => paintTheme());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    apiRef.current = { paintSeries, paintOverlays };
    paintSeries(true);

    return () => {
      apiRef.current = null;
      observer.disconnect();
      container.removeEventListener("dblclick", onDoubleClick);
      chart.remove();
    };
  }, []);

  useEffect(() => {
    apiRef.current?.paintSeries(true);
  }, [candles, rsi, interval, resetKey]);

  useEffect(() => {
    apiRef.current?.paintOverlays();
  }, [divergences, showDivergences]);

  const hovered = hover && candles.some((candle) => candle.time === hover.time) ? hover : null;
  const active = hovered ?? lastPoint(candles, rsi);
  const session = active ? sessionLabel(active.session, interval) : null;
  const rising = active ? active.close >= active.open : true;

  return (
    <div className="chart-frame">
      <div className="quote">
        {active ? (
          <>
            <span className="quote-time">{formatBarTime(active.time, interval)}</span>
            <span className="ohlc">
              <span>
                <b>O</b>
                {formatPrice(active.open)}
              </span>
              <span>
                <b>H</b>
                {formatPrice(active.high)}
              </span>
              <span>
                <b>L</b>
                {formatPrice(active.low)}
              </span>
              <span className={rising ? "up" : "down"}>
                <b>C</b>
                {formatPrice(active.close)}
              </span>
              <span>
                <b>RSI</b>
                {formatRsi(active.rsi)}
              </span>
              {session ? <span className="session-tag">{session}</span> : null}
            </span>
          </>
        ) : (
          <span className="quote-time">&nbsp;</span>
        )}
      </div>
      <div ref={containerRef} className="chart-canvas" />
    </div>
  );
}

function readOhlc(value: unknown): { open: number; high: number; low: number; close: number } | null {
  if (!value || typeof value !== "object") return null;
  const bar = value as Record<string, unknown>;
  if (
    typeof bar.open !== "number" ||
    typeof bar.high !== "number" ||
    typeof bar.low !== "number" ||
    typeof bar.close !== "number"
  ) {
    return null;
  }
  return { open: bar.open, high: bar.high, low: bar.low, close: bar.close };
}

function readValue(value: unknown): number | null {
  if (!value || typeof value !== "object") return null;
  const point = value as { value?: unknown };
  return typeof point.value === "number" ? point.value : null;
}

function lastPoint(candles: Candle[], values: (number | null)[]): Hover | null {
  const candle = candles[candles.length - 1];
  if (!candle) return null;
  return {
    time: candle.time,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    session: candle.session,
    rsi: values[values.length - 1] ?? null,
  };
}
