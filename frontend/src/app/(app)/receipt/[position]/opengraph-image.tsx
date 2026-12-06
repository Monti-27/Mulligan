import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/**
 * Share image for a receipt. Position data lives client-side (paper mode) or behind the API,
 * so the image uses only the static design plus the route param.
 */
export const alt = "Mulligan receipt: a trade, rewound";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const FONT_DIR = join(process.cwd(), "node_modules/geist/dist/fonts");
const C = { bg: "#0A0A0B", surface: "#121214", border: "#26262B", text: "#EDEDEF", muted: "#8A8A93", mulligan: "#C6F432" };

function short(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-6)}` : address;
}

export default async function Image({ params }: { params: Promise<{ position: string }> }) {
  const { position } = await params;
  const [semibold, regular, mono] = await Promise.all([
    readFile(join(FONT_DIR, "geist-sans/Geist-SemiBold.ttf")),
    readFile(join(FONT_DIR, "geist-sans/Geist-Regular.ttf")),
    readFile(join(FONT_DIR, "geist-mono/GeistMono-Medium.ttf")),
  ]);
  const notch = (side: "left" | "right") => ({
    position: "absolute" as const,
    top: 268,
    [side]: -22,
    width: 44,
    height: 44,
    borderRadius: 44,
    background: C.bg,
  });

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: C.bg, fontFamily: "Geist" }}>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: 980, height: 470, background: C.surface, borderRadius: 32, padding: "48px 64px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ width: 52, height: 52, borderRadius: 14, background: C.mulligan, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke={C.bg} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 14 4 9l5-5" />
                  <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
                </svg>
              </div>
              <span style={{ fontSize: 40, fontWeight: 600, color: C.text, letterSpacing: -1 }}>Mulligan</span>
            </div>
            <span style={{ fontSize: 26, color: C.muted }}>Receipt</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 36 }}>
            <span style={{ fontSize: 34, color: C.mulligan }}>Mulligan taken.</span>
            <span style={{ fontSize: 76, fontWeight: 600, color: C.text, letterSpacing: -3, lineHeight: 1.05 }}>The loss came back.</span>
          </div>
          <div style={{ position: "absolute", left: 40, right: 40, top: 290, borderTop: `3px dashed ${C.border}` }} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: "auto" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 22, color: C.muted }}>Position</span>
              <span style={{ fontSize: 30, color: C.text, fontFamily: "Geist Mono" }}>{short(position)}</span>
            </div>
            <span style={{ fontSize: 26, color: C.muted }}>SOL perps with a built-in mulligan</span>
          </div>
          <div style={notch("left")} />
          <div style={notch("right")} />
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: semibold, weight: 600, style: "normal" },
        { name: "Geist Mono", data: mono, weight: 500, style: "normal" },
      ],
    },
  );
}
