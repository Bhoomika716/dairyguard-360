import React from 'react';
import { IconAlert, IconRefresh } from './Icons';
import { statusToTone, type BadgeTone } from '../../utils/status';

const TONE_MAP: Record<BadgeTone, string> = {
  neutral: 'bg-[#ECEEE9] text-[#17231F] border-[#DCE1DA]',
  accent: 'bg-[#176B50]/10 text-[#14533E] border-[#176B50]/25',
  success: 'bg-[#1B5E3D]/10 text-[#1B5E3D] border-[#1B5E3D]/25',
  warning: 'bg-[#A96B16]/12 text-[#824F09] border-[#A96B16]/30',
  critical: 'bg-[#B63A3A]/10 text-[#9E2A2A] border-[#B63A3A]/25',
};

export const StatusBadge: React.FC<{
  label: string;
  tone?: BadgeTone;
  className?: string;
}> = ({ label, tone, className = '' }) => {
  const resolved = tone || statusToTone(label);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-mono text-[11px] font-medium uppercase tracking-wide whitespace-nowrap ${TONE_MAP[resolved]} ${className}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          resolved === 'success'
            ? 'bg-[#1B5E3D]'
            : resolved === 'warning'
            ? 'bg-[#824F09]'
            : resolved === 'critical'
            ? 'bg-[#9E2A2A]'
            : resolved === 'accent'
            ? 'bg-[#14533E]'
            : 'bg-[#626C65]'
        }`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
};

export const PageHeader: React.FC<{
  title: string;
  subtitle: string;
  badge?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, badge, actions }) => (
  <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#DCE1DA]">
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="text-2xl font-bold text-[#17231F] tracking-tight">{title}</h1>
        {badge && (
          <span className="px-2 py-0.5 rounded border border-[#DCE1DA] bg-[#ECEEE9] text-[#626C65] font-mono text-[11px] font-medium uppercase tracking-wider">
            {badge}
          </span>
        )}
      </div>
      <p className="text-sm text-[#626C65] max-w-3xl leading-relaxed">{subtitle}</p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading telemetry...' }) => (
  <div className="dg-card p-10 text-center space-y-3" role="status" aria-live="polite">
    <div className="w-7 h-7 border-2 border-[#DCE1DA] border-t-[#176B50] rounded-full animate-spin mx-auto" />
    <p className="text-sm font-medium text-[#626C65]">{label}</p>
  </div>
);

export const ErrorState: React.FC<{
  title: string;
  message: string;
  onRetry?: () => void;
}> = ({ title, message, onRetry }) => (
  <div className="dg-card p-8 max-w-lg mx-auto my-8 border-[#B63A3A]/30 text-center space-y-4" role="alert">
    <div className="w-10 h-10 rounded-lg bg-[#B63A3A]/10 text-[#B63A3A] flex items-center justify-center mx-auto">
      <IconAlert className="h-5 w-5" />
    </div>
    <div className="space-y-1">
      <h2 className="text-base font-bold text-[#17231F]">{title}</h2>
      <p className="text-sm text-[#626C65]">{message}</p>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-medium transition"
      >
        <IconRefresh className="h-4 w-4" />
        <span>Retry Connection</span>
      </button>
    )}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="dg-card-muted p-8 text-center space-y-2">
    <p className="text-sm font-semibold text-[#17231F]">{title}</p>
    <p className="text-xs text-[#626C65] max-w-md mx-auto">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);
