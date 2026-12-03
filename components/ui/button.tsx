import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "filled" | "tonal" | "outlined" | "text" | "destructive";
export type ButtonSize = "sm" | "md";

export function buttonClasses(
  variant: ButtonVariant = "filled",
  size: ButtonSize = "md",
  className?: string,
): string {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium transition-colors duration-150 select-none",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-surface",
    "disabled:pointer-events-none disabled:opacity-40",
    size === "sm" ? "h-8 px-3.5 text-[13px]" : "h-10 px-5 text-sm",
    variant === "filled" && "bg-primary text-on-primary hover:bg-primary/85",
    variant === "tonal" && "bg-surface-2 text-on-surface hover:bg-surface-3",
    variant === "outlined" &&
      "border border-outline-variant bg-background text-on-surface hover:bg-surface-2",
    variant === "text" && "px-2 text-on-surface hover:bg-surface-2",
    variant === "destructive" && "bg-error text-white hover:bg-error/90 dark:text-[#2a1412]",
    className,
  );
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({ variant = "filled", size = "md", className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function ButtonLink({ variant = "filled", size = "md", className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />;
}
