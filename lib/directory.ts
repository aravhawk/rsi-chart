import { cacheLife } from "next/cache";
import { parseDirectory, type Directory } from "./listings";

const NASDAQ_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt";
const OTHER_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt";
const TTL_MS = 12 * 60 * 60 * 1000;

let cache: { at: number; directory: Directory } | null = null;
let pending: Promise<Directory> | null = null;

export async function getDirectory(): Promise<Directory> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.directory;
  pending ??= refreshDirectory().finally(() => { pending = null; });
  return pending;
}

async function refreshDirectory(): Promise<Directory> {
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
  const controller = new AbortController();
  // Leave room in the 30s route budget for two 12s Yahoo attempts.
  const timer = setTimeout(() => controller.abort(), 5000);
  const read = async (url: string) => {
    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok) throw new Error(`Directory HTTP ${response.status}`);
    return response.text();
  };
  let nasdaq: string;
  let other: string;
  try {
    [nasdaq, other] = await Promise.all([read(NASDAQ_URL), read(OTHER_URL)]);
  } catch {
    controller.abort();
    throw new Error("The US listing directory could not be loaded. Try again in a moment.");
  } finally {
    clearTimeout(timer);
  }
  // Either feed alone can clear the combined size check. Validate both before caching.
  const footer = /\nFile Creation Time:[^\r\n]+$/;
  if (!nasdaq.startsWith("Symbol|") || !other.startsWith("ACT Symbol|") ||
      !footer.test(nasdaq.trimEnd()) || !footer.test(other.trimEnd()) ||
      parseDirectory(nasdaq, "").byAlias.size < 1000 || parseDirectory("", other).byAlias.size < 1000) {
    throw new Error("The US listing directory came back incomplete. Try again in a moment.");
  }
  return { nasdaq, other };
}
