import { useMutation } from "@tanstack/react-query";
import { Milk, Receipt, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, type PaymentStatus, type Sale } from "@/lib/api";
import { fmtKES, fmtLiters, fmtTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { errorMessage, useRefreshAll } from "./queries";
import { cardCls, iconBtn } from "./ui";

const STATUS_BADGE: Record<PaymentStatus, { label: string; className: string }> = {
  paid: {
    label: "Paid",
    className: "bg-success-soft text-success border-success/25",
  },
  partial: {
    label: "Partial",
    className: "bg-amber-soft text-warning-foreground border-warning/30",
  },
  unpaid: {
    label: "Unpaid",
    className: "bg-amber-soft text-warning-foreground border-warning/30",
  },
};

export function RecentSales({ sales, loading }: { sales: Sale[]; loading: boolean }) {
  const refreshAll = useRefreshAll();

  const restoreSale = useMutation({
    mutationFn: api.addSale,
    onSuccess: () => {
      toast.success("Sale restored");
      void refreshAll();
    },
    onError: (e) => toast.error(`Could not undo: ${errorMessage(e)}`),
  });

  const deleteSale = useMutation({
    mutationFn: api.deleteSale,
    onSuccess: (deleted) => {
      void refreshAll();
      toast.success("Sale deleted", {
        description: `${deleted.customer_name ?? "Walk-in"} · ${fmtLiters(deleted.liters)}`,
        action: {
          label: "Undo",
          onClick: () =>
            restoreSale.mutate({
              customer_id: deleted.customer_id,
              liters: deleted.liters,
              price_per_liter: deleted.price_per_liter,
              amount_paid: deleted.amount_paid,
              sold_at: deleted.sold_at,
            }),
        },
      });
    },
    onError: (e) => toast.error(`Error deleting sale: ${errorMessage(e)}`),
  });

  return (
    <section className={cn(cardCls, "flex flex-col")} aria-labelledby="recent-sales-heading">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Receipt className="h-5 w-5 text-primary" />
          <h2 id="recent-sales-heading" className="font-semibold">
            Recent Sales
          </h2>
        </div>
        <span className="text-xs font-medium text-muted-foreground">
          {sales.length} {sales.length === 1 ? "entry" : "entries"}
        </span>
      </div>

      {loading && sales.length === 0 ? (
        <div className="space-y-2.5" aria-label="Loading recent sales">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-18 animate-pulse rounded-xl bg-muted/70" />
          ))}
        </div>
      ) : sales.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background/60 px-4 py-12 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
            <Milk className="h-6 w-6" />
          </div>
          <p className="text-base font-semibold text-foreground">No sales recorded yet</p>
          <p className="mt-1 max-w-xs text-sm text-muted-foreground">
            Use the form to record your first cash or customer sale—entries will appear here
            immediately.
          </p>
        </div>
      ) : (
        <div className="max-h-[32rem] space-y-2.5 overflow-y-auto pr-0.5">
          {sales.map((s) => {
            const badge = STATUS_BADGE[s.status];
            const customerLabel = s.is_walk_in
              ? "Walk-in Customer (Cash)"
              : (s.customer_name ?? "Customer");
            return (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-3 sm:px-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-foreground sm:text-base">
                      {customerLabel}
                    </p>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                        badge.className,
                      )}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                    <span className="font-medium text-foreground/90">{fmtLiters(s.liters)}</span> @{" "}
                    {fmtKES(s.price_per_liter)}/L · {fmtTime(s.sold_at)}
                  </p>
                  {s.balance > 0 && (
                    <p className="mt-0.5 text-xs font-medium text-warning-foreground">
                      Paid {fmtKES(s.amount_paid)} · Balance {fmtKES(s.balance)}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  <div className="text-right">
                    <p className="text-sm font-bold text-primary sm:text-base">
                      {fmtKES(s.total_amount)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">total</p>
                  </div>
                  <button
                    type="button"
                    disabled={deleteSale.isPending}
                    onClick={() => deleteSale.mutate(s.id)}
                    className={iconBtn}
                    aria-label={`Delete sale for ${customerLabel}`}
                    title="Delete sale"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
