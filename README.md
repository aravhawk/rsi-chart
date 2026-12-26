# Field

Candlestick charts for US-listed stocks and ETFs. The RSI number sits on the chart, regular divergences are drawn on price and on RSI, and nothing asks you to sign in.

Live app: [rsi.aravhawk.com](https://rsi.aravhawk.com)

## Why it exists

I buy and sell off RSI most of the time, and I watch for divergences while I do it. TradingView is fine at a desk. It was not fine in the Tesla browser. The car was on Full Self-Driving, I opened TradingView to check a name, and it stopped me at a sign-in wall before I could even see the RSI number. I called Grok from the car and built Field right then: type a ticker, see the candles, see the number.

## What it shows

- **US stocks and ETFs only.** Every symbol is checked against the Nasdaq Trader symbol directory, which covers Nasdaq, NYSE, NYSE American, NYSE Arca, Cboe BZX, IEX, and NYSE Texas. Warrants, rights, units, notes, debentures, ETNs, bonds, and test issues are rejected. So are names that are not in that directory: OTC and pink sheets, non-US listings, crypto, forex, futures, and indices.
- **Intervals.** 1m, 5m, 15m, 1h, 4h, daily, weekly, and monthly. The 4-hour chart groups hourly bars starting at 4:00, 8:00, 9:30, 13:30, and 16:00 ET. On half days, a single 13:00 ET bucket replaces the last two so no candle crosses the close.
- **Extended hours.** Intraday charts include pre-market (4:00–9:30 ET) and after-hours (16:00–20:00 ET) by default. On half days, the regular session ends at 13:00 ET and after-hours runs from 13:00 to 17:00 ET. Extended candles appear lighter. Turn the switch off for the regular session only. Daily, weekly, and monthly bars cover the regular session. Turning the switch on from those charts opens the 1-hour chart. The link remembers `?extended=0` or `?extended=1`.
- **RSI.** Wilder smoothing, seeded with the first simple average. That is the same definition as TradingView’s `ta.rsi`. The period field accepts 2 through 100 and starts at 14.
- **Divergences.** Regular only. An RSI pivot needs five bars on each side. Price at those pivots is compared, and the two pivots have to be 5 to 60 bars apart. Bullish: price makes a lower low while RSI makes a higher low. Bearish: price makes a higher high while RSI makes a lower high. Hidden divergences are not drawn.
- **Prices** are split-adjusted, not dividend-adjusted. If a Yahoo response is still raw across a split, older bars are scaled.
- **History.** Yahoo’s caps are about 30 days of 1-minute bars (8 days per request), about 60 days of 5- and 15-minute bars, and about 730 days of 1-hour bars. Pan left and the next chunk loads. Daily, weekly, and monthly charts load the full history Yahoo publishes. The monthly series can start later than the first daily bar.
- **A link is the whole setup.** `/?symbol=NVDA&interval=1h&extended=1`

The canvas is [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/). The footer of the app links back to TradingView for that reason.

## Run it locally

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). `pnpm build` is the production build Vercel runs. There are no environment variables and no API keys. Quotes come from Yahoo Finance’s chart endpoint, and the symbol list comes from Nasdaq Trader’s public files.

## Deploy on Vercel

Import the GitHub repo and leave the framework preset on Next.js. The build command is `next build`. Output is the default Next.js deployment. No install or output overrides, and no environment variables to fill in.

The app is the App Router, written in TypeScript and TSX:

- `app/page.tsx` is a server component. It reads `symbol`, `interval`, and `extended` from the URL. That read sits inside Suspense, so the loading shell can still prerender and the rest of the page streams.
- `components/ChartApp.tsx` and `components/PriceChart.tsx` are client components, loaded with server rendering off. The canvas and the saved theme both need the browser. RSI, divergences, session buckets, and split adjustment are plain TypeScript under `lib/` and are covered by Vitest.
- `app/api/candles/route.ts` is a Node.js route handler. It checks the ticker, then asks Yahoo for bars. Visible charts request recent bars five seconds after each response and refresh on tab return. Latest prices bypass caching. The displayed time is Yahoo’s regular-session quote time, even during extended hours. Data may be delayed and unfinished candles can change. Only older history requests are cached at the edge for 20 seconds (`s-maxage=20, stale-while-revalidate=40`). The function limit is 30 seconds, with a 12-second timeout on each Yahoo host and a fallback from `query1` to `query2`.
- The Nasdaq directory is cached for an hour with Cache Components (`use cache` and `cacheLife("hours")`), and again in memory on the instance for 12 hours, so a cold start does not have to download both symbol files before it can answer.
- `cacheComponents` and `partialPrefetching` are on in `next.config.ts`. Icons and Open Graph images are generated TSX routes.

The canonical URL is [rsi.aravhawk.com](https://rsi.aravhawk.com). The old `rsi-chart.vercel.app` host redirects there.

## License

[MIT](LICENSE). Copyright 2026 Arav Jain.
