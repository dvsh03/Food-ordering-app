import React from 'react';
import { DietaryType } from '@food-platform/shared';

export type BadgeVariant =
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'brand';

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  info: 'bg-sky-50 text-sky-700 border-sky-200',
  brand: 'bg-brand-soft text-brand border-orange-200',
};

export function Badge({
  variant = 'neutral',
  className = '',
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={[
        'inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        BADGE_CLASSES[variant],
        className,
      ].join(' ')}
    >
      {children}
    </span>
  );
}

const DIETARY_META: Record<
  DietaryType,
  { label: string; border: string; dot: string; text: string }
> = {
  VEG: {
    label: 'Veg',
    border: 'border-emerald-600',
    dot: 'bg-emerald-600',
    text: 'text-emerald-700',
  },
  NON_VEG: {
    label: 'Non-Veg',
    border: 'border-rose-600',
    dot: 'bg-rose-600',
    text: 'text-rose-700',
  },
  EGG: {
    label: 'Egg',
    border: 'border-amber-600',
    dot: 'bg-amber-600',
    text: 'text-amber-700',
  },
  VEGAN: {
    label: 'Vegan',
    border: 'border-teal-600',
    dot: 'bg-teal-600',
    text: 'text-teal-700',
  },
  JAIN: {
    label: 'Jain',
    border: 'border-lime-600',
    dot: 'bg-lime-600',
    text: 'text-lime-700',
  },
};

export function DietaryIndicator({
  dietaryType,
  showLabel = false,
}: {
  dietaryType: string;
  showLabel?: boolean;
}) {
  const meta =
    DIETARY_META[dietaryType as DietaryType] ?? DIETARY_META.VEG;

  return (
    <span className="inline-flex items-center gap-1.5" title={meta.label}>
      <span
        className={[
          'inline-flex h-4 w-4 items-center justify-center rounded-sm border bg-white',
          meta.border,
        ].join(' ')}
      >
        <span className={['h-2 w-2 rounded-full', meta.dot].join(' ')} />
      </span>
      {showLabel && (
        <span className={['text-xs font-medium', meta.text].join(' ')}>
          {meta.label}
        </span>
      )}
    </span>
  );
}
