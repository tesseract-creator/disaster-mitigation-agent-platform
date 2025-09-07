import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { useTRPC } from '~/trpc/react';
import { useSafeAuthStore } from '~/stores/auth';
import { Button } from '~/components/ui/Button';
import { Input } from '~/components/ui/Input';
import { useState } from 'react';
import { Navbar } from '~/components/Navbar';
import { ErrorBoundary } from 'react-error-boundary';

const registerSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  username: z.string()
    .min(3, 'Username must be at least 3 characters')
    .max(50, 'Username must be less than 50 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  name: z.string().min(1, 'Name is required').max(100, 'Name must be less than 100 characters'),
  password: z.string()
    .min(6, 'Password must be at least 6 characters')
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, 'Password must contain at least one lowercase letter, one uppercase letter, and one number'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type RegisterForm = z.infer<typeof registerSchema>;

function ErrorFallback({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 via-white to-orange-50 flex items-center justify-center">
      <div className="max-w-md mx-auto text-center p-8">
        <div className="mb-4">
          <svg className="w-16 h-16 text-red-500 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Registration Error</h1>
        <p className="text-gray-600 mb-4">
          There was an issue loading the registration form.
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

export const Route = createFileRoute('/auth/register/')({
  component: () => (
    <ErrorBoundary
      FallbackComponent={ErrorFallback}
      onReset={() => {
        // Reset any error state here if needed
        window.location.reload();
      }}
    >
      <RegisterPage />
    </ErrorBoundary>
  ),
});

function RegisterPage() {
  const navigate = useNavigate();
  const { setAuth } = useSafeAuthStore();
  const [error, setError] = useState<string>('');
  const trpc = useTRPC();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const registerMutation = useMutation(
    trpc.auth.register.mutationOptions({
      onSuccess: (data) => {
        console.log('Register success:', data);
        setAuth(data.user, data.token);
        navigate({ to: '/dashboard' });
      },
      onError: (error) => {
        console.error('Register error:', error);
        setError(error.message);
      },
    })
  );

  const onSubmit = (data: RegisterForm) => {
    setError('');
    const { confirmPassword, ...registerData } = data;
    console.log('Calling register mutation with data:', registerData);
    registerMutation.mutate(registerData);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 via-white to-orange-50">
      <Navbar />
      
      <div className="flex min-h-[calc(100vh-4rem)]">
        {/* Left Side - Hero Section */}
        <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-orange-600 to-red-600">
          {/* Impressive animated background */}
          <div className="absolute inset-0">
            <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full bg-gradient-to-br from-red-400 to-orange-500 opacity-30 blur-3xl animate-pulse"></div>
            <div className="absolute -bottom-40 -left-40 w-80 h-80 rounded-full bg-gradient-to-br from-orange-400 to-red-500 opacity-30 blur-3xl animate-pulse delay-1000"></div>
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-gradient-to-br from-red-400 to-orange-500 opacity-20 blur-3xl animate-pulse delay-500"></div>
            <div className="absolute top-1/4 right-1/4 w-64 h-64 rounded-full bg-gradient-to-br from-orange-300 to-red-400 opacity-25 blur-2xl animate-pulse delay-700"></div>
            <div className="absolute bottom-1/4 left-1/4 w-72 h-72 rounded-full bg-gradient-to-br from-red-300 to-orange-400 opacity-25 blur-2xl animate-pulse delay-300"></div>
          </div>
          
          {/* Hero content */}
          <div className="relative z-10 flex flex-col justify-center items-center text-center p-12 text-white">
            <div className="mb-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white/20 backdrop-blur-xl mb-6 shadow-2xl">
                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                </svg>
              </div>
              <h1 className="text-4xl font-bold mb-4 leading-tight">
                Join Emergency<br />
                <span className="text-orange-200">Response Network</span>
              </h1>
              <p className="text-xl text-orange-100 leading-relaxed max-w-md">
                Create your account to access AI-powered disaster coordination tools. Be part of the response team.
              </p>
            </div>
            
            <div className="grid grid-cols-1 gap-4 w-full max-w-sm">
              <div className="bg-white/10 backdrop-blur-xl rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-3">
                  <div className="w-3 h-3 bg-green-400 rounded-full animate-pulse"></div>
                  <span className="text-sm font-medium">Instant Agent Deployment</span>
                </div>
              </div>
              <div className="bg-white/10 backdrop-blur-xl rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-3">
                  <div className="w-3 h-3 bg-blue-400 rounded-full animate-pulse delay-300"></div>
                  <span className="text-sm font-medium">Multi-Agency Coordination</span>
                </div>
              </div>
              <div className="bg-white/10 backdrop-blur-xl rounded-xl p-4 border border-white/20">
                <div className="flex items-center space-x-3">
                  <div className="w-3 h-3 bg-yellow-400 rounded-full animate-pulse delay-600"></div>
                  <span className="text-sm font-medium">24/7 Emergency Support</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side - Registration Form */}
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
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                </svg>
              </div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Join the Response Team</h1>
              <p className="text-gray-600">Create your Emergency Response Center account</p>
            </div>

            {/* Desktop title */}
            <div className="hidden lg:block text-left mb-8">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Join the Response Team</h1>
              <p className="text-gray-600">Create your Emergency Response Center account</p>
            </div>

            {/* Registration form */}
            <div className="bg-white/70 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/20 p-8">
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <p className="text-red-600 text-sm">{error}</p>
                  </div>
                )}

                <Input
                  {...register('name')}
                  id="name"
                  type="text"
                  label="Full Name"
                  placeholder="Enter your full name"
                  error={errors.name?.message}
                  autoComplete="name"
                />

                <Input
                  {...register('username')}
                  id="username"
                  type="text"
                  label="Username"
                  placeholder="Choose a username"
                  error={errors.username?.message}
                  autoComplete="username"
                />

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
                  placeholder="Create a password"
                  error={errors.password?.message}
                  autoComplete="new-password"
                />

                <Input
                  {...register('confirmPassword')}
                  id="confirmPassword"
                  type="password"
                  label="Confirm Password"
                  placeholder="Confirm your password"
                  error={errors.confirmPassword?.message}
                  autoComplete="new-password"
                />

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={registerMutation.isPending}
                >
                  Create Account
                </Button>
              </form>

              <div className="mt-6 text-center">
                <p className="text-gray-600">
                  Already have an account?{' '}
                  <Link
                    to="/auth/login"
                    className="text-red-600 hover:text-red-700 font-semibold transition-colors"
                  >
                    Sign in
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
