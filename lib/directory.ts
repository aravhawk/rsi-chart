import { cacheLife } from "next/cache";
import { parseDirectory, type Directory } from "./listings";

const NASDAQ_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt";
const OTHER_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt";
const TTL_MS = 12 * 60 * 60 * 1000;

let cache: { at: number; directory: Directory } | null = null;

export async function getDirectory(): Promise<Directory> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.directory;
  const files = await loadDirectoryFiles();
  const directory = parseDirectory(files.nasdaq, files.other);
  if (directory.byAlias.size < 1000) {
    throw new Error("The US listing directory came back incomplete. Try again in a moment.");
  }
  cache = { at: Date.now(), directory };
  return directory;
}

/**
 * Nasdaq symbol files change a few times a day. The cached text is shared
 * across Vercel instances so a cold start does not re-download both files.
 */
async function loadDirectoryFiles(): Promise<{ nasdaq: string; other: string }> {
  "use cache";
  cacheLife("hours");
  const headers = { "User-Agent": "Mozilla/5.0", Accept: "text/plain" };
  let nasdaq: Response;
  let other: Response;
  try {
    [nasdaq, other] = await Promise.all([fetch(NASDAQ_URL, { headers }), fetch(OTHER_URL, { headers })]);
  } catch {
    throw new Error("The US listing directory could not be loaded. Try again in a moment.");
  }
  if (!nasdaq.ok || !other.ok) {
    throw new Error("The US listing directory could not be loaded. Try again in a moment.");
  }
  const nasdaqText = await nasdaq.text();
  const otherText = await other.text();
  if (parseDirectory(nasdaqText, otherText).byAlias.size < 1000) {
    throw new Error("The US listing directory came back incomplete. Try again in a moment.");
  }
  return { nasdaq: nasdaqText, other: otherText };
}
