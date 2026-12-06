import { redirect } from "next/navigation";
import { DEFAULT_MARKET } from "@/lib/markets/registry";

export default function TradePage() {
  redirect(`/trade/${DEFAULT_MARKET}`);
}
