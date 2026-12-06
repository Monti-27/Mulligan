import type { Metadata } from "next";
import { PoolScreen } from "@/features/pool/components/pool-screen";

export const metadata: Metadata = { title: "Pool" };

export default function PoolPage() {
  return <PoolScreen />;
}
