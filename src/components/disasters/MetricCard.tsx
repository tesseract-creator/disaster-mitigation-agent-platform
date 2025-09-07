import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

const metricCardVariants = cva(
  "rounded-lg border p-4 transition-all",
  {
    variants: {
      variant: {
        default: "bg-slate-800/50 border-slate-700 text-white",
        success: "bg-green-900/20 border-green-700/50 text-green-100",
        warning: "bg-yellow-900/20 border-yellow-700/50 text-yellow-100",
        danger: "bg-red-900/20 border-red-700/50 text-red-100",
        info: "bg-blue-900/20 border-blue-700/50 text-blue-100",
      },
      size: {
        sm: "p-3",
        md: "p-4",
        lg: "p-6",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  }
);

interface MetricCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof metricCardVariants> {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  trend?: 'up' | 'down' | 'stable';
  trendValue?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  trend,
  trendValue,
  variant,
  size,
  className,
  ...props
}) => {
  const getTrendIcon = () => {
    switch (trend) {
      case 'up':
        return (
          <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 17l7-7 7 7M5 12l7-7 7 7" />
          </svg>
        );
      case 'down':
        return (
          <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 7l-7 7-7-7m14 8l-7-7-7 7" />
          </svg>
        );
      case 'stable':
        return (
          <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14" />
          </svg>
        );
      default:
        return null;
    }
  };

  return (
    <div className={metricCardVariants({ variant, size, className })} {...props}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center space-x-2 mb-1">
            {icon && <div className="flex-shrink-0">{icon}</div>}
            <p className="text-sm font-medium opacity-80">{title}</p>
          </div>
          <p className="text-2xl font-bold mb-1">{value}</p>
          {subtitle && (
            <p className="text-sm opacity-60">{subtitle}</p>
          )}
        </div>
        {trend && trendValue && (
          <div className="flex items-center space-x-1 text-sm">
            {getTrendIcon()}
            <span className={`font-medium ${
              trend === 'up' ? 'text-green-400' : 
              trend === 'down' ? 'text-red-400' : 
              'text-gray-400'
            }`}>
              {trendValue}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};