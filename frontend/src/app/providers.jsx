
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Create one QueryClient for the entire application.
// It manages server data caching, refetching and request state.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AppProviders({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}

export default AppProviders;
