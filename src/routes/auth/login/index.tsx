import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTRPC } from '~/trpc/react';
import { useMutation } from '@tanstack/react-query';
import { useSafeAuthStore } from '~/stores/auth';
import { Button } from '~/components/ui/Button';
import { Input } from '~/components/ui/Input';
import { useState } from 'react';
import { Navbar } from '~/components/Navbar';
import { ErrorBoundary } from 'react-error-boundary';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

function ErrorFallback({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 via-white to-orange-50 flex items-center justify-center">
      <div className="max-w-md mx-auto text-center p-8">
        <div className="mb-4">
          <svg className="w-16 h-16 text-red-500 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Login Error</h1>
        <p className="text-gray-600 mb-4">
          There was an issue loading the login form.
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

export const Route = createFileRoute('/auth/login/')({
  component: () => (
    <ErrorBoundary
      FallbackComponent={ErrorFallback}
      onReset={() => {
        // Reset any error state here if needed
        window.location.reload();
      }}
    >
      <LoginPage />
    </ErrorBoundary>
  ),
});

function LoginPage() {
  const navigate = useNavigate();
  const { setAuth } = useSafeAuthStore();
  const [error, setError] = useState<string>('');
  const trpc = useTRPC();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const loginMutation = useMutation(trpc.auth.login.mutationOptions({
    onSuccess: (data) => {
      setAuth(data.user, data.token);
      navigate({ to: '/dashboard' });
    },
    onError: (error) => {
      setError(error.message);
    },
  }));

  const onSubmit = (data: LoginForm) => {
    setError('');
    loginMutation.mutate(data);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 via-white to-orange-50">
      <Navbar />
      
      <div className="flex min-h-[calc(100vh-4rem)]">
        {/* Left Side - Hero Section */}
        <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-red-600 via-red-700 to-orange-600">
          {/* Enhanced animated background */}
          <div className="absolute inset-0">
            {/* Grid pattern overlay */}
            <div className="absolute inset-0 opacity-10">
              <div className="absolute inset-0" style={{
                backgroundImage: `
                  linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px),
                  linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)
                `,
                backgroundSize: '50px 50px'
              }}></div>
            </div>
            
            {/* Radar-like pulse circles */}
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
              <div className="w-96 h-96 rounded-full border border-white/20 animate-ping"></div>
              <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full border border-white/15 animate-ping" style={{ animationDelay: '0.5s' }}></div>
              <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full border border-white/10 animate-ping" style={{ animationDelay: '1s' }}></div>
            </div>
            
            {/* Floating geometric shapes */}
            <div className="absolute top-20 right-20 w-4 h-4 bg-white/20 rotate-45 animate-bounce" style={{ animationDelay: '0s', animationDuration: '3s' }}></div>
            <div className="absolute top-40 right-40 w-3 h-3 bg-orange-300/30 rounded-full animate-bounce" style={{ animationDelay: '1s', animationDuration: '4s' }}></div>
            <div className="absolute bottom-32 right-32 w-2 h-2 bg-white/25 animate-bounce" style={{ animationDelay: '2s', animationDuration: '5s' }}></div>
            <div className="absolute top-60 left-20 w-6 h-1 bg-white/15 animate-pulse" style={{ animationDelay: '0.5s' }}></div>
            <div className="absolute bottom-40 left-16 w-1 h-6 bg-orange-200/20 animate-pulse" style={{ animationDelay: '1.5s' }}></div>
            
            {/* Enhanced gradient orbs */}
            <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full bg-gradient-to-br from-orange-400 to-red-500 opacity-30 blur-3xl animate-pulse"></div>
            <div className="absolute -bottom-40 -left-40 w-80 h-80 rounded-full bg-gradient-to-br from-red-400 to-orange-500 opacity-30 blur-3xl animate-pulse delay-1000"></div>
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-gradient-to-br from-orange-400 to-red-500 opacity-20 blur-3xl animate-pulse delay-500"></div>
            <div className="absolute top-1/4 right-1/4 w-64 h-64 rounded-full bg-gradient-to-br from-red-300 to-orange-400 opacity-25 blur-2xl animate-pulse delay-700"></div>
            <div className="absolute bottom-1/4 left-1/4 w-72 h-72 rounded-full bg-gradient-to-br from-orange-300 to-red-400 opacity-25 blur-2xl animate-pulse delay-300"></div>
            
            {/* Emergency beacon effect */}
            <div className="absolute top-10 left-10">
              <div className="w-3 h-3 bg-red-400 rounded-full animate-ping"></div>
              <div className="absolute top-0 left-0 w-3 h-3 bg-red-400 rounded-full animate-pulse"></div>
            </div>
            <div className="absolute bottom-10 right-10">
              <div className="w-2 h-2 bg-orange-400 rounded-full animate-ping" style={{ animationDelay: '1s' }}></div>
              <div className="absolute top-0 left-0 w-2 h-2 bg-orange-400 rounded-full animate-pulse" style={{ animationDelay: '1s' }}></div>
            </div>
          </div>
          
          {/* Hero content */}
          <div className="relative z-10 flex flex-col justify-center items-center text-center p-12 text-white">
            <div className="mb-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white/20 backdrop-blur-xl mb-6 shadow-2xl">
                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h1 className="text-4xl font-bold mb-4 leading-tight">
                Emergency Response<br />
                <span className="text-orange-200">Command Center</span>
              </h1>
              <p className="text-xl text-orange-100 leading-relaxed max-w-md">
                Access your AI-powered disaster response coordination platform. Every second counts.
              </p>
            </div>
            
            <div className="grid grid-cols-1 gap-4 w-full max-w-sm">
              <div className="bg-white/10 backdrop-blur-xl rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-3">
                  <div className="w-3 h-3 bg-green-400 rounded-full animate-pulse"></div>
                  <span className="text-sm font-medium">Real-time Monitoring Active</span>
                </div>
              </div>
              <div className="bg-white/10 backdrop-blur-xl rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-3">
                  <div className="w-3 h-3 bg-blue-400 rounded-full animate-pulse delay-300"></div>
                  <span className="text-sm font-medium">AI Agents Ready</span>
                </div>
              </div>
              <div className="bg-white/10 backdrop-blur-xl rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-3">
                  <div className="w-3 h-3 bg-yellow-400 rounded-full animate-pulse delay-600"></div>
                  <span className="text-sm font-medium">Emergency Networks Online</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side - Login Form */}
        <div className="w-full lg:w-1/2 flex items-center justify-center p-4 lg:p-12 relative">
          {/* Background decoration for mobile */}
          <div className="absolute inset-0 lg:hidden overflow-hidden">
            <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full bg-gradient-to-br from-red-400 to-orange-500 opacity-20 blur-3xl animate-pulse"></div>
            <div className="absolute -bottom-40 -left-40 w-80 h-80 rounded-full bg-gradient-to-br from-orange-400 to-red-500 opacity-20 blur-3xl animate-pulse delay-1000"></div>
          </div>
          
          <div className="relative w-full max-w-md">
            {/* Logo and title for mobile */}
            <div className="text-left mb-8 lg:hidden">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-br from-red-600 to-orange-600 mb-4 shadow-lg">
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Welcome Back</h1>
              <p className="text-gray-600">Sign in to your Emergency Response Center</p>
            </div>

            {/* Desktop title */}
            <div className="hidden lg:block text-left mb-8">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Welcome Back</h1>
              <p className="text-gray-600">Sign in to your Emergency Response Center</p>
            </div>

            {/* Login form */}
            <div className="bg-white/70 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/20 p-8">
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <p className="text-red-600 text-sm">{error}</p>
                  </div>
                )}

                <Input
                  {...register('email')}
                  id="email"
                  type="email"
                  label="Email Address"
                  placeholder="Enter your email"
                  error={errors.email?.message}
                  autoComplete="email"
                />

                <Input
                  {...register('password')}
                  id="password"
                  type="password"
                  label="Password"
                  placeholder="Enter your password"
                  error={errors.password?.message}
                  autoComplete="current-password"
                />

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={loginMutation.isPending}
                >
                  Sign In
                </Button>
              </form>

              <div className="mt-6 text-center">
                <p className="text-gray-600">
                  Don't have an account?{' '}
                  <Link
                    to="/auth/register"
                    className="text-red-600 hover:text-red-700 font-semibold transition-colors"
                  >
                    Sign up
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
