import { describe, expect, it } from "vitest";
import { lookupSymbol, normalizeInput, parseDirectory, rejectionKind, toYahooSymbol, type Directory } from "./listings";

function messageFor(directory: Directory, symbol: string): string {
  const result = lookupSymbol(directory, symbol);
  return result.ok ? "" : result.message;
}

const NASDAQ = [
  "Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares",
  "AAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N",
  "QQQ|Invesco QQQ Trust, Series 1|G|N|N|100|Y|N",
  "AACIW|Armada Acquisition Corp. III - Warrant|G|N|N|100|N|N",
  "AACIU|Armada Acquisition Corp. III - Units|G|N|N|100|N|N",
  "GLDI|ETRACS Gold Shares Covered Call ETNs due February 2, 2033|G|N|N|100|Y|N",
  "AGZD|WisdomTree Interest Rate Hedged U.S. Aggregate Bond Fund|G|N|N|100|Y|N",
  "MTEST|Nasdaq Test Stock|Q|Y|N|100|N|N",
  "File Creation Time: 1208202614:01|||||||",
].join("\n");

const OTHER = [
  "ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol",
  "BRK.B|Berkshire Hathaway Inc. New Common Stock|N|BRK.B|N|1|N|BRK.B",
  "SPY|SPDR S&P 500 ETF Trust|P|SPY|Y|100|N|SPY",
  "ABR$D|Arbor Realty Trust 6.375% Series D Cumulative Redeemable Preferred Stock|N|ABR$D|N|100|N|ABR$D",
  "DDS|Dillard's, Inc. Common Stock|F|DDS|N|100|N|DDS",
  "JPM|JP Morgan Chase & Co. Common Stock|N|JPM|N|100|N|JPM",
  "AMX|America Movil ADS (each representing the right to receive twenty Series B Shares)|N|AMX|N|100|N|AMX",
  "AB|AllianceBernstein Holding L.P. Units|N|AB|N|100|N|AB",
  "AAC.U|Ares Acquisition Corporation III Units, each consisting of one Class A ordinary share and one-tenth of one warrant|N|AAC.U|N|100|N|AAC.U",
  "BOND|Some Straight Bond due 2031|N|BOND|N|100|N|BOND",
  "BFUND|Example Municipal Bond Fund|N|BFUND|N|100|N|BFUND",
  "ZZZTE|TXSE Test Stk 2 ETF|F|ZZZTE|Y|100|Y|ZZZTE",
  "File Creation Time: 1208202614:01||||||",
].join("\n");

describe("listing directory", () => {
  const directory = parseDirectory(NASDAQ, OTHER);

  it("accepts Nasdaq and other US-listed stocks and ETFs", () => {
    expect(lookupSymbol(directory, "aapl")).toMatchObject({
      ok: true,
      listing: { symbol: "AAPL", exchange: "Nasdaq Global Select", kind: "stock", yahooSymbol: "AAPL" },
    });
    expect(lookupSymbol(directory, "qqq")).toMatchObject({
      ok: true,
      listing: { symbol: "QQQ", exchange: "Nasdaq Global", kind: "etf" },
    });
    expect(lookupSymbol(directory, "spy")).toMatchObject({
      ok: true,
      listing: { exchange: "NYSE Arca", kind: "etf" },
    });
    expect(lookupSymbol(directory, "jpm")).toMatchObject({
      ok: true,
      listing: { exchange: "NYSE" },
    });
    expect(lookupSymbol(directory, "dds")).toMatchObject({
      ok: true,
      listing: { exchange: "NYSE Texas" },
    });
  });

  it("maps class shares and preferred symbols onto Yahoo's ticker form", () => {
    expect(toYahooSymbol("BRK.B")).toBe("BRK-B");
    expect(toYahooSymbol("ABR$D")).toBe("ABR-PD");
    expect(normalizeInput("brk/b")).toBe("BRK.B");
    expect(lookupSymbol(directory, "BRK.B").ok).toBe(true);
    expect(lookupSymbol(directory, "BRK-B")).toMatchObject({ ok: true, listing: { yahooSymbol: "BRK-B" } });
    expect(lookupSymbol(directory, "brk/b")).toMatchObject({ ok: true, listing: { symbol: "BRK.B" } });
    expect(lookupSymbol(directory, "ABR-PD")).toMatchObject({ ok: true, listing: { yahooSymbol: "ABR-PD" } });
  });

  it("rejects test issues, non-equity listings, and symbols that are not US-listed", () => {
    expect(lookupSymbol(directory, "MTEST")).toMatchObject({ ok: false });
    expect(lookupSymbol(directory, "ZZZTE")).toMatchObject({ ok: false });
    expect(lookupSymbol(directory, "AACIW")).toMatchObject({
      ok: false,
      message: expect.stringMatching(/warrant/i),
    });
    expect(lookupSymbol(directory, "GLDI")).toMatchObject({
      ok: false,
      message: expect.stringMatching(/exchange-traded note/i),
    });
    expect(lookupSymbol(directory, "AACIU")).toMatchObject({
      ok: false,
      message: expect.stringMatching(/unit/i),
    });
    expect(lookupSymbol(directory, "AAC.U")).toMatchObject({ ok: false });
    expect(lookupSymbol(directory, "BOND")).toMatchObject({
      ok: false,
      message: expect.stringMatching(/bond/i),
    });
    expect(messageFor(directory, "TCEHY")).toMatch(/OTC/);
    expect(messageFor(directory, "^GSPC")).toMatch(/Indices/);
    expect(messageFor(directory, "BTC-USD")).toMatch(/Crypto/);
    expect(messageFor(directory, "EURUSD=X")).toMatch(/Forex/);
    expect(messageFor(directory, "ES=F")).toMatch(/Futures/);
  });

  it("keeps bond ETFs, bond funds, preferred stock, ADRs, and partnership units", () => {
    expect(lookupSymbol(directory, "AGZD")).toMatchObject({ ok: true, listing: { kind: "etf" } });
    expect(lookupSymbol(directory, "BFUND")).toMatchObject({ ok: true });
    expect(lookupSymbol(directory, "ABR$D")).toMatchObject({ ok: true, listing: { kind: "stock" } });
    expect(lookupSymbol(directory, "AMX")).toMatchObject({ ok: true });
    expect(lookupSymbol(directory, "AB")).toMatchObject({ ok: true });
    expect(rejectionKind("AdvisorShares Dorsey Wright ADR ETF", true)).toBeNull();
  });

  it.each([true, false])("prefers official symbols over preferred-share aliases (preferred first: %s)", (first) => {
    const preferred = "ABC$D|ABC Preferred|N|ABC$D|N|100|N|ABC$D";
    const stock = "ABCD|ABCD Common Stock|N|ABCD|N|100|N|ABCD";
    const rows = first ? [preferred, stock] : [stock, preferred];
    const directory = parseDirectory("", rows.join("\n"));
    expect(lookupSymbol(directory, "ABCD")).toMatchObject({ listing: { symbol: "ABCD" } });
    expect(lookupSymbol(directory, "ABC-PD")).toMatchObject({ listing: { symbol: "ABC$D" } });
  });

  it("keeps the class share and its Yahoo spelling together", () => {
    const rows = ["ABC$D|ABC Preferred|N|ABC$D|N|100|N|ABC$D", "ABC.D|ABC Class D|N|ABC.D|N|100|N|ABC.D"];
    const directory = parseDirectory("", rows.join("\n"));
    for (const symbol of ["ABC.D", "ABC-D"]) {
      expect(lookupSymbol(directory, symbol)).toMatchObject({ listing: { symbol: "ABC.D", yahooSymbol: "ABC-D" } });
    }
  });

  it("does not let an alias bypass an official rejection", () => {
    const directory = parseDirectory("", "ABC$D|ABC Preferred|N|ABC$D|N|100|N|ABC$D\nABCD|ABCD Warrant|N|ABCD|N|100|N|ABCD");
    expect(lookupSymbol(directory, "ABCD")).toMatchObject({ ok: false, message: expect.stringMatching(/warrant/) });
  });
});
