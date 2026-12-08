"use client";

import dynamic from "next/dynamic";

const ChartApp = dynamic(() => import("@/components/ChartApp").then((mod) => mod.ChartApp), {
  ssr: false,
  loading: () => <div className="boot">Loading…</div>,
});

export default function Home() {
  return <ChartApp />;
}
