# Field

Candlestick charts for US-listed stocks and ETFs, with the RSI number on the chart and regular divergences drawn on price and RSI. No sign-in.

Live: [rsi.aravjain.dev](https://rsi.aravjain.dev)

I built Field after TradingView stopped me at a sign-in wall in a Tesla browser, before I could see the RSI number. Type a ticker, see the candles, see the number.

## What it does

- **Symbols:** US-listed stocks and ETFs, checked against the Nasdaq Trader symbol directory. Warrants, rights, units, notes, debentures, ETNs, bonds, test issues, OTC and non-US listings, crypto, forex, futures and indices are rejected.
- **Intervals:** 1m, 5m, 15m, 1h, 4h, daily, weekly and monthly. 4-hour bars start at 4:00, 8:00, 9:30, 13:30 and 16:00 ET. On half days a single 13:00 bar replaces the last two.
- **Extended hours:** on by default for intraday charts, drawn lighter. Pre-market is 4:00–9:30 ET and after-hours is 16:00–20:00 ET (13:00–17:00 on half days). Daily, weekly and monthly bars cover the regular session.
- **RSI:** Wilder smoothing seeded with a simple average, the same definition as TradingView's `ta.rsi`. Period 2–100, default 14.
- **Divergences:** regular only, not hidden. RSI pivots need five bars on each side and must be 5–60 bars apart.
- **Prices:** split-adjusted, not dividend-adjusted. Data comes from Yahoo Finance, may be delayed, and refreshes while the tab is visible.
- **History:** about 30 days of 1-minute bars, 60 days of 5- and 15-minute bars, and 730 days of 1-hour and 4-hour bars. Pan left to load more. Daily, weekly and monthly load everything Yahoo publishes.
- **Links:** the URL holds the setup, for example [`/?symbol=NVDA&interval=1h&extended=1`](https://rsi.aravjain.dev/?symbol=NVDA&interval=1h&extended=1).

## Stack

- Next.js 16 (App Router, Cache Components), React 19, TypeScript
- [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/)
- Tailwind CSS 4, Base UI and shadcn components
- Vitest, ESLint, pnpm, Node.js 26
- Hosted on Vercel

## Run it locally

Use Node.js 26 and pnpm 11.29.2 (pinned in `package.json`). There are no environment variables or API keys.

```bash
pnpm install --frozen-lockfile
pnpm dev            # http://localhost:3000
```

```bash
pnpm lint
pnpm test
pnpm build
pnpm start          # serve the production build
```

CI also type-checks and confirms the built page loads the chart client up front:

```bash
pnpm exec next typegen && pnpm exec tsc --noEmit
pnpm exec node --test tests/chart-startup.mjs   # after pnpm build
```

The scripts `tests/chart-layout.sh` and `tests/interval-visibility.sh` are manual browser checks. They need a running app and [agent-browser](https://github.com/vercel-labs/agent-browser).

## Layout

- `app/`: pages, icon and social image routes, and `api/candles`, which validates the ticker and fetches bars from Yahoo
- `components/`: the chart UI
- `lib/`: RSI, divergences, session buckets, split adjustment and listing rules, with their tests
- `tests/`: build and browser checks

## Security

See [SECURITY.md](SECURITY.md) to report a vulnerability.

## License

[MIT](LICENSE). Copyright 2026 Arav Jain.
