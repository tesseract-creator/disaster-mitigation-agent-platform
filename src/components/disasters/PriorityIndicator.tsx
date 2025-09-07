import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

const priorityIndicatorVariants = cva(
  "inline-flex items-center justify-center rounded-full",
  {
    variants: {
      priority: {
        critical: "bg-red-500",
        high: "bg-orange-500",
        medium: "bg-yellow-500",
        low: "bg-green-500",
      },
      size: {
        xs: "w-2 h-2",
        sm: "w-3 h-3",
        md: "w-4 h-4",
        lg: "w-6 h-6",
      },
    },
    defaultVariants: {
      priority: "medium",
      size: "md",
    },
  }
);

interface PriorityIndicatorProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof priorityIndicatorVariants> {
  priority: 'critical' | 'high' | 'medium' | 'low';
  withPulse?: boolean;
  withTooltip?: boolean;
}

export const PriorityIndicator: React.FC<PriorityIndicatorProps> = ({
  priority,
  size,
  withPulse = false,
  withTooltip = false,
  className,
  ...props
}) => {
  const baseElement = (
    <div
      className={priorityIndicatorVariants({ priority, size, className })}
      {...props}
    >
      {withPulse && priority === 'critical' && (
        <>
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-full w-full bg-red-500"></span>
        </>
      )}
    </div>
  );

  if (withTooltip) {
    return (
      <div className="relative group">
        {baseElement}
        <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 text-xs text-white bg-gray-900 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
          {priority.charAt(0).toUpperCase() + priority.slice(1)} Priority
        </div>
      </div>
    );
  }

  return baseElement;
};