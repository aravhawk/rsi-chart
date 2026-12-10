"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Moon, Sun } from "lucide-react";
import { prepareBars, mergeCandles } from "@/lib/aggregate";
import { findRsiDivergences } from "@/lib/divergence";
import { INTERVALS, isInterval } from "@/lib/intervals";
import { normalizeInput } from "@/lib/listings";
import { wilderRsi } from "@/lib/rsi";
import type { Candle, IntervalId } from "@/lib/types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { SegmentedControl, SegmentedControlItem } from "./ui/segmented-control";
import { Switch } from "./ui/switch";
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
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );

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
    <div className="desk">
      <header className="rail">
        <div className="rail-main">
          <div className="mark">Field</div>
          <form className="symbol-form" onSubmit={submit}>
            <label className="sr-only" htmlFor="ticker">
              Ticker
            </label>
            <Input
              id="ticker"
              className="ticker"
              size="lg"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              spellCheck={false}
              autoCapitalize="characters"
              autoCorrect="off"
              maxLength={16}
              placeholder="AAPL"
              enterKeyHint="go"
            />
            <Button type="submit" size="lg" className="chart-go">
              Chart
            </Button>
          </form>
          <div className="identity">
            {meta ? (
              <>
                <span className="name">{meta.name}</span>
                <span className="exchange">
                  {meta.exchange}
                  <span className="kind">{meta.kind === "etf" ? "ETF" : "Stock"}</span>
                </span>
              </>
            ) : loading ? (
              <span className="exchange">Checking the listing…</span>
            ) : null}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="theme-toggle"
            onClick={() => {
              const next = theme === "dark" ? "light" : "dark";
              applyTheme(next);
              setTheme(next);
            }}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {theme === "dark" ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
          </Button>
        </div>

        {error ? (
          <p className="banner" role="alert">
            {error}
          </p>
        ) : null}

        <div className="rail-controls">
          <div className="interval-scroll">
            <SegmentedControl role="group" aria-label="Interval" className="interval-control" size="lg">
              {INTERVALS.map((item) => (
                <SegmentedControlItem
                  key={item.id}
                  data-checked={item.id === interval ? "" : undefined}
                  aria-pressed={item.id === interval}
                  onClick={() => {
                    if (item.id !== interval) begin(symbol, item.id);
                  }}
                >
                  {item.label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
          <div className="rail-options">
            <label className="rsi-field">
              <span>RSI</span>
              <Input
                className="rsi-input"
                size="lg"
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
            <div className="switch-row">
              <label className={`switch-field${intraday ? "" : " is-disabled"}`}>
                <Switch
                  checked={intraday && extended}
                  disabled={!intraday}
                  onCheckedChange={(checked) => setExtended(checked)}
                />
                <span>Extended hours</span>
              </label>
              <label className="switch-field">
                <Switch checked={showDivergences} onCheckedChange={(checked) => setShowDivergences(checked)} />
                <span>Divergences</span>
              </label>
            </div>
          </div>
        </div>
        <p className="note">
          {spec.note} Prices are split-adjusted.
          {loadingOlder ? " Loading earlier bars…" : ""}
          {olderNote ? ` ${olderNote}` : ""}
          <span className="credit-sep" aria-hidden="true">
            ·
          </span>
          <a className="credit" href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
            TradingView
          </a>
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

function applyTheme(next: "light" | "dark") {
  const root = document.documentElement;
  root.dataset.theme = next;
  root.style.colorScheme = next;
  root.classList.toggle("dark", next === "dark");
  const themeColor = next === "dark" ? "#000000" : "#ffffff";
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = themeColor;
    meta.removeAttribute("media");
  }
  try {
    localStorage.setItem("theme", next);
  } catch {
    /* private mode */
  }
}
