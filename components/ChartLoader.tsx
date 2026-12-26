"use client";

import { use } from "react";
import { browser } from "react-dom";
import type { IntervalId } from "@/lib/types";
import { ChartApp } from "./ChartApp";

export function ChartLoader(props: {
  initialSymbol: string;
  initialInterval: IntervalId;
  initialExtended: boolean | null;
}) {
  use(browser());
  return <ChartApp {...props} />;
}
