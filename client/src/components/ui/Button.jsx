import React from 'react';

const variants = {
  primary:
    'bg-accent text-white hover:bg-accent-dark active:bg-accent-dark disabled:opacity-50 disabled:cursor-not-allowed',
  secondary:
    'bg-white text-accent border border-accent hover:bg-primary-50 active:bg-primary-100 disabled:opacity-50 disabled:cursor-not-allowed',
  ghost:
    'bg-transparent text-accent hover:text-accent-dark hover:underline disabled:opacity-50',
};

export default function Button({
  variant = 'primary',
  className = '',
  children,
  loading,
  disabled,
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 cursor-pointer';
  const size = variant === 'ghost'
    ? 'px-0 py-0 text-sm'
    : 'px-6 py-3 text-sm rounded-full';

  return (
    <button
      className={`${base} ${size} ${variants[variant] || variants.primary} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  );
}
