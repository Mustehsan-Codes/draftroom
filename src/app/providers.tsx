'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { ApiFailure } from '@/lib/api';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5_000,
        // Asking again can't fix a request the server understood and refused.
        retry: (count, error) => count < 2 && !(error instanceof ApiFailure && error.status >= 400 && error.status < 500),
      },
    },
  }));
  return (
    <QueryClientProvider client={client}>
      <Tooltip.Provider delayDuration={400}>{children}</Tooltip.Provider>
      <Toaster
        position="bottom-center" gap={10} mobileOffset={{ bottom: 84 }}
        toastOptions={{
          style: {
            fontFamily: 'var(--font-sans)', fontSize: '0.875rem', color: 'var(--color-ink)', background: 'var(--color-page)',
            border: '1px solid var(--color-rule)', borderRadius: 'var(--radius-panel)', boxShadow: 'var(--shadow-float)',
          },
          actionButtonStyle: { background: 'var(--color-green)', borderRadius: '8px', height: '1.9rem', padding: '0 0.75rem' },
        }}
        icons={{
          success: <CircleCheck size={18} className="text-green" aria-hidden />,
          error: <CircleAlert size={18} className="text-red" aria-hidden />,
          loading: <LoaderCircle size={18} className="animate-spin text-pencil" aria-hidden />,
        }}
      />
    </QueryClientProvider>
  );
}
