import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export const buttonVariants = cva(
  "relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-medium select-none transition-[background-color,color,border-color,box-shadow,filter,transform] duration-150 ease-out disabled:pointer-events-none disabled:opacity-40 active:scale-[0.985] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /** Main action: the accent fill (white in the app, mint on the landing). */
        primary: "bg-accent text-on-accent hover:brightness-[1.07]",
        /** High-contrast neutral (white). */
        contrast: "bg-text text-bg hover:bg-white",
        secondary:
          "bg-surface-2 text-text hairline shadow-[inset_0_1px_0_rgb(255_255_255/0.04)] hover:bg-surface-3 hover:border-border-strong",
        ghost: "text-muted hover:text-text hover:bg-white/[0.04]",
        outline: "hairline text-text hover:bg-white/[0.04] hover:border-border-strong",
        long: "bg-up text-on-accent hover:brightness-[1.07]",
        short: "bg-down text-white hover:brightness-[1.07]",
        mulligan: "bg-accent text-on-accent hover:brightness-[1.07]",
      },
      size: {
        xs: "h-7 px-2.5 text-[12px] rounded-chip",
        sm: "h-8 px-3 text-[12.5px] rounded-chip",
        md: "h-10 px-4 text-[13.5px] rounded-control",
        lg: "h-11 px-5 text-[14.5px] rounded-control",
        pill: "h-10 px-4 text-[13.5px] rounded-control",
        icon: "size-9 rounded-control",
        "icon-sm": "size-8 rounded-chip",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export interface ButtonProps extends ComponentProps<"button">, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild, type, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp type={asChild ? undefined : (type ?? "button")} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
