import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 32,
          height: 32,
          background: "#000000",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 3,
        }}
      >
        <Bar hollow height={18} body={8} />
        <Bar hollow={false} height={15} body={7} />
      </div>
    ),
    { ...size },
  );
}

function Bar({ hollow, height, body }: { hollow: boolean; height: number; body: number }) {
  return (
    <div style={{ width: 7, height, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: 1, flex: 1, background: "#ffffff" }} />
      <div
        style={{
          width: 7,
          height: body,
          background: hollow ? "#000000" : "#ffffff",
          border: "1px solid #ffffff",
          boxSizing: "border-box",
        }}
      />
      <div style={{ width: 1, flex: 1, background: "#ffffff" }} />
    </div>
  );
}
