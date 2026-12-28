import React from 'react';
import { ChevronDown } from 'lucide-react';

interface SelectDropdownProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
  compact?: boolean;
}

export const SelectDropdown: React.FC<SelectDropdownProps> = ({
  wrapperClassName = '',
  className = '',
  compact = false,
  children,
  ...rest
}) => {
  const sizeCls = compact
    ? 'rounded-md pl-2.5 pr-7 py-1 text-[11px]'
    : 'rounded-lg pl-3 pr-8 py-2 text-xs';

  return (
    <div className={`relative inline-flex items-center ${wrapperClassName}`}>
      <select
        {...rest}
        className={`w-full appearance-none border border-slate-300 bg-white font-medium text-slate-700 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 cursor-pointer disabled:opacity-50 whitespace-nowrap ${sizeCls} ${className}`}
      >
        {children}
      </select>
      <ChevronDown
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 ${
          compact ? 'right-2 h-3 w-3' : 'right-2.5 h-3.5 w-3.5'
        }`}
      />
    </div>
  );
};
