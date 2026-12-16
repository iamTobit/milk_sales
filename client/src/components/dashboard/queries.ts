import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

export const queryKeys = {
  customers: ["customers"] as const,
  sales: ["sales"] as const,
  summary: (date: string) => ["summary", date] as const,
};

/** Refetch everything that can change after a write. */
export function useRefreshAll() {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.customers }),
        queryClient.invalidateQueries({ queryKey: queryKeys.sales }),
        queryClient.invalidateQueries({ queryKey: ["summary"] }),
      ]),
    [queryClient],
  );
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
