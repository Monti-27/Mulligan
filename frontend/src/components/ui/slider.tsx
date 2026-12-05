"use client";

import { Slider as RadixSlider } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export function Slider({ className, thumbLabel, ...props }: ComponentProps<typeof RadixSlider.Root> & { thumbLabel: string }) {
  return (
    <RadixSlider.Root className={cn("relative flex h-5 w-full touch-none items-center select-none", className)} {...props}>
      <RadixSlider.Track className="slider-track relative h-2 grow overflow-hidden rounded-full bg-white/[0.07]">
        <RadixSlider.Range className="slider-range absolute h-full rounded-full bg-gradient-to-r from-accent/40 to-accent" />
      </RadixSlider.Track>
      <RadixSlider.Thumb
        aria-label={thumbLabel}
        className="slider-thumb block size-5 rounded-full bg-white shadow-[0_2px_10px_rgb(0_0_0/0.5)] transition-transform duration-150 hover:scale-110 focus-visible:scale-110"
      />
    </RadixSlider.Root>
  );
}
