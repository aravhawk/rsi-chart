import type { Listing, ListingKind } from "./types";

const NASDAQ_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt";
const OTHER_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt";
const TTL_MS = 12 * 60 * 60 * 1000;

const NASDAQ_MARKET: Record<string, string> = {
  Q: "Nasdaq Global Select",
  G: "Nasdaq Global",
  S: "Nasdaq Capital",
};

const OTHER_EXCHANGE: Record<string, string> = {
  A: "NYSE American",
  N: "NYSE",
  P: "NYSE Arca",
  Z: "Cboe BZX",
  V: "IEX",
  F: "NYSE Texas",
  M: "NYSE Texas",
};

export type Directory = {
  byAlias: Map<string, Listing>;
  rejected: Map<string, string>;
};

export type Lookup =
  | { ok: true; listing: Listing }
  | { ok: false; message: string };

type RejectionKind = "etn" | "warrant" | "right" | "unit" | "note" | "bond" | "when-issued";

const REJECTION_LABEL: Record<RejectionKind, string> = {
  etn: "an exchange-traded note",
  warrant: "a warrant",
  right: "a rights issue",
  unit: "a unit",
  note: "a note or debenture",
  bond: "a bond",
  "when-issued": "a when-issued contract",
};

let cache: { at: number; directory: Directory } | null = null;

export function normalizeInput(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "").replace(/\//g, ".");
}

export function toYahooSymbol(official: string): string {
  if (official.includes("$")) {
    const [base, series] = official.split("$");
    return `${base}-P${series}`;
  }
  if (official.includes(".")) return official.replace(/\./g, "-");
  return official;
}

export function symbolAliases(official: string): string[] {
  const set = new Set<string>();
  const add = (value: string) => {
    const next = value.trim().toUpperCase();
    if (next) set.add(next);
  };
  add(official);
  add(official.replace(/\./g, "-"));
  add(official.replace(/-/g, "."));
  if (official.includes("$")) {
    const [base, series] = official.split("$");
    add(`${base}-P${series}`);
    add(`${base}.${series}`);
    add(`${base}-${series}`);
    add(`${base}${series}`);
  }
  return [...set];
}

/**
 * Non-equity names in the symbol directory: warrants, rights, SPAC units,
 * notes, debentures, ETNs, and straight bonds. ETFs stay, including bond ETFs.
 * Preferred stock and listed partnership units stay; they are the traded equity.
 */
export function rejectionKind(name: string, etf: boolean): RejectionKind | null {
  const text = name.toLowerCase();
  if (/\betns?\b/.test(text) || text.includes("exchange traded note") || text.includes("exchange-traded note")) {
    return "etn";
  }
  if (etf) return null;
  if (/\bwarrants?\b/.test(text)) return "warrant";
  if (/\bwhen[\s-]issued\b/.test(text)) return "when-issued";
  if (isSubscriptionRight(text)) return "right";
  if (/\b(notes?|debentures?)\b/.test(text)) return "note";
  if (/\bbonds?\b/.test(text) && !/\b(fund|trust|shares|etf)\b/.test(text)) return "bond";
  if (isBundleUnit(text)) return "unit";
  return null;
}

function isSubscriptionRight(text: string): boolean {
  if (!/\brights?\b/.test(text)) return false;
  return / - rights\b/.test(text) || /\brights?,/.test(text) || /\brights? each\b/.test(text) || /\bsubscription rights?\b/.test(text);
}

function isBundleUnit(text: string): boolean {
  if (!/\bunits?\b/.test(text)) return false;
  return / - units\b/.test(text) || /each consisting/.test(text);
}

export function parseDirectory(nasdaqText: string, otherText: string): Directory {
  const directory: Directory = { byAlias: new Map(), rejected: new Map() };
  for (const line of nasdaqText.split(/\r?\n/)) {
    const cols = line.split("|");
    if (cols.length < 8 || cols[0] === "Symbol" || cols[0].startsWith("File Creation")) continue;
    addRow(directory, {
      symbol: cols[0].trim(),
      name: cols[1].trim(),
      exchange: NASDAQ_MARKET[cols[2].trim()] ?? "Nasdaq",
      etf: cols[6].trim() === "Y",
      test: cols[3].trim() === "Y",
    });
  }
  for (const line of otherText.split(/\r?\n/)) {
    const cols = line.split("|");
    if (cols.length < 8 || cols[0] === "ACT Symbol" || cols[0].startsWith("File Creation")) continue;
    const code = cols[2].trim();
    addRow(directory, {
      symbol: cols[0].trim(),
      name: cols[1].trim(),
      exchange: OTHER_EXCHANGE[code] ?? `US listed (${code})`,
      etf: cols[4].trim() === "Y",
      test: cols[6].trim() === "Y",
    });
  }
  return directory;
}

function addRow(
  directory: Directory,
  row: { symbol: string; name: string; exchange: string; etf: boolean; test: boolean },
): void {
  if (!/^[A-Z0-9.$]+$/.test(row.symbol)) return;
  const aliases = symbolAliases(row.symbol);
  if (aliases.some((alias) => directory.byAlias.has(alias) || directory.rejected.has(alias))) return;

  if (row.test) {
    const message = `${row.symbol} is a test symbol in the exchange directory, not a listed stock or ETF.`;
    for (const alias of aliases) directory.rejected.set(alias, message);
    return;
  }

  const kind = rejectionKind(row.name, row.etf);
  if (kind) {
    const message = `${row.symbol} is ${REJECTION_LABEL[kind]}, not a US-listed stock or ETF.`;
    for (const alias of aliases) directory.rejected.set(alias, message);
    return;
  }

  const listing: Listing = {
    symbol: row.symbol,
    yahooSymbol: toYahooSymbol(row.symbol),
    name: row.name,
    exchange: row.exchange,
    kind: (row.etf ? "etf" : "stock") satisfies ListingKind,
  };
  for (const alias of aliases) directory.byAlias.set(alias, listing);
}

export function lookupSymbol(directory: Directory, raw: string): Lookup {
  const key = normalizeInput(raw);
  if (!key || !/^[A-Z0-9.^$=\-]{1,16}$/.test(key)) {
    return { ok: false, message: "Enter a ticker symbol, such as AAPL or QQQ." };
  }
  const listing = directory.byAlias.get(key);
  if (listing) return { ok: true, listing };
  const rejected = directory.rejected.get(key);
  if (rejected) return { ok: false, message: rejected };
  return { ok: false, message: notListedMessage(key) };
}

function notListedMessage(symbol: string): string {
  let why = "OTC and pink-sheet names, non-US listings, crypto, forex, futures, and indices are not supported.";
  if (symbol.startsWith("^")) why = "Indices are not supported.";
  else if (symbol.includes("=X")) why = "Forex is not supported.";
  else if (symbol.includes("=F")) why = "Futures are not supported.";
  else if (/-(USD|USDT|USDC)$/.test(symbol)) why = "Crypto is not supported.";
  return `${symbol} is not a US-listed stock or ETF. ${why}`;
}

export async function getDirectory(): Promise<Directory> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.directory;
  const headers = { "User-Agent": "Mozilla/5.0", Accept: "text/plain" };
  let nasdaq: Response;
  let other: Response;
  try {
    [nasdaq, other] = await Promise.all([
      fetch(NASDAQ_URL, { headers, cache: "no-store" }),
      fetch(OTHER_URL, { headers, cache: "no-store" }),
    ]);
  } catch {
    throw new Error("The US listing directory could not be loaded. Try again in a moment.");
  }
  if (!nasdaq.ok || !other.ok) {
    throw new Error("The US listing directory could not be loaded. Try again in a moment.");
  }
  const directory = parseDirectory(await nasdaq.text(), await other.text());
  if (directory.byAlias.size < 1000) {
    throw new Error("The US listing directory came back incomplete. Try again in a moment.");
  }
  cache = { at: Date.now(), directory };
  return directory;
}

export function clearDirectoryCache(): void {
  cache = null;
}
