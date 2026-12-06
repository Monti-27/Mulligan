"use client";

import { Share2 } from "@/components/ui/icons";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";

/** Shares the receipt link (native share sheet when available, else copies it). */
export function ShareButton({ address, text, label = "Share", ...props }: { address: string; text: string; label?: string } & Omit<ButtonProps, "onClick">) {
  const onClick = async () => {
    const url = `${window.location.origin}/receipt/${address}`;
    if (typeof navigator.share === "function") {
      const shared = await navigator.share({ title: "Mulligan receipt", text, url }).then(
        () => true,
        (e: unknown) => e instanceof DOMException && e.name === "AbortError",
      );
      if (shared) return;
    }
    await navigator.clipboard.writeText(url);
    toast.success("Receipt link copied");
  };
  return (
    <Button onClick={() => void onClick()} {...props}>
      <Share2 aria-hidden className="size-3.5" />
      {label}
    </Button>
  );
}
