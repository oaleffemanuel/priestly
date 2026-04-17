import React from 'react';

export default function Select({
  label,
  className = '',
  children,
  ...props
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label className="text-xs font-bold text-warm-700 uppercase tracking-wide">
          {label}
        </label>
      )}
      <select
        className="w-full px-4 py-3 rounded-lg border border-warm-200 bg-white text-sm
          cursor-pointer outline-none transition-all duration-150
          focus:border-accent focus:ring-2 focus:ring-primary-100"
        {...props}
      >
        {children}
      </select>
    </div>
  );
}
