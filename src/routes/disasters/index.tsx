import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useSafeAuthStore } from '~/stores/auth';
import { Button } from '~/components/ui/Button';
import { useEffect } from 'react';
import { ErrorBoundary } from 'react-error-boundary';

function ErrorFallback({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white flex items-center justify-center">
      <div className="max-w-md mx-auto text-center p-8">
        <div className="mb-4">
          <svg className="w-16 h-16 text-red-500 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">Emergency Center Error</h1>
        <p className="text-slate-300 mb-4">
          There was an issue accessing the emergency response center.
        </p>
        <button 
          onClick={resetErrorBoundary}
          className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 mr-2"
        >
          Try Again
        </button>
        <button 
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
        >
          Reload Page
        </button>
      </div>
    </div>
  );
}

export const Route = createFileRoute('/disasters/')({
  component: () => (
    <ErrorBoundary
      FallbackComponent={ErrorFallback}
      onReset={() => {
        // Reset any error state here if needed
        window.location.reload();
      }}
    >
      <DisastersIndexPage />
    </ErrorBoundary>
  ),
});

function DisastersIndexPage() {
  const navigate = useNavigate();
  const { user, token, isAuthenticated } = useSafeAuthStore();

  // Redirect to login if not authenticated, otherwise go to dashboard
  useEffect(() => {
    if (!isAuthenticated || !token) {
      navigate({ to: '/auth/login' });
    } else {
      navigate({ to: '/disasters/dashboard' });
    }
  }, [isAuthenticated, token, navigate]);

  if (!isAuthenticated || !token) {
    return null; // Will redirect to login
  }

  // This will redirect to dashboard, so this component shouldn't be seen
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin w-8 h-8 border-2 border-white border-t-transparent rounded-full mx-auto mb-4"></div>
        <p className="text-slate-300">Redirecting to Emergency Command Center...</p>
      </div>
    </div>
  );
}
