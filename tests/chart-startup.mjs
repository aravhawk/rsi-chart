import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the initial page loads the candle client without waiting for hydration", () => {
  const html = readFileSync(".next/server/app/index.html", "utf8");
  const scripts = html.matchAll(/<script [^>]*src="\/_next\/(static\/[^"]+\.js)"/g);
  assert.ok(
    Array.from(scripts, ([, path]) => path).some((path) =>
      readFileSync(`.next/${path}`, "utf8").includes("/api/candles"),
    ),
    "Expected the candle client in the page's initial scripts",
  );
});
