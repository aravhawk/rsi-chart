import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));

const nasdaq = [
  "Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares",
  ...Array.from({ length: 1100 }, (_, i) => `Q${i}|Example|Q|N|N|100|N|N`),
  "File Creation Time: 1224202618:01|||||||",
].join("\r\n");
const other = [
  "ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol",
  ...Array.from({ length: 1100 }, (_, i) => `N${i}|Example|N|N${i}|N|100|N|N${i}`),
  "File Creation Time: 1224202618:01||||||",
].join("\n");

function serve(first: string, second: string) {
  const fetch = vi.fn(async (url: string) => new Response(url.endsWith("nasdaqlisted.txt") ? first : second));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

it.each([
  ["HTML in place of Nasdaq", "<html>Unavailable</html>", other],
  ["truncated other exchanges", nasdaq, other.slice(0, other.lastIndexOf("\n"))],
  ["missing Nasdaq rows", nasdaq.replace(/^Q.*$/gm, ""), other],
  ["swapped files", other, nasdaq],
])("rejects %s without caching a partial directory", async (_, first, second) => {
  const { getDirectory } = await import("./directory");
  serve(first, second);
  await expect(getDirectory()).rejects.toThrow(/listing directory came back incomplete/);

  serve(nasdaq, other);
  const directory = await getDirectory();
  expect(directory.byAlias.has("Q0")).toBe(true);
  expect(directory.byAlias.has("N0")).toBe(true);
});

it("shares one cold load and parsed directory across concurrent requests", async () => {
  const { getDirectory } = await import("./directory");
  const fetch = serve(nasdaq, other);
  const results = await Promise.all(Array.from({ length: 4 }, () => getDirectory()));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(new Set(results).size).toBe(1);
  expect(await getDirectory()).toBe(results[0]);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("reports a failed body read as a directory outage and permits retry", async () => {
  const { getDirectory } = await import("./directory");
  serve(nasdaq, other).mockResolvedValueOnce(new Response(new ReadableStream({
    start(controller) { controller.error(new Error("upstream socket details")); },
  })));
  await expect(getDirectory()).rejects.toThrow("The US listing directory could not be loaded. Try again in a moment.");
  expect((await getDirectory()).byAlias.size).toBe(2200);
});

it("bounds a stalled response body before the route needs its two Yahoo attempts", async () => {
  const { getDirectory } = await import("./directory");
  vi.useFakeTimers();
  try {
    vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => new Response(new ReadableStream({
      start(controller) {
        options.signal?.addEventListener("abort", () => controller.error(options.signal?.reason));
      },
    })));
    const onFailure = vi.fn();
    const request = getDirectory().catch(onFailure);
    await vi.advanceTimersByTimeAsync(5000);
    expect(onFailure).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining("listing directory") }));
    await request;
  } finally {
    vi.useRealTimers();
  }
});
