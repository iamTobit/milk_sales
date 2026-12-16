import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Milk, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { CustomersPanel } from "@/components/dashboard/CustomersPanel";
import { RecentSales } from "@/components/dashboard/RecentSales";
import { SaleForm } from "@/components/dashboard/SaleForm";
import { StockTracker } from "@/components/dashboard/StockTracker";
import { SummaryCards } from "@/components/dashboard/SummaryCards";
import { errorMessage, queryKeys, useRefreshAll } from "@/components/dashboard/queries";
import { api, localToday } from "@/lib/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Milk Tracker — Daily Dairy Sales Manager" },
      {
        name: "description",
        content:
          "Track daily milk sales, cash & credit balances, stock availability, and customer records.",
      },
      { property: "og:title", content: "Milk Tracker — Daily Dairy Sales Manager" },
      {
        property: "og:description",
        content:
          "Track daily milk sales, cash & credit balances, stock availability, and customer records.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const today = localToday();
  const refreshAll = useRefreshAll();

  const customers = useQuery({
    queryKey: queryKeys.customers,
    queryFn: api.listCustomers,
  });

  const sales = useQuery({
    queryKey: queryKeys.sales,
    queryFn: () => api.listSales(50),
  });

  const summary = useQuery({
    queryKey: queryKeys.summary(today),
    queryFn: () => api.dailySummary(today),
  });

  const isFetching = customers.isFetching || sales.isFetching || summary.isFetching;
  const loadError = customers.error ?? sales.error ?? summary.error;

  const handleManualRefresh = async () => {
    await refreshAll();
    toast.success("Dashboard refreshed");
  };

  return (
    <div className="min-h-screen bg-background pb-10">
      {/* Sticky mobile-friendly header */}
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Milk className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight">Milk Tracker</h1>
              <p className="truncate text-xs text-muted-foreground">
                Daily dairy sales, stock & credit records
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isFetching}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-foreground transition hover:bg-secondary active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:py-6">
        {loadError && (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Backend connection error</p>
                <p className="mt-0.5 text-destructive/90">{errorMessage(loadError)}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-destructive px-4 text-sm font-semibold text-destructive-foreground transition hover:opacity-90"
            >
              Retry
            </button>
          </div>
        )}

        {/* 1. Today's 4 Summary Cards */}
        <section className="animate-fade-up" aria-labelledby="summary-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2
              id="summary-heading"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Today's Summary · {summary.data?.date ?? today}
            </h2>
          </div>
          <SummaryCards summary={summary.data} loading={summary.isLoading} />
        </section>

        {/* 2. Daily Sales Workflow + Stock + Recent Sales */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <SaleForm customers={customers.data ?? []} />
            <StockTracker summary={summary.data} date={summary.data?.date ?? today} />
          </div>

          <div className="lg:col-span-7">
            <RecentSales sales={sales.data ?? []} loading={sales.isLoading} />
          </div>
        </div>

        {/* 3. Customers & Credit Balances */}
        <CustomersPanel customers={customers.data ?? []} loading={customers.isLoading} />
      </main>
    </div>
  );
}
