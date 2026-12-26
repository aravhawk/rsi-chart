#!/usr/bin/env bash
# Run against the local app with bash tests/interval-visibility.sh [base-url].
set -euo pipefail
export AGENT_BROWSER_SESSION="interval-visibility-$$"
trap 'agent-browser close' EXIT

agent-browser open about:blank
agent-browser network route '**/api/candles*' --body '{"candles":[],"hasMore":false}'
agent-browser set viewport 320 800
agent-browser open "${1:-http://localhost:3000}/?interval=1M"
agent-browser wait '.interval-control [aria-pressed="true"]'
agent-browser eval --stdin <<'JS'
const selected = document.querySelector('.interval-control [aria-pressed="true"]');
const button = selected.getBoundingClientRect();
const clip = document.querySelector('.interval-scroll').getBoundingClientRect();
if (selected.textContent !== "1M" || button.left < clip.left || button.right > clip.right) {
  throw new Error(`Expected 1M inside ${clip.left}–${clip.right}, got ${selected.textContent} at ${button.left}–${button.right}`);
}
JS
