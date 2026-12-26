import type { CanvasRenderingTarget2D } from "fancy-canvas";
import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
  UTCTimestamp,
} from "lightweight-charts";
import type { Candle, Divergence } from "@/lib/types";

export type OverlayColors = {
  bull: string;
  bear: string;
  shade: string;
};

export type DivergenceSegment = {
  time1: UTCTimestamp;
  time2: UTCTimestamp;
  price1: number;
  price2: number;
  rsi1: number;
  rsi2: number;
  kind: Divergence["kind"];
};

export function divergenceSegments(
  candles: readonly Candle[],
  divergences: readonly Divergence[],
): DivergenceSegment[] {
  const segments: DivergenceSegment[] = [];
  for (const item of divergences) {
    const from = candles[item.from];
    const to = candles[item.to];
    if (!from || !to) continue;
    segments.push({
      time1: from.time as UTCTimestamp,
      time2: to.time as UTCTimestamp,
      price1: item.priceFrom,
      price2: item.priceTo,
      rsi1: item.rsiFrom,
      rsi2: item.rsiTo,
      kind: item.kind,
    });
  }
  return segments;
}

type SeriesHandle = ISeriesApi<"Candlestick"> | ISeriesApi<"Line">;

class SessionRenderer implements IPrimitivePaneRenderer {
  constructor(private readonly source: SessionShade) {}

  draw(): void {}

  drawBackground(target: CanvasRenderingTarget2D): void {
    const { chart, candles, color } = this.source;
    if (!chart || !color || candles.length === 0) return;
    const timeScale = chart.timeScale();
    const range = timeScale.getVisibleLogicalRange();
    if (!range) return;
    // The price series supplies every time point, including the RSI warm-up.
    const first = Math.max(0, Math.floor(range.from));
    const last = Math.min(candles.length - 1, Math.ceil(range.to));
    const spacing = timeScale.options().barSpacing;
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const ratio = scope.horizontalPixelRatio;
      const half = (spacing * ratio) / 2;
      ctx.fillStyle = color;
      for (let i = first; i <= last; i += 1) {
        const candle = candles[i];
        if (candle.session === "regular") continue;
        const x = timeScale.timeToCoordinate(candle.time as UTCTimestamp);
        if (x == null) continue;
        const left = Math.round(x * ratio - half);
        const right = Math.round(x * ratio + half);
        ctx.fillRect(left, 0, right - left, scope.bitmapSize.height);
      }
    });
  }
}

class SessionView implements IPrimitivePaneView {
  private readonly paneRenderer: SessionRenderer;
  constructor(source: SessionShade) {
    this.paneRenderer = new SessionRenderer(source);
  }
  zOrder(): "bottom" {
    return "bottom";
  }
  renderer(): IPrimitivePaneRenderer {
    return this.paneRenderer;
  }
}

export class SessionShade implements ISeriesPrimitive<Time> {
  chart: IChartApi | null = null;
  candles: Candle[] = [];
  color = "";
  private requestUpdate: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];

  constructor() {
    this.views = [new SessionView(this)];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart;
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.requestUpdate = null;
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  setCandles(candles: Candle[], color: string): void {
    this.candles = candles;
    this.color = color;
    this.requestUpdate?.();
  }
}

class DivergenceRenderer implements IPrimitivePaneRenderer {
  constructor(private readonly source: DivergenceLines) {}

  draw(target: CanvasRenderingTarget2D): void {
    const { chart, series, segments, mode, colors } = this.source;
    if (!chart || !series || segments.length === 0) return;
    const timeScale = chart.timeScale();
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const hr = scope.horizontalPixelRatio;
      const vr = scope.verticalPixelRatio;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = `${Math.round(11 * vr)}px ${getComputedStyle(document.body).fontFamily}`;

      for (const segment of segments) {
        const x1 = timeScale.timeToCoordinate(segment.time1);
        const x2 = timeScale.timeToCoordinate(segment.time2);
        const y1 = series.priceToCoordinate(mode === "price" ? segment.price1 : segment.rsi1);
        const y2 = series.priceToCoordinate(mode === "price" ? segment.price2 : segment.rsi2);
        if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
        const color = segment.kind === "bullish" ? colors.bull : colors.bear;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = Math.max(1, 1.25 * hr);
        ctx.beginPath();
        ctx.moveTo(x1 * hr, y1 * vr);
        ctx.lineTo(x2 * hr, y2 * vr);
        ctx.stroke();
        for (const [x, y] of [
          [x1, y1],
          [x2, y2],
        ] as const) {
          ctx.beginPath();
          ctx.arc(x * hr, y * vr, 2.4 * hr, 0, Math.PI * 2);
          ctx.fill();
        }
        if (Math.abs(x2 - x1) > 36) {
          const label = segment.kind === "bullish" ? "Bull" : "Bear";
          const below = segment.kind === "bullish";
          ctx.fillText(label, x2 * hr + 6 * hr, y2 * vr + (below ? 12 : -12) * vr);
        }
      }
    });
  }
}

class DivergenceView implements IPrimitivePaneView {
  private readonly paneRenderer: DivergenceRenderer;
  constructor(source: DivergenceLines) {
    this.paneRenderer = new DivergenceRenderer(source);
  }
  zOrder(): "top" {
    return "top";
  }
  renderer(): IPrimitivePaneRenderer {
    return this.paneRenderer;
  }
}

export class DivergenceLines implements ISeriesPrimitive<Time> {
  chart: IChartApi | null = null;
  series: SeriesHandle | null = null;
  segments: DivergenceSegment[] = [];
  mode: "price" | "rsi" = "price";
  colors: OverlayColors = { bull: "#0c7a52", bear: "#c43838", shade: "transparent" };
  private requestUpdate: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];

  constructor(mode: "price" | "rsi") {
    this.mode = mode;
    this.views = [new DivergenceView(this)];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart;
    this.series = param.series as SeriesHandle;
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = null;
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  setSegments(segments: DivergenceSegment[], colors: OverlayColors): void {
    this.segments = segments;
    this.colors = colors;
    this.requestUpdate?.();
  }
}
