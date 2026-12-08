"use client";

import { useState } from "react";
import Image from "next/image";
import type { AssetMeta } from "@/lib/markets/registry";
import { cn } from "./cn";

/** Round asset logo with a hairline ring. Falls back to the ticker's first letter. */
export function TokenIcon({ asset, size = 20, className }: { asset: AssetMeta | undefined; size?: number; className?: string }) {
  const [failed, setFailed] = useState<string>();
  if (!asset?.icon || failed === asset.icon) {
    return (
      <span
        className={cn("inline-grid shrink-0 place-items-center rounded-full bg-surface-3 text-[10px] font-medium text-muted", className)}
        style={{ width: size, height: size }}
      >
        {asset?.symbol.slice(0, 1) ?? "?"}
      </span>
    );
  }
  return (
    <span
      className={cn("relative inline-block shrink-0 overflow-hidden rounded-full align-middle shadow-[0_0_0_1px_rgb(255_255_255/0.08)]", className)}
      style={{ width: size, height: size }}
    >
      <Image unoptimized={asset.icon.startsWith("https://")} onError={() => setFailed(asset.icon)} src={asset.icon} alt={asset.name} width={size} height={size} className="size-full object-cover" />
    </span>
  );
}

/** Base logo with the quote logo tucked bottom-right, for pair labels. */
export function PairIcon({ base, quote, size = 28 }: { base: AssetMeta; quote: AssetMeta; size?: number }) {
  const small = Math.round(size * 0.5);
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <TokenIcon asset={base} size={size} />
      <span className="absolute -right-1 -bottom-1 flex rounded-full bg-bg p-[2px]">
        <TokenIcon asset={quote} size={small} />
      </span>
    </span>
  );
}
