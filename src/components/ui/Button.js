'use client';

import Link from 'next/link';
import { forwardRef } from 'react';

import { cn } from '@/lib/cn';

import { Spinner } from './Spinner';

/**
 * Flat pressable button: no shadow, no lip. While pressed (pointer, Space or Enter)
 * it scales from 1.00 to 0.96 and springs back to 1.00 on release.
 * CSS only, so it also works before JavaScript loads. See docs/animations.md#button-press.
 */

const VARIANTS = {
  primary: 'bg-primary text-primary-fg hover:bg-primary-press',
  secondary: 'bg-neutral-btn text-fg border border-border hover:bg-surface-2',
  danger: 'bg-danger text-danger-fg hover:bg-danger-press',
  ghost: 'bg-transparent text-fg hover:bg-surface-2',
};

// Buttons use the style guide's standard button size, Archivo 16 / 20 (`text-button`), at
// every size; sm is only shorter, for dense toolbars and table rows.
const SIZES = {
  sm: 'h-9 px-3 text-button gap-1.5',
  md: 'h-11 px-4 text-button gap-2',
  lg: 'h-12 px-5 text-button gap-2',
  icon: 'h-11 w-11 justify-center',
};

export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    fullWidth = false,
    icon: Icon,
    iconRight: IconRight,
    href,
    className,
    children,
    type = 'button',
    ...props
  },
  ref,
) {
  const isDisabled = disabled || loading;

  const content = (
    <>
      {loading ? (
        <Spinner className="size-4" />
      ) : (
        Icon && <Icon aria-hidden className="size-4 shrink-0" strokeWidth={2.2} />
      )}
      {children && <span className="truncate">{children}</span>}
      {IconRight && !loading && <IconRight aria-hidden className="size-4 shrink-0" strokeWidth={2.2} />}
    </>
  );

  const shared = cn(
    'relative inline-flex shrink-0 select-none items-center justify-center rounded-md font-sans font-semibold whitespace-nowrap outline-offset-2',
    'scale-100 transition-[transform,background-color] duration-100 ease-out',
    !isDisabled && 'active:scale-[0.96] data-[pressed=true]:scale-[0.96]',
    SIZES[size],
    VARIANTS[variant] ?? VARIANTS.primary,
    fullWidth && 'w-full',
    isDisabled && 'cursor-not-allowed opacity-55',
    className,
  );

  // Keyboard Enter does not trigger :active, so mirror it with data-pressed.
  const keyHandlers = {
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') e.currentTarget.dataset.pressed = 'true';
      props.onKeyDown?.(e);
    },
    onKeyUp: (e) => {
      e.currentTarget.dataset.pressed = 'false';
      props.onKeyUp?.(e);
    },
    onBlur: (e) => {
      e.currentTarget.dataset.pressed = 'false';
      props.onBlur?.(e);
    },
  };

  if (href && !isDisabled) {
    return (
      <Link ref={ref} href={href} className={shared} {...props} {...keyHandlers}>
        {content}
      </Link>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={shared}
      {...props}
      {...keyHandlers}
    >
      {content}
    </button>
  );
});
