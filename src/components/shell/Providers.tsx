"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiClientError } from "@/lib/client/api";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            // Contract mismatches and 4xx are bugs or user errors: retrying will not help.
            retry: (count, err) =>
              count < 1 &&
              !(err instanceof ApiClientError && (err.code === "schema_mismatch" || (err.status ?? 500) < 500)),
          },
          mutations: { retry: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delay={250}>{children}</TooltipProvider>
      {/* Toasts: import { toast } from "sonner". Dark product theme only. */}
      <Toaster theme="dark" position="bottom-right" closeButton />
    </QueryClientProvider>
  );
}
