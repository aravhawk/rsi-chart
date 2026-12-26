import { NextResponse } from "next/server";
import { isInterval } from "@/lib/intervals";
import { getDirectory } from "@/lib/directory";
import { lookupSymbol } from "@/lib/listings";
import { PriceError, loadCandles } from "@/lib/yahoo";

export const maxDuration = 30;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const symbol = params.get("symbol") ?? "";
  const intervalParam = params.get("interval") ?? "1D";
  const beforeParam = params.get("before");

  if (!isInterval(intervalParam)) {
    return NextResponse.json({ error: "That interval is not available." }, { status: 400 });
  }

  let before: number | null = null;
  if (beforeParam != null && beforeParam !== "") {
    before = Number(beforeParam);
    if (!Number.isSafeInteger(before) || before <= 0 || before > Date.now() / 1000) {
      return NextResponse.json({ error: "That history cursor is not valid." }, { status: 400 });
    }
  }

  try {
    const directory = await getDirectory();
    const found = lookupSymbol(directory, symbol);
    if (!found.ok) {
      return NextResponse.json({ error: found.message }, { status: 400 });
    }
    const page = await loadCandles(found.listing, intervalParam, before, before == null && params.has("recent"));
    return NextResponse.json(
      {
        symbol: found.listing.symbol,
        name: page.longName || found.listing.name,
        exchange: found.listing.exchange,
        kind: found.listing.kind,
        interval: intervalParam,
        hasMore: page.hasMore,
        marketTime: page.marketTime,
        candles: page.candles,
      },
      {
        headers: {
          "Cache-Control": before == null ? "no-store" : "public, s-maxage=20, stale-while-revalidate=40",
        },
      },
    );
  } catch (error) {
    if (error instanceof PriceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    if (error instanceof Error && /listing directory/i.test(error.message)) {
      return NextResponse.json({ error: "The US listing directory is unavailable right now." }, { status: 503 });
    }
    return NextResponse.json({ error: "Price data is unavailable right now." }, { status: 502 });
  }
}
