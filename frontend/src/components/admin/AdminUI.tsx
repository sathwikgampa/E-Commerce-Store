import React from 'react';
import { Link } from 'react-router-dom';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

// Shared building blocks for the data-dense portal, admin and inventory screens.

export const PageHeader: React.FC<{
  title: string;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}> = ({ title, description, eyebrow, actions, className = '' }) => (
  <div className={cn('flex flex-wrap items-end justify-between gap-4', className)}>
    <div className="min-w-0">
      {eyebrow && <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-slate-500">{eyebrow}</p>}
      <h1 className="mt-0.5 text-[22px] font-semibold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
      {description && <p className="mt-1 max-w-2xl text-[14px] text-slate-600">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

const toneText: Record<Tone, string> = {
  neutral: 'text-slate-500',
  success: 'text-emerald-700',
  warning: 'text-amber-700',
  danger: 'text-rose-700',
  info: 'text-navy',
};
const toneIcon: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-600',
  success: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-rose-50 text-rose-700',
  info: 'bg-navy-soft text-navy',
};

export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  tone?: Tone;
  icon?: React.ReactNode;
  to?: string;
  onClick?: () => void;
}

// Compact KPI. Values must come from real data; `note` explains the figure in words.
export const StatTile: React.FC<StatTileProps> = ({ label, value, note, tone = 'neutral', icon, to, onClick }) => {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-slate-600">{label}</p>
        {icon && (
          <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg [&>svg]:h-4 [&>svg]:w-4', toneIcon[tone])} aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <p className="mt-1 text-[26px] font-semibold leading-tight tracking-tight tabular text-slate-900">{value}</p>
      {note && <p className={cn('mt-1 text-[12px] font-medium', toneText[tone])}>{note}</p>}
    </>
  );
  const cls = 'block rounded-xl border border-admin-line bg-white p-4 text-left';
  const interactive = 'transition-colors hover:border-navy/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy';
  if (to) return <Link to={to} className={cn(cls, interactive)}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cn(cls, interactive, 'w-full')}>{body}</button>;
  return <div className={cls}>{body}</div>;
};

export const Panel: React.FC<{
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}> = ({ title, description, actions, children, className = '', bodyClassName = '', id }) => (
  <section id={id} className={cn('overflow-hidden rounded-xl border border-admin-line bg-white', className)}>
    {(title || actions) && (
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-line px-4 py-3 sm:px-5">
        <div className="min-w-0">
          {title && <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>}
          {description && <p className="mt-0.5 text-[13px] text-slate-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    )}
    <div className={bodyClassName}>{children}</div>
  </section>
);

// Table styles shared across operational screens
export const table = {
  wrap: 'overflow-x-auto max-h-[68vh] overflow-y-auto',
  table: 'w-full text-left text-[13px]',
  thead: 'sticky top-0 z-10 bg-slate-50 text-[12px] font-semibold text-slate-600 shadow-[inset_0_-1px_0_0_#E3E8EF]',
  th: 'whitespace-nowrap px-4 py-2.5 font-semibold',
  tbody: 'divide-y divide-admin-line',
  tr: 'hover:bg-slate-50/70',
  td: 'px-4 py-3 align-middle text-slate-700',
  num: 'px-4 py-3 text-right tabular text-slate-900',
};

export const MonoTag: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-700">{children}</span>
);

export const StockToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
}> = ({ checked, onChange, disabled = false, label, compact = false }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label || (checked ? 'In Stock' : 'Out of Stock')}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={cn(
      'inline-flex items-center gap-2 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy disabled:cursor-not-allowed disabled:opacity-50',
      compact ? 'text-[12px]' : 'text-[13px]'
    )}
  >
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
        checked ? 'bg-emerald-600' : 'bg-slate-300'
      )}
    >
      <span
        className={cn(
          'inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        )}
      />
    </span>
    <span className={cn('whitespace-nowrap font-medium', checked ? 'text-emerald-700' : 'text-rose-700')}>
      {checked ? 'In Stock' : 'Out of Stock'}
    </span>
  </button>
);

export const SlideDrawer: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  widthClass?: string;
  children: React.ReactNode;
}> = ({
  open,
  onOpenChange,
  title,
  description,
  headerActions,
  footer,
  widthClass = 'max-w-2xl',
  children,
}) => (
  <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[1px] animate-fade-in" />
      <DialogPrimitive.Content
        className={cn(
          'app-admin fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-admin-line bg-white shadow-modal outline-none animate-fade-in',
          widthClass
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-admin-line px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <DialogPrimitive.Title className="text-[17px] font-semibold text-slate-900">
              {title}
            </DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-0.5 text-[13px] text-slate-500">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerActions}
            <DialogPrimitive.Close
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-navy"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
        </div>
        <div className="styled-scrollbar flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-admin-line bg-slate-50/70 px-5 py-3.5 sm:px-6">
            {footer}
          </div>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
);
