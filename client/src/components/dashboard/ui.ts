// Shared class names so every form control is large and thumb-friendly (>= 48px).

export const inputCls =
  "h-12 w-full rounded-xl border border-input bg-background px-4 text-base outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60";

export const btnPrimary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-base font-semibold text-primary-foreground transition hover:opacity-90 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";

export const btnOutline =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 text-base font-medium text-foreground transition hover:bg-secondary active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";

export const iconBtn =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive active:scale-95 disabled:opacity-40";

export const cardCls = "rounded-2xl border border-border bg-card p-4 card-shadow sm:p-5";

export const labelCls = "mb-1.5 block text-sm font-medium";
