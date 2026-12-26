#!/usr/bin/env bash
# With the app running and agent-browser installed, run bash tests/chart-layout.sh [base-url].
set -euo pipefail
export AGENT_BROWSER_SESSION="chart-layout-$$"
trap 'agent-browser close' EXIT

agent-browser open about:blank
agent-browser set viewport 568 320
agent-browser network route '**/api/candles*' --body '{
  "symbol":"AAPL","name":"Apple Inc.","exchange":"Nasdaq","kind":"stock","interval":"1D",
  "candles":[{"time":1735830000,"open":123,"high":127,"low":120,"close":125,"session":"regular"}],
  "splits":[],"hasMore":false
}'
agent-browser open "${1:-http://localhost:3000}"
agent-browser wait --text "123.00"
agent-browser wait --state attached ".chart-canvas canvas"
agent-browser eval '
  const plot = document.querySelector(".chart-canvas");
  plot.scrollIntoView({block: "end"});
  const rect = plot.getBoundingClientRect();
  if (rect.height < 100 || rect.top < 0 || rect.bottom > innerHeight + 1) {
    throw new Error(`Chart is not usable in landscape: ${rect.height}px tall at ${rect.top}–${rect.bottom}`);
  }
'
