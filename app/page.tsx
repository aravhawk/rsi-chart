import { Suspense } from "react";
import { ChartLoader } from "@/components/ChartLoader";
import { isInterval } from "@/lib/intervals";
import { normalizeInput } from "@/lib/listings";
import type { IntervalId } from "@/lib/types";

export default function Home(props: PageProps<"/">) {
  return (
    <Suspense fallback={<div className="boot">Loading…</div>}>
      <ChartRoute searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ChartRoute({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const params = await searchParams;
  const requested = normalizeInput(first(params.symbol) || "AAPL");
  const intervalRaw = first(params.interval);
  const interval: IntervalId = intervalRaw && isInterval(intervalRaw) ? intervalRaw : "1D";
  const extendedRaw = first(params.extended);
  const extended =
    extendedRaw == null || extendedRaw === "" ? null : extendedRaw !== "0" && extendedRaw !== "false";

  return (
    <ChartLoader
      initialSymbol={requested || "AAPL"}
      initialInterval={interval}
      initialExtended={extended}
    />
  );
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
