import { cn } from "@/lib/utils";

type Variant = "primary" | "ghost" | "outline" | "danger" | "sea";
type Size = "sm" | "md" | "lg";

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  const variants: Record<Variant, string> = {
    primary: "bg-[var(--pomegranate)] text-white hover:bg-[var(--pomegranate-2)] shadow-[0_1px_0_rgba(0,0,0,0.08)]",
    ghost: "bg-[var(--paper-3)] text-[var(--ink)] hover:bg-[var(--line)] border border-[var(--line-2)]",
    outline: "bg-[var(--steel-soft)] border border-[var(--steel-line)] text-[var(--steel)] font-semibold hover:bg-[var(--steel-line)]",
    danger: "bg-[#C0392B] text-white hover:bg-[#A93226]",
    sea: "bg-[var(--sea)] text-white hover:bg-[#0F4A4A]",
  };
  const sizes: Record<Size, string> = {
    sm: "min-h-9 px-3 py-1.5 text-[13px] rounded-[10px]",
    md: "min-h-10 px-4 py-2 text-[13.5px] rounded-[12px]",
    lg: "min-h-11 px-6 py-3 text-[15px] rounded-[14px]",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 font-medium disabled:opacity-50 disabled:pointer-events-none",
        variant === "primary" || variant === "sea" ? "spring-press" : "pressable morph-state",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}
