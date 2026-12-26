import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../app/api/candles/route";
import { getDirectory } from "./directory";

vi.mock("./directory", () => ({ getDirectory: vi.fn() }));

afterEach(() => {
  vi.mocked(getDirectory).mockReset();
  vi.restoreAllMocks();
});

it.each(["-1", "0", "12.5", "1e20", "1700000000000"])("rejects invalid history cursor %s before lookup", async (cursor) => {
  vi.mocked(getDirectory).mockResolvedValue({ byAlias: new Map(), rejected: new Map() });
  const response = await GET(new Request(`http://localhost/api/candles?symbol=SPY&before=${cursor}`));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "That history cursor is not valid." });
  expect(getDirectory).not.toHaveBeenCalled();
});

it("keeps unexpected error details in the server log", async () => {
  const error = new Error("internal upstream details");
  vi.mocked(getDirectory).mockRejectedValueOnce(error);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await GET(new Request("http://localhost/api/candles?symbol=SPY"));
  expect(log).toHaveBeenCalledWith(error);
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "Price data is unavailable right now." });
});
