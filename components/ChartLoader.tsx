"use client";

import dynamic from "next/dynamic";
import type { IntervalId } from "@/lib/types";

const ChartApp = dynamic(() => import("./ChartApp").then((mod) => mod.ChartApp), {
  ssr: false,
  loading: () => <div className="boot">Loading…</div>,
});

export function ChartLoader(props: {
  initialSymbol: string;
  initialInterval: IntervalId;
  initialExtended: boolean | null;
}) {
  return <ChartApp {...props} />;
}
