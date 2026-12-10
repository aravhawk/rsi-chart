import { ImageResponse } from "next/og";

export const alt = "Field. Candlestick charts with Wilder RSI for US-listed stocks and ETFs.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(<Card />, { ...size });
}

const marks = [
  { hollow: true, body: 58, upper: 16, lower: 22, lift: 28 },
  { hollow: false, body: 44, upper: 20, lower: 14, lift: 46 },
  { hollow: true, body: 36, upper: 12, lower: 26, lift: 62 },
  { hollow: false, body: 72, upper: 10, lower: 12, lift: 18 },
  { hollow: true, body: 48, upper: 18, lower: 16, lift: 36 },
  { hollow: false, body: 32, upper: 14, lower: 20, lift: 54 },
  { hollow: true, body: 64, upper: 8, lower: 18, lift: 14 },
  { hollow: false, body: 40, upper: 22, lower: 12, lift: 40 },
  { hollow: true, body: 52, upper: 14, lower: 10, lift: 24 },
  { hollow: false, body: 28, upper: 16, lower: 24, lift: 58 },
  { hollow: true, body: 42, upper: 10, lower: 16, lift: 34 },
  { hollow: false, body: 56, upper: 8, lower: 14, lift: 20 },
];

const rsiPoints = [30, 24, 18, 34, 28, 14, 10, 20, 16, 26, 22, 32]
  .map((value, index) => {
    const x = 17 + index * ((1056 - 34) / 11);
    const y = 8 + value;
    return `${x},${y}`;
  })
  .join(" ");

function Card() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#000000",
        color: "#ffffff",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 72px 58px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: -1 }}>Field</div>
        <div style={{ fontSize: 22, color: "#8f8f8f" }}>US stocks and ETFs</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", height: 168 }}>
          {marks.map((mark, index) => (
            <div
              key={index}
              style={{
                width: 34,
                height: 168,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <div style={{ height: mark.lift }} />
              <div style={{ width: 2, height: mark.upper, background: "#ffffff" }} />
              <div
                style={{
                  width: 34,
                  height: mark.body,
                  background: mark.hollow ? "#000000" : "#ffffff",
                  border: "2px solid #ffffff",
                  boxSizing: "border-box",
                }}
              />
              <div style={{ width: 2, height: mark.lower, background: "#ffffff" }} />
            </div>
          ))}
        </div>
        <svg width="1056" height="56" viewBox="0 0 1056 56">
          <polyline fill="none" stroke="#8f8f8f" strokeWidth="2" points={rsiPoints} />
        </svg>
      </div>
      <div style={{ display: "flex", fontSize: 56, fontWeight: 500, letterSpacing: -1.8, lineHeight: 1 }}>
        Candles and RSI.
      </div>
    </div>
  );
}
