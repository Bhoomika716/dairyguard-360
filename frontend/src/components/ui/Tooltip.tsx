import React, { useState, useRef, useEffect } from 'react';
import { IconHelp } from './Icons';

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
        aria-label="More information"
        onClick={() => setVisible((v) => !v)}
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
        onFocus={() => setVisible(true)}
        onBlur={() => setVisible(false)}
        className="inline-flex items-center gap-1 text-[#626C65] hover:text-[#17231F] transition"
      >
        {children}
        {showIcon && (
          <IconHelp className={iconSize === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        )}
      </button>

      {visible && (
        <div
          role="tooltip"
          className={`absolute z-50 w-64 max-w-xs bg-[#14241E] border border-[#263B32] text-[#F5F5F0] text-xs rounded-lg px-3 py-2.5 shadow-lg leading-relaxed pointer-events-none ${positionClasses[side]}`}
        >
          {content}
        </div>
      )}
    </div>
  );
};

export const StatusLegend: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex flex-wrap items-center gap-4 text-xs text-[#626C65] ${className}`}>
    <span className="font-mono text-[11px] uppercase tracking-wider text-[#626C65]">Status Key:</span>
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full bg-[#247A50]" aria-hidden="true" />
      <span>Normal / Compliant</span>
    </span>
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full bg-[#A96B16]" aria-hidden="true" />
      <span>Attention Needed</span>
    </span>
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full bg-[#B63A3A]" aria-hidden="true" />
      <span>Critical Issue</span>
    </span>
  </div>
);
