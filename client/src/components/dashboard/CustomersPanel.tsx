import { useMemo, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, HandCoins, Phone, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { api, type Customer } from "@/lib/api";
import { fmtKES, fmtLiters } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PaymentDialog } from "./PaymentDialog";
import { errorMessage, useRefreshAll } from "./queries";
import { btnPrimary, cardCls, iconBtn, inputCls } from "./ui";

export function CustomersPanel({
  customers,
  loading,
}: {
  customers: Customer[];
  loading: boolean;
}) {
  const refreshAll = useRefreshAll();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null);

  const registered = useMemo(
    () =>
      customers
        .filter((c) => !c.is_walk_in)
        .sort((a, b) => {
          // Customers who owe money appear first, highest balance on top.
          if (b.balance !== a.balance) return b.balance - a.balance;
          return a.name.localeCompare(b.name);
        }),
    [customers],
  );

  const debtorsCount = registered.filter((c) => c.balance > 0).length;

  const addCustomer = useMutation({
    mutationFn: api.addCustomer,
    onSuccess: (created) => {
      setName("");
      setPhone("");
      toast.success(`Customer added · ${created.name}`);
      void refreshAll();
    },
    onError: (e) => toast.error(`Error adding customer: ${errorMessage(e)}`),
  });

  const deleteCustomer = useMutation({
    mutationFn: api.deleteCustomer,
    onSuccess: () => {
      toast.success("Customer deleted");
      void refreshAll();
    },
    onError: (e) => toast.error(`Error deleting customer: ${errorMessage(e)}`),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName) {
      toast.error("Customer name is required");
      return;
    }
    addCustomer.mutate({
      name: trimmedName,
      ...(trimmedPhone ? { phone: trimmedPhone } : {}),
    });
  };

  return (
    <section className={cardCls} aria-labelledby="customers-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <h2 id="customers-heading" className="font-semibold">
            Customers & Credit Balances
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span>{registered.length} registered</span>
          {debtorsCount > 0 && (
            <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-warning-foreground">
              {debtorsCount} with credit
            </span>
          )}
        </div>
      </div>

      <form onSubmit={submit} className="mb-5 flex flex-col gap-2.5 sm:flex-row">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          placeholder="Customer name"
          aria-label="Customer name"
          className={cn(inputCls, "sm:flex-1")}
        />
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          type="tel"
          placeholder="Phone (optional)"
          aria-label="Customer phone"
          className={cn(inputCls, "sm:flex-1")}
        />
        <button
          type="submit"
          disabled={addCustomer.isPending}
          className={cn(btnPrimary, "sm:shrink-0")}
        >
          <Plus className="h-5 w-5" />
          {addCustomer.isPending ? "Adding…" : "Add Customer"}
        </button>
      </form>

      {loading && registered.length === 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-muted/70" />
          ))}
        </div>
      ) : registered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-background/60 px-4 py-8 text-center">
          <p className="text-sm font-medium text-foreground">No registered customers yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Add regular buyers above to track their liters bought and credit balances. Quick cash
            sales can use Walk-in Customer.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {registered.map((c) => {
            const owes = c.balance > 0;
            return (
              <div
                key={c.id}
                className={cn(
                  "flex flex-col justify-between rounded-xl border bg-background p-4 transition-colors",
                  owes ? "border-warning/40 bg-amber-soft/20" : "border-border",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-foreground">{c.name}</p>
                    {c.phone && (
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Phone className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{c.phone}</span>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={deleteCustomer.isPending}
                    onClick={() => {
                      const warn = owes
                        ? `Delete ${c.name}? This will also delete their sales and ${fmtKES(c.balance)} unpaid balance.`
                        : `Delete ${c.name} and their sales history?`;
                      if (window.confirm(warn)) deleteCustomer.mutate(c.id);
                    }}
                    className={iconBtn}
                    aria-label={`Delete ${c.name}`}
                    title={`Delete ${c.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">Total Bought</p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground">
                      {fmtLiters(c.total_liters)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Unpaid Balance</p>
                    <p
                      className={cn(
                        "mt-0.5 text-sm font-bold",
                        owes ? "text-warning-foreground" : "text-success",
                      )}
                    >
                      {fmtKES(c.balance)}
                    </p>
                  </div>
                </div>

                {owes ? (
                  <button
                    type="button"
                    onClick={() => setPayingCustomer(c)}
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 active:scale-[0.98]"
                  >
                    <HandCoins className="h-4 w-4" />
                    Settle Debt · {fmtKES(c.balance)}
                  </button>
                ) : (
                  <div className="mt-3 flex min-h-9 items-center gap-1.5 text-xs font-medium text-success">
                    <CheckCircle2 className="h-4 w-4" />
                    No unpaid balance
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <PaymentDialog customer={payingCustomer} onClose={() => setPayingCustomer(null)} />
    </section>
  );
}
