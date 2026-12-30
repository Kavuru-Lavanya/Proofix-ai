import React, { useState } from 'react';
import { Info } from 'lucide-react';

interface TooltipProps {
  text: string;
  children?: React.ReactNode;
}

export const Tooltip: React.FC<TooltipProps> = ({ text, children }) => {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children ?? (
        <button
          type="button"
          className="ml-1 inline-flex items-center text-[var(--text-muted)] hover:text-cyan-400 transition-colors"
          aria-label="More information"
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      )}
      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-lg border border-cyan-500/30 bg-[#0b1528] px-3 py-2 text-[11px] font-normal leading-relaxed text-slate-200 shadow-2xl"
        >
          {text}
        </span>
      )}
    </span>
  );
};
