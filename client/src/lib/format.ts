const kesFormatter = new Intl.NumberFormat("en-KE", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const litersFormatter = new Intl.NumberFormat("en-KE", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** "KES 1,250" / "KES 37.5" */
export function fmtKES(n: number | null | undefined): string {
  return `KES ${kesFormatter.format(Number.isFinite(n) ? (n as number) : 0)}`;
}

/** "2.5 L" */
export function fmtLiters(n: number | null | undefined): string {
  return `${litersFormatter.format(Number.isFinite(n) ? (n as number) : 0)} L`;
}

/** Today → "2:05 PM", otherwise "14 Dec, 2:05 PM" */
export function fmtTime(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const isToday = d.toDateString() === new Date().toDateString();
  if (isToday) return time;
  return `${d.toLocaleDateString(undefined, { day: "numeric", month: "short" })}, ${time}`;
}

/** Round to 2 decimals to avoid float noise like 0.1 * 3. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Parse a form value; returns NaN for blanks. */
export function num(value: string): number {
  return value.trim() === "" ? Number.NaN : Number(value);
}
