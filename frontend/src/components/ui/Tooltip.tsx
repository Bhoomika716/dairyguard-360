import React, { useState, useRef, useEffect } from 'react';
import { HelpCircle } from 'lucide-react';

interface TooltipProps {
  content: string;
  children?: React.ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  showIcon?: boolean;
  iconSize?: 'sm' | 'md';
}

export const HelpTooltip: React.FC<TooltipProps> = ({
  content,
  children,
  side = 'top',
  showIcon = true,
  iconSize = 'sm',
}) => {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setVisible(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const positionClasses: Record<string, string> = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  return (
    <div ref={ref} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label="Help"
        onClick={() => setVisible((v) => !v)}
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
        className="inline-flex items-center gap-1 focus:outline-none"
      >
        {children}
        {showIcon && (
          <HelpCircle
            className={`text-slate-500 hover:text-slate-300 transition cursor-help ${
              iconSize === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'
            }`}
          />
        )}
      </button>

      {visible && (
        <div
          className={`absolute z-50 w-64 max-w-xs bg-[#0F172A] border border-slate-700 text-slate-200 text-xs rounded-xl px-3 py-2.5 shadow-2xl leading-relaxed pointer-events-none ${positionClasses[side]}`}
        >
          <div className="flex items-start gap-1.5">
            <HelpCircle className="h-3.5 w-3.5 text-sky-400 mt-0.5 shrink-0" />
            <span>{content}</span>
          </div>
        </div>
      )}
    </div>
  );
};

interface StatusLegendProps {
  className?: string;
}

export const StatusLegend: React.FC<StatusLegendProps> = ({ className = '' }) => (
  <div className={`flex items-center gap-4 text-xs text-slate-400 ${className}`}>
    <span className="font-mono text-[10px] text-slate-500 uppercase tracking-wider mr-1">Status:</span>
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 inline-block" />
      <span>Normal</span>
    </span>
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full bg-amber-400 inline-block" />
      <span>Attention needed</span>
    </span>
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full bg-rose-500 inline-block" />
      <span>Critical issue</span>
    </span>
  </div>
);
