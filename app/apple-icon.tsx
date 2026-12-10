import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 180,
          height: 180,
          background: "#000000",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
        }}
      >
        <Bar hollow height={108} body={46} width={36} />
        <Bar hollow={false} height={88} body={40} width={36} />
      </div>
    ),
    { ...size },
  );
}

function Bar({
  hollow,
  height,
  body,
  width,
}: {
  hollow: boolean;
  height: number;
  body: number;
  width: number;
}) {
  return (
    <div style={{ width, height, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: 3, flex: 1, background: "#ffffff" }} />
      <div
        style={{
          width,
          height: body,
          background: hollow ? "#000000" : "#ffffff",
          border: "3px solid #ffffff",
          boxSizing: "border-box",
        }}
      />
      <div style={{ width: 3, flex: 1, background: "#ffffff" }} />
    </div>
  );
}
