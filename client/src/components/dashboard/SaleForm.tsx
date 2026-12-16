import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Plus, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { api, type Customer } from "@/lib/api";
import { fmtKES, fmtLiters, num, round2 } from "@/lib/format";
import { cn } from "@/lib/utils";
import { errorMessage, useRefreshAll } from "./queries";
import { btnPrimary, cardCls, inputCls, labelCls } from "./ui";

const QUICK_LITERS = [0.5, 1, 2, 5];
const PRICE_KEY = "milk-tracker:price-per-liter";

export function SaleForm({ customers }: { customers: Customer[] }) {
  const refreshAll = useRefreshAll();

  const walkIn = customers.find((c) => c.is_walk_in);
  const registered = useMemo(
    () => customers.filter((c) => !c.is_walk_in).sort((a, b) => a.name.localeCompare(b.name)),
    [customers],
  );

  const [customerId, setCustomerId] = useState("");
  const [liters, setLiters] = useState("");
  const [price, setPrice] = useState("60");
  const [paid, setPaid] = useState("");

  // Default to the walk-in customer once customers load.
  useEffect(() => {
    if (!customerId && walkIn) setCustomerId(String(walkIn.id));
  }, [customerId, walkIn]);

  // Remember the last price used on this device.
  useEffect(() => {
    const saved = window.localStorage.getItem(PRICE_KEY);
    if (saved) setPrice(saved);
  }, []);

  const selected = customers.find((c) => String(c.id) === customerId);
  const isWalkIn = selected?.is_walk_in ?? true;

  const l = num(liters);
  const p = num(price);
  const total = Number.isFinite(l) && Number.isFinite(p) ? round2(l * p) : 0;
  const paidValue = isWalkIn || paid.trim() === "" ? total : num(paid);
  const balance = round2(total - (Number.isFinite(paidValue) ? paidValue : 0));
  const overpaid = Number.isFinite(paidValue) && paidValue > total + 0.001;
  const valid =
    Number.isFinite(l) &&
    l > 0 &&
    Number.isFinite(p) &&
    p >= 0 &&
    !!selected &&
    Number.isFinite(paidValue) &&
    paidValue >= 0 &&
    !overpaid;

  const addSale = useMutation({
    mutationFn: api.addSale,
    onSuccess: (sale) => {
      const who = sale.is_walk_in ? "Walk-in" : sale.customer_name;
      toast.success(`Sale recorded · ${fmtLiters(sale.liters)} · ${fmtKES(sale.total_amount)}`, {
        description:
          sale.balance > 0
            ? `${fmtKES(sale.balance)} added to ${who}'s credit`
            : `${who} · paid in full`,
      });
      window.localStorage.setItem(PRICE_KEY, String(sale.price_per_liter));
      setLiters("");
      setPaid("");
      if (walkIn) setCustomerId(String(walkIn.id));
      void refreshAll();
    },
    onError: (e) => toast.error(`Error saving sale: ${errorMessage(e)}`),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid || !selected) {
      toast.error(overpaid ? "Amount paid can't be more than the total" : "Enter liters and price");
      return;
    }
    addSale.mutate({
      customer_id: selected.id,
      liters: l,
      price_per_liter: p,
      amount_paid: round2(paidValue),
    });
  };

  return (
    <section className={cardCls} aria-labelledby="sale-heading">
      <div className="mb-4 flex items-center gap-2">
        <ShoppingCart className="h-5 w-5 text-primary" />
        <h2 id="sale-heading" className="font-semibold">
          Record a Sale
        </h2>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="sale-customer" className={labelCls}>
            Customer
          </label>
          <select
            id="sale-customer"
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setPaid("");
            }}
            className={cn(
              inputCls,
              "appearance-none bg-[length:1.25rem] bg-[right_0.75rem_center] bg-no-repeat pr-10",
            )}
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b7a6b' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
            }}
          >
            {!walkIn && <option value="">Loading customers…</option>}
            {walkIn && <option value={walkIn.id}>🛒 Walk-in Customer (Cash)</option>}
            {registered.length > 0 && (
              <optgroup label="Registered customers">
                {registered.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.balance > 0 ? ` — owes ${fmtKES(c.balance)}` : ""}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        <div>
          <span className={labelCls} id="liters-label">
            Liters
          </span>
          <div className="mb-2 grid grid-cols-4 gap-2" role="group" aria-labelledby="liters-label">
            {QUICK_LITERS.map((q) => {
              const active = l === q;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => setLiters(String(q))}
                  aria-pressed={active}
                  className={cn(
                    "min-h-12 rounded-xl border text-base font-semibold transition active:scale-95",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-secondary/60 text-secondary-foreground hover:bg-secondary",
                  )}
                >
                  {q} L
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              id="sale-liters"
              aria-labelledby="liters-label"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={liters}
              onChange={(e) => setLiters(e.target.value)}
              placeholder="Other amount"
              className={inputCls}
            />
            <div className="relative">
              <label htmlFor="sale-price" className="sr-only">
                Price per liter
              </label>
              <input
                id="sale-price"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className={cn(inputCls, "pr-16")}
              />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                KES/L
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-secondary/70 px-4 py-3">
          <span className="text-sm font-medium text-secondary-foreground">Total cost</span>
          <span className="text-xl font-bold tracking-tight text-primary" aria-live="polite">
            {fmtKES(total)}
          </span>
        </div>

        {isWalkIn ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
            Walk-in sales are paid in full (cash). To sell on credit, pick a registered customer.
          </p>
        ) : (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="sale-paid" className="text-sm font-medium">
                Amount paid
              </label>
              <button
                type="button"
                onClick={() => setPaid(total ? String(total) : "")}
                className="min-h-9 rounded-lg px-2 text-sm font-medium text-primary hover:bg-secondary"
              >
                Paid in full
              </button>
            </div>
            <input
              id="sale-paid"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={paid}
              onChange={(e) => setPaid(e.target.value)}
              placeholder={total ? `${total} (blank = paid in full)` : "Blank = paid in full"}
              className={cn(inputCls, overpaid && "border-destructive focus:ring-destructive/30")}
              aria-invalid={overpaid}
            />
            {overpaid ? (
              <p className="mt-1.5 text-sm text-destructive">
                Can't be more than the total of {fmtKES(total)}.
              </p>
            ) : balance > 0 ? (
              <p className="mt-1.5 text-sm font-medium text-warning-foreground">
                {fmtKES(balance)} will be added to {selected?.name}'s credit
              </p>
            ) : null}
          </div>
        )}

        <button
          type="submit"
          disabled={addSale.isPending || !valid}
          className={cn(btnPrimary, "w-full")}
        >
          <Plus className="h-5 w-5" />
          {addSale.isPending ? "Saving…" : total ? `Add Sale · ${fmtKES(total)}` : "Add Sale"}
        </button>
      </form>
    </section>
  );
}
