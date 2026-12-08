"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { prepareBars, mergeCandles } from "@/lib/aggregate";
import { findRsiDivergences } from "@/lib/divergence";
import { INTERVALS, isInterval } from "@/lib/intervals";
import { normalizeInput } from "@/lib/listings";
import { wilderRsi } from "@/lib/rsi";
import type { Candle, IntervalId } from "@/lib/types";
import { PriceChart } from "./PriceChart";

function initialSelection(): { symbol: string; interval: IntervalId } {
  const params = new URLSearchParams(window.location.search);
  const requested = normalizeInput(params.get("symbol") || "AAPL");
  const intervalParam = params.get("interval");
  return {
    symbol: requested || "AAPL",
    interval: intervalParam && isInterval(intervalParam) ? intervalParam : "1D",
  };
}

type QuoteMeta = {
  symbol: string;
  name: string;
  exchange: string;
  kind: "stock" | "etf";
};

type CandleResponse = QuoteMeta & {
  hasMore: boolean;
  candles: Candle[];
};

export function ChartApp() {
  const [selection] = useState(initialSelection);
  const [draft, setDraft] = useState(selection.symbol);
  const [symbol, setSymbol] = useState(selection.symbol);
  const [interval, setInterval] = useState<IntervalId>(selection.interval);
  const [extended, setExtended] = useState(false);
  const [showDivergences, setShowDivergences] = useState(true);
  const [rsiPeriod, setRsiPeriod] = useState(14);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderNote, setOlderNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<QuoteMeta | null>(null);
  const [raw, setRaw] = useState<Candle[]>([]);
  const [hasMore, setHasMore] = useState(false);

  const rawRef = useRef(raw);
  const hasMoreRef = useRef(hasMore);
  const generation = useRef(0);
  const olderFlight = useRef(false);

  useEffect(() => {
    rawRef.current = raw;
    hasMoreRef.current = hasMore;
  }, [raw, hasMore]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("symbol", symbol);
    url.searchParams.set("interval", interval);
    window.history.replaceState(null, "", url);
  }, [symbol, interval]);

  useEffect(() => {
    const gen = ++generation.current;
    const controller = new AbortController();
    const params = new URLSearchParams({ symbol, interval });
    fetch(`/api/candles?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json()) as CandleResponse & { error?: string };
        if (!response.ok) throw new Error(body.error || "The chart could not be loaded.");
        return body;
      })
      .then((body) => {
        if (gen !== generation.current) return;
        setMeta({ symbol: body.symbol, name: body.name, exchange: body.exchange, kind: body.kind });
        setRaw(body.candles);
        setHasMore(body.hasMore);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        if (gen !== generation.current) return;
        setError(reason instanceof Error ? reason.message : "The chart could not be loaded.");
      })
      .finally(() => {
        if (gen === generation.current) setLoading(false);
      });

    return () => controller.abort();
  }, [symbol, interval]);

  const onNeedOlder = useCallback(() => {
    if (olderFlight.current || !hasMoreRef.current) return;
    const first = rawRef.current[0];
    if (!first) return;
    const gen = generation.current;
    olderFlight.current = true;
    setLoadingOlder(true);
    const params = new URLSearchParams({
      symbol,
      interval,
      before: String(first.time),
    });
    fetch(`/api/candles?${params}`)
      .then(async (response) => {
        const body = (await response.json()) as CandleResponse & { error?: string };
        if (!response.ok) throw new Error(body.error || "Earlier bars could not be loaded.");
        return body;
      })
      .then((body) => {
        if (gen !== generation.current) return;
        if (body.candles.length === 0) {
          setHasMore(false);
          return;
        }
        setRaw((current) => mergeCandles(body.candles, current));
        setHasMore(body.hasMore);
        setOlderNote(null);
      })
      .catch((reason: unknown) => {
        if (gen !== generation.current) return;
        setOlderNote(reason instanceof Error ? reason.message : "Earlier bars could not be loaded.");
      })
      .finally(() => {
        olderFlight.current = false;
        if (gen === generation.current) setLoadingOlder(false);
      });
  }, [symbol, interval]);

  const intraday = interval === "1m" || interval === "5m" || interval === "15m" || interval === "1h" || interval === "4h";
  const bars = useMemo(() => prepareBars(raw, interval, extended), [raw, interval, extended]);
  const rsi = useMemo(() => wilderRsi(bars.map((bar) => bar.close), rsiPeriod), [bars, rsiPeriod]);
  const divergences = useMemo(
    () =>
      findRsiDivergences({
        high: bars.map((bar) => bar.high),
        low: bars.map((bar) => bar.low),
        rsi,
      }),
    [bars, rsi],
  );
  const spec = INTERVALS.find((item) => item.id === interval) ?? INTERVALS[5];

  function begin(nextSymbol: string, nextInterval: IntervalId) {
    setLoading(true);
    setError(null);
    setOlderNote(null);
    setRaw([]);
    setMeta(null);
    setHasMore(false);
    setDraft(nextSymbol);
    setSymbol(nextSymbol);
    setInterval(nextInterval);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = normalizeInput(draft);
    if (!next) return;
    begin(next, interval);
  }

  return (
    <div className="app">
      <header className="toolbar">
        <div className="brand-row">
          <div className="brand">
            <div className="wordmark">Field</div>
            <div className="tag">US stocks and ETFs</div>
          </div>
          <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label="Toggle color theme">
            <Sun />
            <Moon />
          </button>
        </div>

        <form className="symbol-row" onSubmit={submit}>
          <label className="sr-only" htmlFor="ticker">
            Ticker
          </label>
          <input
            id="ticker"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            autoCapitalize="characters"
            autoCorrect="off"
            maxLength={16}
            placeholder="AAPL"
            enterKeyHint="go"
          />
          <button type="submit" className="go">
            Chart
          </button>
          <div className="identity">
            {meta ? (
              <>
                <span className="name">{meta.name}</span>
                <span className="exchange">{meta.exchange}</span>
              </>
            ) : loading ? (
              <span className="exchange">Checking the listing…</span>
            ) : null}
          </div>
        </form>

        {error ? (
          <p className="banner" role="alert">
            {error}
          </p>
        ) : null}

        <div className="control-row">
          <div className="segments" role="group" aria-label="Interval">
            {INTERVALS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.id === interval}
                onClick={() => {
                  if (item.id !== interval) begin(symbol, item.id);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="rsi-field">
            RSI
            <input
              type="number"
              min={2}
              max={100}
              step={1}
              value={rsiPeriod}
              aria-label="RSI period"
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isInteger(next) && next >= 2 && next <= 100) setRsiPeriod(next);
              }}
            />
          </label>
          <button
            type="button"
            className="pill"
            aria-pressed={intraday && extended}
            disabled={!intraday}
            onClick={() => setExtended((value) => !value)}
          >
            Extended hours
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={showDivergences}
            onClick={() => setShowDivergences((value) => !value)}
          >
            Divergences
          </button>
        </div>
        <p className="note">
          {spec.note} Prices are split-adjusted.
          {loadingOlder ? " Loading earlier bars…" : ""}
          {olderNote ? ` ${olderNote}` : ""}
        </p>
      </header>

      <main className="stage">
        {loading && raw.length === 0 ? <div className="chart-status">Loading {symbol}…</div> : null}
        {!loading && error && raw.length === 0 ? <div className="chart-status">No chart for this symbol.</div> : null}
        <PriceChart
          candles={bars}
          rsi={rsi}
          divergences={divergences}
          showDivergences={showDivergences}
          interval={interval}
          resetKey={`${symbol}|${interval}`}
          hasMore={hasMore}
          onNeedOlder={onNeedOlder}
        />
      </main>
    </div>
  );
}

function toggleTheme() {
  const root = document.documentElement;
  const current = root.dataset.theme === "dark" ? "dark" : "light";
  const next = current === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  root.style.colorScheme = next;
  try {
    localStorage.setItem("theme", next);
  } catch {
    /* private mode */
  }
}

function Sun() {
  return (
    <svg className="icon-sun" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4 19 19M19 5l-1.6 1.6M6.6 17.4 5 19" />
    </svg>
  );
}

function Moon() {
  return (
    <svg className="icon-moon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15.5 3.2a8.2 8.2 0 1 0 5.3 14.2A8.4 8.4 0 0 1 15.5 3.2Z" />
    </svg>
  );
}
