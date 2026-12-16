// Client for the Flask backend in /server.

export const API_URL = (import.meta.env["VITE_API_URL"] ?? "http://127.0.0.1:5000").replace(
  /\/$/,
  "",
);

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  created_at: string;
  is_walk_in: boolean;
  total_liters: number;
  total_billed: number;
  total_paid: number;
  balance: number;
  last_purchase: string | null;
}

export type PaymentStatus = "paid" | "partial" | "unpaid";

export interface Sale {
  id: number;
  customer_id: number;
  customer_name: string | null;
  is_walk_in: boolean;
  liters: number;
  price_per_liter: number;
  amount_paid: number;
  total_amount: number;
  balance: number;
  status: PaymentStatus;
  sold_at: string;
}

export interface Payment {
  id: number;
  customer_id: number;
  amount: number;
  note: string | null;
  paid_at: string;
  remaining_balance: number;
}

export interface DailySummary {
  date: string;
  total_liters: number;
  number_of_sales: number;
  sales_value: number;
  paid_at_sale: number;
  debt_payments: number;
  cash_collected: number;
  total_revenue: number;
  outstanding_balance: number;
  stock_liters: number | null;
  remaining_liters: number | null;
  suggested_stock: number | null;
}

export interface NewSale {
  customer_id: number;
  liters: number;
  price_per_liter: number;
  amount_paid: number;
  sold_at?: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError(`Can't reach the server at ${API_URL}. Is the Flask backend running?`, 0);
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? String(body.error)
        : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return body as T;
}

const json = (method: string, data?: unknown): RequestInit => ({
  method,
  body: data === undefined ? null : JSON.stringify(data),
});

/** Today's date in the user's local timezone, YYYY-MM-DD. */
export function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const api = {
  listCustomers: () => request<Customer[]>("/api/customers"),

  addCustomer: (input: { name: string; phone?: string }) =>
    request<Customer>("/api/customers", json("POST", input)),

  deleteCustomer: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/customers/${id}`, json("DELETE")),

  recordPayment: (customerId: number, input: { amount: number; note?: string }) =>
    request<Payment>(`/api/customers/${customerId}/payments`, json("POST", input)),

  listSales: (limit = 50) => request<Sale[]>(`/api/sales?limit=${limit}`),

  addSale: (input: NewSale) => request<Sale>("/api/sales", json("POST", input)),

  deleteSale: (id: number) => request<Sale>(`/api/sales/${id}`, json("DELETE")),

  dailySummary: (date: string = localToday()) =>
    request<DailySummary>(
      `/api/summary/daily?date=${date}&tz_offset=${new Date().getTimezoneOffset()}`,
    ),

  setStock: (date: string, litersAvailable: number) =>
    request<{ date: string; liters_available: number }>(
      `/api/stock/${date}`,
      json("PUT", { liters_available: litersAvailable }),
    ),
};
