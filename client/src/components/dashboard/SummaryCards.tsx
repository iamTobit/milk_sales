import type { ReactNode } from "react";
import { Banknote, Droplets, HandCoins, Receipt } from "lucide-react";
import type { DailySummary } from "@/lib/api";
import { fmtKES, fmtLiters } from "@/lib/format";
import { cn } from "@/lib/utils";

export function SummaryCards({
  summary,
  loading,
}: {
  summary: DailySummary | undefined;
  loading: boolean;
}) {
  const s = summary;
  return (
    <div
      className={cn("grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4", loading && "animate-pulse")}
    >
      <SummaryCard
        icon={<Droplets className="h-5 w-5" />}
        label="Liters sold"
        value={fmtLiters(s?.total_liters ?? 0)}
      />
      <SummaryCard
        icon={<Banknote className="h-5 w-5" />}
        label="Revenue (cash in)"
        value={fmtKES(s?.cash_collected ?? 0)}
        hint={
          s && s.debt_payments > 0
            ? `incl. ${fmtKES(s.debt_payments)} debt paid`
            : `${fmtKES(s?.sales_value ?? 0)} sold`
        }
      />
      <SummaryCard
        icon={<Receipt className="h-5 w-5" />}
        label="Number of sales"
        value={String(s?.number_of_sales ?? 0)}
      />
      <SummaryCard
        icon={<HandCoins className="h-5 w-5" />}
        label="Unpaid balances (credit)"
        value={fmtKES(s?.outstanding_balance ?? 0)}
        hint="all customers"
        tone={(s?.outstanding_balance ?? 0) > 0 ? "warning" : "default"}
      />
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  hint,
  tone = "default",
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "warning";
}) {
  const warn = tone === "warning";
  return (
    <div
      className={cn(
        "min-w-0 rounded-2xl border bg-card p-4 card-shadow sm:p-5",
        warn ? "border-warning/40 bg-amber-soft/40" : "border-border",
      )}
    >
      <div
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-lg",
          warn ? "bg-amber-soft text-warning-foreground" : "bg-secondary text-primary",
        )}
      >
        {icon}
      </div>
      <p
        className={cn(
          "mt-3 truncate text-xl font-bold tracking-tight sm:text-2xl",
          warn && "text-warning-foreground",
        )}
        title={value}
      >
        {value}
      </p>
      <p className="text-sm leading-tight text-muted-foreground">{label}</p>
      {hint && <p className="mt-1 truncate text-xs text-muted-foreground/80">{hint}</p>}
    </div>
  );
}
