import { connection } from "next/server";
import type { DirectoryAsset, DirectoryGroup } from "@/lib/markets/directory";

type Quote = {
  id: string;
  name: string;
  symbol: string;
  image: string;
  current_price: number | null;
  total_volume: number | null;
  price_change_percentage_24h: number | null;
};

const cache = new Map<DirectoryGroup, { assets: DirectoryAsset[]; updated: number }>();
const requests = new Map<DirectoryGroup, Promise<DirectoryAsset[]>>();

async function load(group: DirectoryGroup) {
  const url = new URL("https://api.coingecko.com/api/v3/coins/markets");
  url.search = new URLSearchParams({ vs_currency: "usd", per_page: group === "crypto" ? "100" : "250", page: "1" }).toString();
  if (group === "stocks") url.searchParams.set("category", "xstocks-ecosystem");
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Directory unavailable");
  const quotes: Quote[] = await response.json();
  const assets = quotes.filter(q => q.id && q.symbol && q.name).map(q => ({
    id: q.id, symbol: q.symbol.toUpperCase(), name: q.name, icon: q.image,
    price: q.current_price, volume: q.total_volume, change: q.price_change_percentage_24h, group,
  }));
  if (!assets.length) throw new Error("Empty directory");
  cache.set(group, { assets, updated: Date.now() });
  return assets;
}

async function directory(group: DirectoryGroup) {
  const previous = cache.get(group);
  if (previous && Date.now() - previous.updated < 300_000) return previous.assets;
  let pending = requests.get(group);
  if (!pending) {
    pending = load(group).finally(() => requests.delete(group));
    requests.set(group, pending);
  }
  try {
    return await pending;
  } catch {
    if (previous && Date.now() - previous.updated < 3_600_000) return previous.assets;
    return [];
  }
}

export async function GET() {
  await connection();
  const [crypto, stocks] = await Promise.all([directory("crypto"), directory("stocks")]);
  const assets = [...new Map([...crypto, ...stocks].map(asset => [asset.id, asset])).values()];
  const missing = (["crypto", "stocks"] as const).filter(group => !assets.some(asset => asset.group === group));
  return Response.json({ assets, missing }, {
    status: assets.length ? 200 : 503,
    headers: { "Cache-Control": missing.length ? "no-store" : "public, max-age=120, s-maxage=300" },
  });
}
