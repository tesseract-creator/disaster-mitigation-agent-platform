import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCProxyClient, httpLink, loggerLink } from "@trpc/client";
import SuperJSON from "superjson";
import { AppRouter } from "~/server/trpc/root";
import { getQueryClient } from "./query-client";

function getBaseUrl() {
  if (typeof window !== "undefined") {
    // Browser: use current origin
    return window.location.origin;
  }
  // Server: use the correct port from environment or default to 8000
  const port = process.env.PORT || '8000';
  return `http://localhost:${port}`;
}

export function TRPCReactProvider(props: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      {props.children}
    </QueryClientProvider>
  );
}

export function useTRPC() {
  const client = createTRPCProxyClient<AppRouter>({
    transformer: SuperJSON,
    links: [
      loggerLink({
        enabled: (opts) =>
          process.env.NODE_ENV === "development" ||
          (opts.direction === "down" && opts.result instanceof Error),
      }),
      httpLink({
        url: `${getBaseUrl()}/trpc`,
      }),
    ],
  });
  
  return {
    client,
  };
}

export function useTRPCClient() {
  return createTRPCProxyClient<AppRouter>({
    transformer: SuperJSON,
    links: [
      loggerLink({
        enabled: (opts) =>
          process.env.NODE_ENV === "development" ||
          (opts.direction === "down" && opts.result instanceof Error),
      }),
      httpLink({
        url: `${getBaseUrl()}/trpc`,
      }),
    ],
  });
}
