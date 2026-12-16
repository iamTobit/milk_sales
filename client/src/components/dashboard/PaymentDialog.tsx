import { useEffect, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { HandCoins } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, type Customer } from "@/lib/api";
import { fmtKES, num, round2 } from "@/lib/format";
import { cn } from "@/lib/utils";
import { errorMessage, useRefreshAll } from "./queries";
import { btnOutline, btnPrimary, inputCls, labelCls } from "./ui";

export function PaymentDialog({
  customer,
  onClose,
}: {
  customer: Customer | null;
  onClose: () => void;
}) {
  const refreshAll = useRefreshAll();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (customer) {
      setAmount(String(customer.balance));
      setNote("");
    }
  }, [customer]);

  const recordPayment = useMutation({
    mutationFn: (payload: { customerId: number; amount: number; note?: string }) =>
      api.recordPayment(payload.customerId, {
        amount: payload.amount,
        ...(payload.note ? { note: payload.note } : {}),
      }),
    onSuccess: (res) => {
      const remaining = res.remaining_balance;
      toast.success(`Payment of ${fmtKES(res.amount)} recorded`, {
        description:
          remaining <= 0
            ? `${customer?.name}'s balance is now settled`
            : `Remaining balance: ${fmtKES(remaining)}`,
      });
      onClose();
      void refreshAll();
    },
    onError: (e) => toast.error(`Error recording payment: ${errorMessage(e)}`),
  });

  if (!customer) return null;

  const parsed = num(amount);
  const over = Number.isFinite(parsed) && parsed > customer.balance + 0.001;
  const valid = Number.isFinite(parsed) && parsed > 0 && !over;
  const remaining = valid ? round2(Math.max(0, customer.balance - parsed)) : customer.balance;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) {
      toast.error(over ? "Payment exceeds unpaid balance" : "Enter a valid amount");
      return;
    }
    const trimmed = note.trim();
    recordPayment.mutate({
      customerId: customer.id,
      amount: round2(parsed),
      ...(trimmed ? { note: trimmed } : {}),
    });
  };

  return (
    <Dialog open={!!customer} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HandCoins className="h-5 w-5 text-primary" />
            Settle Debt · {customer.name}
          </DialogTitle>
          <DialogDescription>
            Current unpaid balance:{" "}
            <span className="font-semibold text-warning-foreground">
              {fmtKES(customer.balance)}
            </span>
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="payment-amount" className="text-sm font-medium">
                Amount received (KES)
              </label>
              <button
                type="button"
                onClick={() => setAmount(String(customer.balance))}
                className="min-h-9 rounded-lg px-2 text-sm font-medium text-primary hover:bg-secondary"
              >
                Full balance ({fmtKES(customer.balance)})
              </button>
            </div>
            <input
              id="payment-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max={customer.balance}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className={cn(inputCls, over && "border-destructive")}
            />
            {over ? (
              <p className="mt-1.5 text-sm text-destructive">
                Amount cannot exceed {fmtKES(customer.balance)}.
              </p>
            ) : (
              <p className="mt-1.5 text-sm text-muted-foreground">
                Balance after payment:{" "}
                <span className="font-semibold text-foreground">{fmtKES(remaining)}</span>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="payment-note" className={labelCls}>
              Note{" "}
              <span className="font-normal text-muted-foreground">(optional, e.g. M-Pesa)</span>
            </label>
            <input
              id="payment-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. M-Pesa or Cash"
              className={inputCls}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <button type="button" onClick={onClose} className={btnOutline}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={recordPayment.isPending || !valid}
              className={btnPrimary}
            >
              {recordPayment.isPending
                ? "Recording…"
                : remaining <= 0
                  ? `Settle ${fmtKES(customer.balance)}`
                  : `Record ${fmtKES(parsed)}`}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
