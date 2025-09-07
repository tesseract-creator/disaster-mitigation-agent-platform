import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

const emergencyAlertVariants = cva(
  "relative rounded-lg border p-4 shadow-lg",
  {
    variants: {
      severity: {
        extreme: "bg-red-600/20 border-red-500/50 text-red-100",
        severe: "bg-orange-500/20 border-orange-500/50 text-orange-100",
        moderate: "bg-yellow-500/20 border-yellow-500/50 text-yellow-100",
        minor: "bg-blue-500/20 border-blue-500/50 text-blue-100",
      },
      animated: {
        true: "animate-pulse",
        false: "",
      },
    },
    defaultVariants: {
      severity: "moderate",
      animated: false,
    },
  }
);

interface EmergencyAlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof emergencyAlertVariants> {
  title: string;
  description: string;
  location?: string;
  timeRemaining?: string;
  affectedPopulation?: string;
  type?: string;
  onDismiss?: () => void;
  severity: 'extreme' | 'severe' | 'moderate' | 'minor';
}

export const EmergencyAlert: React.FC<EmergencyAlertProps> = ({
  title,
  description,
  location,
  timeRemaining,
  affectedPopulation,
  type,
  severity,
  animated,
  onDismiss,
  className,
  ...props
}) => {
  const getSeverityIcon = () => {
    switch (severity) {
      case 'extreme':
        return (
          <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        );
      case 'severe':
        return (
          <svg className="w-6 h-6 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        );
      case 'moderate':
        return (
          <svg className="w-6 h-6 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        );
      case 'minor':
        return (
          <svg className="w-6 h-6 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        );
      default:
        return null;
    }
  };

  const getSeverityColor = () => {
    switch (severity) {
      case 'extreme': return 'bg-red-600 text-white';
      case 'severe': return 'bg-orange-500 text-white';
      case 'moderate': return 'bg-yellow-500 text-black';
      case 'minor': return 'bg-blue-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  return (
    <div className={emergencyAlertVariants({ severity, animated, className })} {...props}>
      {/* Severity indicator bar */}
      <div className={`absolute top-0 left-0 right-0 h-1 rounded-t-lg ${getSeverityColor()}`} />
      
      <div className="flex items-start space-x-4">
        <div className="flex-shrink-0 mt-1">
          {getSeverityIcon()}
        </div>
        
        <div className="flex-1">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2">
              <span className={`px-2 py-1 text-xs font-bold rounded-full ${getSeverityColor()}`}>
                {severity.toUpperCase()}
              </span>
              {type && (
                <span className="text-xs opacity-80 uppercase tracking-wider">
                  {type}
                </span>
              )}
            </div>
            
            {onDismiss && (
              <button
                onClick={onDismiss}
                className="text-current opacity-60 hover:opacity-100 transition-opacity"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
          
          <h3 className="font-bold text-lg mb-2">{title}</h3>
          
          {location && (
            <p className="text-sm opacity-80 mb-2 flex items-center space-x-1">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <span>{location}</span>
            </p>
          )}
          
          <p className="text-sm mb-4 leading-relaxed">{description}</p>
          
          <div className="flex flex-wrap gap-4 text-sm">
            {affectedPopulation && (
              <div className="flex items-center space-x-1">
                <svg className="w-4 h-4 opacity-60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                <span className="opacity-80">Affects:</span>
                <span className="font-semibold">{affectedPopulation}</span>
              </div>
            )}
            
            {timeRemaining && (
              <div className="flex items-center space-x-1">
                <svg className="w-4 h-4 opacity-60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="opacity-80">Expires:</span>
                <span className="font-semibold">{timeRemaining}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};