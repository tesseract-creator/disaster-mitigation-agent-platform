import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

const statusBadgeVariants = cva(
  "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
  {
    variants: {
      status: {
        active: "bg-green-100 text-green-800 border-green-200",
        monitoring: "bg-blue-100 text-blue-800 border-blue-200",
        standby: "bg-yellow-100 text-yellow-800 border-yellow-200",
        paused: "bg-gray-100 text-gray-800 border-gray-200",
        error: "bg-red-100 text-red-800 border-red-200",
        resolved: "bg-green-100 text-green-800 border-green-200",
        warning: "bg-orange-100 text-orange-800 border-orange-200",
      },
      size: {
        sm: "px-2 py-0.5 text-xs",
        md: "px-2.5 py-1 text-xs",
        lg: "px-3 py-1.5 text-sm",
      },
    },
    defaultVariants: {
      status: "active",
      size: "md",
    },
  }
);

interface StatusBadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof statusBadgeVariants> {
  status: 'active' | 'monitoring' | 'standby' | 'paused' | 'error' | 'resolved' | 'warning';
  withPulse?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  size,
  withPulse = false,
  className,
  children,
  ...props
}) => {
  return (
    <span
      className={statusBadgeVariants({ status, size, className })}
      {...props}
    >
      {withPulse && (
        <span className="flex relative h-2 w-2 mr-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-current"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-current"></span>
        </span>
      )}
      {children || status}
    </span>
  );
};