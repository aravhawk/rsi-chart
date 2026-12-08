export type Session = "pre" | "regular" | "post";

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  session: Session;
};

export type Split = {
  time: number;
  numerator: number;
  denominator: number;
};

export type ListingKind = "stock" | "etf";

export type Listing = {
  symbol: string;
  yahooSymbol: string;
  name: string;
  exchange: string;
  kind: ListingKind;
};

export type IntervalId = "1m" | "5m" | "15m" | "1h" | "4h" | "1D" | "1W" | "1M";

export type DivergenceKind = "bullish" | "bearish";

export type Divergence = {
  kind: DivergenceKind;
  from: number;
  to: number;
  priceFrom: number;
  priceTo: number;
  rsiFrom: number;
  rsiTo: number;
};
