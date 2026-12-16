import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Milk, Pencil } from "lucide-react";
import { toast } from "sonner";
import { api, type DailySummary } from "@/lib/api";
import { fmtLiters, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { errorMessage, useRefreshAll } from "./queries";
import { btnOutline, btnPrimary, cardCls, inputCls } from "./ui";

export function StockTracker({
  summary,
  date,
}: {
  summary: DailySummary | undefined;
  date: string;
}) {
  const refreshAll = useRefreshAll();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");

  const stock = summary?.stock_liters ?? null;
  const sold = summary?.total_liters ?? 0;
  const remaining = summary?.remaining_liters ?? null;
  const showForm = editing || (summary !== undefined && stock === null);

  const save = useMutation({
    mutationFn: (liters: number) => api.setStock(date, liters),
    onSuccess: (res) => {
      toast.success(`Stock set to ${fmtLiters(res.liters_available)} for today`);
      setEditing(false);
      setValue("");
      void refreshAll();
    },
    onError: (e) => toast.error(`Error saving stock: ${errorMessage(e)}`),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const liters = num(value);
    if (!Number.isFinite(liters) || liters < 0) {
      toast.error("Enter the liters available today");
      return;
    }
    save.mutate(liters);
  };

  const pct = stock && stock > 0 ? Math.min(100, (sold / stock) * 100) : 0;
  const oversold = remaining !== null && remaining < 0;
  const low =
    !oversold && stock !== null && stock > 0 && remaining !== null && remaining <= stock * 0.1;

  return (
    <section className={cardCls} aria-labelledby="stock-heading">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Milk className="h-5 w-5 text-primary" />
          <h2 id="stock-heading" className="font-semibold">
            Daily Milk Stock
          </h2>
        </div>
        {stock !== null && !editing && (
          <button
            type="button"
            onClick={() => {
              setValue(String(stock));
              setEditing(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-primary hover:bg-secondary"
          >
            <Pencil className="h-4 w-4" /> Edit
          </button>
        )}
      </div>

      {showForm ? (
        <form onSubmit={submit} className="space-y-2">
          <label htmlFor="stock-input" className="block text-sm text-muted-foreground">
            How many liters do you have available today?
          </label>
          <div className="flex gap-2">
            <input
              id="stock-input"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={
                summary?.suggested_stock != null
                  ? `Yesterday: ${summary.suggested_stock}`
                  : "e.g. 40"
              }
              className={inputCls}
            />
            <button type="submit" disabled={save.isPending} className={cn(btnPrimary, "shrink-0")}>
              {save.isPending ? "Saving…" : "Set"}
            </button>
          </div>
          <div className="flex gap-2">
            {summary?.suggested_stock != null && !value && (
              <button
                type="button"
                className={cn(btnOutline, "min-h-10 flex-1 text-sm")}
                onClick={() => setValue(String(summary.suggested_stock))}
              >
                Use yesterday's {fmtLiters(summary.suggested_stock)}
              </button>
            )}
            {editing && (
              <button
                type="button"
                className={cn(btnOutline, "min-h-10 flex-1 text-sm")}
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : stock !== null ? (
        <div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p
                className={cn(
                  "text-3xl font-bold tracking-tight",
                  oversold || low ? "text-warning-foreground" : "text-primary",
                )}
              >
                {fmtLiters(Math.max(remaining ?? 0, 0))}
              </p>
              <p className="text-sm text-muted-foreground">left to sell</p>
            </div>
            <p className="text-right text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{fmtLiters(sold)}</span> sold
              <br />
              of {fmtLiters(stock)}
            </p>
          </div>
          <div
            className="mt-3 h-3 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Share of today's stock sold"
          >
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                oversold || low ? "bg-warning" : "bg-leaf",
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
          {(oversold || low) && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-warning-foreground">
              <AlertTriangle className="h-4 w-4" />
              {oversold
                ? `Sold ${fmtLiters(Math.abs(remaining ?? 0))} more than today's stock`
                : "Running low on milk"}
            </p>
          )}
        </div>
      ) : (
        <div className="h-20 animate-pulse rounded-xl bg-muted" />
      )}
    </section>
  );
}
