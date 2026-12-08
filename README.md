# Field

Candlestick charts for US-listed stocks and ETFs, with a Wilder RSI pane and regular RSI divergences. Nothing else.

## Run

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). `npm run build` produces the production build for Vercel.

## Data

- **Listings.** Every symbol is checked against the Nasdaq Trader symbol directory (`nasdaqlisted.txt` and `otherlisted.txt`). That covers NASDAQ, NYSE, NYSE American, NYSE Arca, Cboe BZX, IEX, NYSE Texas, and the other US tapes in those files. Test issues, warrants, rights, units, notes, debentures, ETNs, and straight bonds are rejected. So are symbols that are not in the directory: OTC and pink sheets, non-US listings, crypto, forex, futures, and indices.
- **Prices.** Daily, weekly, and monthly bars come from the Yahoo Finance chart API and are split-adjusted (not dividend-adjusted). If a response is still raw across a split, older bars are scaled. Intraday bars include pre-market and after-hours when Extended hours is on.
- **History caps**, from Yahoo: about 30 days of 1-minute bars (8 days per request), about 60 days of 5- and 15-minute bars, and about 730 days of 1-hour bars. 4-hour bars are aggregated from the 1-hour series on the US session (4:00, 8:00, 9:30, 13:30, 16:00 ET). Older intraday bars load when you pan left. Daily, weekly, and monthly charts load the full history Yahoo publishes.

RSI is Wilder’s smoothing seeded with the first simple average, the same definition as TradingView’s `ta.rsi`. Divergences are regular only: RSI pivot lows and highs with a 5-bar lookback on each side, compared with price at those bars, 5 to 60 bars apart.
