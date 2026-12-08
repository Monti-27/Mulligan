import { connection } from "next/server";
import { CoinbaseFeed } from "@/lib/market-data/coinbase";

const feed = new CoinbaseFeed("SOL-USD");
const interval = 300;
const day = 288;

export async function GET() {
  await connection();
  try {
    const rows = await feed.candles(interval, day + 2, AbortSignal.timeout(6000));
    const now = Math.floor(Date.now() / 1000);
    const candles = rows.filter((row) => row.time + interval <= now).slice(-day);
    const latest = candles.at(-1);
    if (candles.length !== day || !latest || now - latest.time > interval * 3 ||
        candles.some((row, i) => i > 0 && row.time !== candles[i - 1]!.time + interval)) {
      throw new Error("Incomplete SOL price history");
    }
    return Response.json(candles, {
      headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=120" },
    });
  } catch {
    return Response.json({ error: "SOL price history is unavailable" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}
