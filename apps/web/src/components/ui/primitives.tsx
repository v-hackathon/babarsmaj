'use client';

import React from 'react';
import { clsx as rawClsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(rawClsx(inputs));
}

function clsx(...inputs: ClassValue[]) {
  return twMerge(rawClsx(inputs));
}
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
export {
  ButtonLoader,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/components/loading';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'outlineDark' | 'ghost' | 'ghostDark' | 'danger' | 'gold';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary: 'bg-[#101E38] text-white hover:bg-[#1a2d4f] border border-[#101E38]',
    gold: 'bg-[#D6AD4B] text-[#101E38] hover:bg-[#c59a3a] border border-[#D6AD4B] font-semibold',
    secondary: 'bg-[#23785B] text-white hover:bg-[#1a5c46] border border-[#23785B]',
    outline: 'bg-white text-[#101E38] border border-[#cbd5e1] hover:border-[#101E38] hover:bg-[#F7F6F1]',
    outlineDark: 'bg-transparent text-white border border-white/40 hover:bg-white/10 hover:border-white/70',
    ghost: 'bg-transparent text-[#17243A] hover:bg-[#efeae0] border border-transparent',
    ghostDark: 'bg-transparent text-white hover:bg-white/10 border border-transparent',
    danger: 'bg-red-700 text-white hover:bg-red-800 border border-red-700',
  };
  const sizes = {
    sm: 'min-h-[38px] px-3.5 py-1.5 text-sm',
    md: 'min-h-[44px] px-5 py-2.5 text-sm sm:text-base',
    lg: 'min-h-[48px] px-6 py-3 text-base',
  };
  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        'rounded-xl bg-white border border-[#e5dfd0] shadow-xs',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        'w-full min-h-[44px] rounded-lg border border-[#cbd5e1] bg-white px-3.5 py-2 text-base text-[#17243A] placeholder:text-[#475569] focus:border-[#111F38] focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={clsx(
        'w-full min-h-[44px] rounded-lg border border-[#d6cfc0] bg-white px-3.5 py-2 text-base text-[#202938] focus:border-[#101D35] focus:outline-none',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={clsx(
        'w-full rounded-lg border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-base text-[#17243A] placeholder:text-[#475569] focus:border-[#111F38] focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function Badge({
  children,
  tone = 'navy',
}: {
  children: React.ReactNode;
  tone?: 'navy' | 'green' | 'gold' | 'red' | 'slate';
}) {
  const styles = {
    navy: 'bg-[#E8ECF4] text-[#101E38] border-[#101E38]/20',
    green: 'bg-[#E6F4EE] text-[#1A5C46] border-[#23785B]/30',
    gold: 'bg-[#FDF3D7] text-[#101E38] border-[#D6AD4B]/80',
    red: 'bg-red-100 text-red-800 border-red-200',
    slate: 'bg-slate-100 text-slate-800 border-slate-300',
  };
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        styles[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Breadcrumbs({ items }: { items: Array<{ label: string; href?: string }> }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-sm text-[#475569]">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, idx) => (
          <li key={idx} className="flex items-center gap-1.5">
            {idx > 0 && <span>/</span>}
            {item.href ? (
              <Link href={item.href} className="hover:text-[#101D35] underline-offset-2 hover:underline">
                {item.label}
              </Link>
            ) : (
              <span className="font-medium text-[#101D35]">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (next: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-6 flex items-center justify-center gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="h-4 w-4" /> Prev
      </Button>
      <span className="px-3 text-sm font-medium text-[#202938]">
        Page {page} of {totalPages}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  onConfirm,
  onCancel,
  confirmLabel = 'Confirm',
}: {
  open: boolean;
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <Card className="w-full max-w-md p-6">
        <h3 className="text-lg font-bold text-[#101D35]">{title}</h3>
        <p className="mt-2 text-sm text-[#475569]">{description}</p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </Card>
    </div>
  );
}
