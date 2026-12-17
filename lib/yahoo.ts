import { ensureSplitAdjusted } from "./adjust";
import { intervalSpec } from "./intervals";
import { nyParts, nyToEpoch, sessionAt } from "./time";
import type { Candle, IntervalId, Listing, Split } from "./types";

const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export class PriceError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type CandlePage = {
  candles: Candle[];
  hasMore: boolean;
  longName: string | null;
  marketTime?: number;
};

type YahooPayload = {
  chart?: {
    result?: Array<{
      meta?: { regularMarketTime?: number; longName?: string; shortName?: string };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
        }>;
      };
      events?: {
        splits?: Record<string, { date?: number; numerator?: number; denominator?: number }>;
      };
    }> | null;
    error?: { description?: string } | null;
  };
};

export async function loadCandles(listing: Listing, interval: IntervalId, before: number | null, recent = false): Promise<CandlePage> {
  const spec = intervalSpec(interval);
  const now = Math.floor(Date.now() / 1000);
  const cap = spec.maxAgeSec == null ? 0 : now - spec.maxAgeSec;

  if (before != null && spec.maxAgeSec != null && before <= cap + 60) {
    return { candles: [], hasMore: false, longName: null };
  }

  const period2 = before ?? now + 60;
  const historyStart = Math.max(cap, period2 - (before ? spec.chunkSec : spec.initialSec));
  const period1 = recent
    ? now - (spec.intraday ? 5 : 90) * 86400
    : spec.maxAgeSec == null ? 0 : historyStart;

  const payload = await fetchChart(listing.yahooSymbol, spec.yahoo, period1, period2, spec.intraday);
  const result = payload.chart?.result?.[0];
  if (!result) {
    throw new PriceError(publicMessage(listing.yahooSymbol, payload.chart?.error?.description), 404);
  }

  const candles = ensureSplitAdjusted(parseCandles(result, interval), parseSplits(result.events?.splits));
  const longName = result.meta?.longName || result.meta?.shortName || null;

  if (candles.length === 0) {
    throw new PriceError(`Yahoo Finance has no ${spec.label} bars for ${listing.symbol}.`, 404);
  }

  let hasMore = false;
  if (spec.maxAgeSec != null) {
    const oldest = candles[0].time;
    const reachedCap = period1 <= cap + 120;
    const slack = spec.yahoo === "1m" ? 4 * 86400 : 6 * 86400;
    const hitListingStart = oldest > period1 + slack;
    hasMore = !reachedCap && !hitListingStart;
  }

  return { candles, hasMore, longName, marketTime: result.meta?.regularMarketTime };
}

async function fetchChart(
  yahooSymbol: string,
  interval: string,
  period1: number,
  period2: number,
  intraday: boolean,
): Promise<YahooPayload> {
  let lastError: PriceError | null = null;
  for (const host of HOSTS) {
    const url = new URL(`https://${host}/v8/finance/chart/${encodeURIComponent(yahooSymbol)}`);
    url.searchParams.set("interval", interval);
    url.searchParams.set("period1", String(Math.floor(period1)));
    url.searchParams.set("period2", String(Math.floor(period2)));
    url.searchParams.set("events", "split");
    url.searchParams.set("includeAdjustedClose", "false");
    if (intraday) url.searchParams.set("includePrePost", "true");
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      const text = await response.text();
      let payload: YahooPayload;
      try {
        payload = JSON.parse(text) as YahooPayload;
      } catch {
        lastError = new PriceError(publicMessage(yahooSymbol), response.ok ? 502 : 502);
        continue;
      }
      if (!response.ok || !payload.chart?.result?.[0]) {
        const description = payload.chart?.error?.description;
        if (response.status === 404 || /not found|no data/i.test(description ?? "")) {
          throw new PriceError(publicMessage(yahooSymbol, description), 404);
        }
        lastError = new PriceError(publicMessage(yahooSymbol, description), 502);
        continue;
      }
      return payload;
    } catch (error) {
      if (error instanceof PriceError) throw error;
      lastError = new PriceError(publicMessage(yahooSymbol), 502);
    }
  }
  throw lastError ?? new PriceError(publicMessage(yahooSymbol), 502);
}

function parseCandles(result: NonNullable<NonNullable<YahooPayload["chart"]>["result"]>[number], interval: IntervalId): Candle[] {
  const { intraday } = intervalSpec(interval);
  const stamps = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0];
  if (!quote) return [];
  const opens = quote.open ?? [];
  const highs = quote.high ?? [];
  const lows = quote.low ?? [];
  const closes = quote.close ?? [];
  const byTime = new Map<number, Candle>();
  for (let i = 0; i < stamps.length; i += 1) {
    const open = opens[i];
    const high = highs[i];
    const low = lows[i];
    const close = closes[i];
    if (open == null || high == null || low == null || close == null) continue;
    if (!Number.isFinite(open) || !Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(close)) continue;
    if (high < low) continue;
    // Yahoo can append a trade (or today's OHLC) after the unfinished bar.
    const time = i === stamps.length - 1 ? barStart(stamps[i], interval) : stamps[i];
    const prior = byTime.get(time);
    if (prior) {
      prior.high = Math.max(prior.high, high);
      prior.low = Math.min(prior.low, low);
      prior.close = close;
      continue;
    }
    byTime.set(time, {
      time,
      open,
      high,
      low,
      close,
      session: intraday ? sessionAt(time) : "regular",
    });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

function barStart(time: number, interval: IntervalId): number {
  const { year, month, day } = nyParts(time);
  if (interval === "1M") return nyToEpoch(year, month, 1, 0, 0);
  if (interval === "1W") {
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    return nyToEpoch(year, month, day - (weekday + 6) % 7, 0, 0);
  }
  if (interval === "1D") return nyToEpoch(year, month, day, 9, 30);
  const minutes = interval === "1m" ? 1 : interval === "5m" ? 5 : interval === "15m" ? 15 : 60;
  const offset = minutes === 60 && sessionAt(time) === "regular" ? 30 : 0;
  return time - ((time - offset * 60) % (minutes * 60));
}

function parseSplits(raw: Record<string, { date?: number; numerator?: number; denominator?: number }> | undefined): Split[] {
  if (!raw) return [];
  const splits: Split[] = [];
  for (const value of Object.values(raw)) {
    const time = value.date;
    const numerator = value.numerator;
    const denominator = value.denominator;
    if (time == null || numerator == null || denominator == null) continue;
    if (!Number.isFinite(time) || !Number.isFinite(numerator) || !Number.isFinite(denominator)) continue;
    splits.push({ time, numerator, denominator });
  }
  return splits;
}

function publicMessage(symbol: string, detail?: string): string {
  if (detail && /not found|no data|404/i.test(detail)) {
    return `Yahoo Finance has no price history for ${symbol}.`;
  }
  return `Price data for ${symbol} is unavailable right now.`;
}
