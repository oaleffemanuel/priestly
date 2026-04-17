import React from 'react';

export default function Input({
  label,
  error,
  className = '',
  ...props
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label className="text-sm font-semibold text-warm-800">
          {label}
        </label>
      )}
      <input
        className={`w-full px-4 py-3 rounded-lg border text-sm outline-none transition-all duration-150
          ${error
            ? 'border-red-400 focus:ring-2 focus:ring-red-200'
            : 'border-warm-200 focus:border-accent focus:ring-2 focus:ring-primary-100'
          }
          placeholder:text-warm-400`}
        {...props}
      />
      {error && (
        <p className="text-xs text-red-500 mt-0.5">{error}</p>
      )}
    </div>
  );
}
