'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { clsx } from 'clsx';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  ImageOff,
  Inbox,
  Loader2,
  RefreshCw,
  UploadCloud,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ActiveLoadingTask,
  formatFileSize,
} from '@/lib/loading-manager';
import { OperationStatus, useLazyLoad } from '@/hooks/useLoading';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { ImageSkeleton } from './Skeletons';

/* 1. INITIAL BRANDED WEBSITE LOADER (dissolves immediately on mount ready) */
export function GlobalLoader({ visible }: { visible: boolean }) {
  const [rendered, setRendered] = useState(visible);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      return;
    }
    const timer = setTimeout(() => setRendered(false), 260);
    return () => clearTimeout(timer);
  }, [visible]);

  if (!rendered) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Babar Community platform"
      className={clsx(
        'fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#111D35] text-white px-6 transition-opacity duration-250',
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none',
      )}
    >
      <div className="relative flex flex-col items-center text-center max-w-sm">
        <div className="relative mb-5">
          <div className="absolute -inset-2.5 rounded-3xl border border-[#D6AA48]/35 animate-pulse" />
          <div className="relative">
            <BrandLogo variant="splash" priority />
          </div>
        </div>

        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
          Babar Community
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-[#D6AA48] font-medium">
          One Community. One Family. One Digital Platform.
        </p>

        <div className="mt-6 w-52 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#D6AA48] via-[#f1cf7c] to-[#237A5B] bc-indeterminate-bar" />
        </div>
      </div>
    </div>
  );
}

/* 2. ROUTE NAVIGATION TOP PROGRESS BAR */
export function RouteLoader({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div
      role="progressbar"
      aria-label="Page navigation loading"
      aria-busy="true"
      className="fixed top-0 left-0 right-0 z-[80] h-[3px] bg-[#111D35]/15 pointer-events-none overflow-hidden"
    >
      <div className="h-full w-1/2 bg-gradient-to-r from-[#D6AA48] via-[#f3d485] to-[#237A5B] bc-indeterminate-bar" />
    </div>
  );
}

/* 3. PAGE & SECTION / COMPONENT / MODAL LOADERS */
export function PageLoader({
  title = 'Loading page...',
  subtitle = 'Preparing verified Babar Community records.',
  className,
}: {
  title?: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={clsx(
        'min-h-[45vh] flex flex-col items-center justify-center p-6 text-center',
        className,
      )}
    >
      <div className="rounded-2xl bg-white border border-[#e5dfd0] shadow-sm px-7 py-6 max-w-sm w-full">
        <div className="mb-3 flex justify-center">
          <BrandLogo variant="portal" priority />
        </div>
        <div className="mx-auto mb-2.5 flex items-center justify-center gap-1.5 text-[#D6AA48]">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
        <h2 className="text-base font-bold text-[#111D35]">{title}</h2>
        <p className="mt-1 text-xs text-[#475569]">{subtitle}</p>
      </div>
    </div>
  );
}

export function ComponentLoader({
  label = 'Loading section...',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={clsx(
        'rounded-xl border border-[#e5dfd0] bg-white px-4 py-6 flex items-center justify-center gap-2.5 text-sm font-medium text-[#111D35]',
        className,
      )}
    >
      <Loader2 className="h-4 w-4 animate-spin text-[#D6AA48]" />
      <span>{label}</span>
    </div>
  );
}

export function ModalLoader({
  active,
  label = 'Processing request...',
}: {
  active: boolean;
  label?: string;
}) {
  if (!active) return null;
  return (
    <div
      role="status"
      aria-busy="true"
      className="absolute inset-0 z-20 rounded-xl bg-white/85 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 p-4"
    >
      <Loader2 className="h-6 w-6 animate-spin text-[#111D35]" />
      <span className="text-xs font-semibold text-[#111D35]">{label}</span>
    </div>
  );
}

export function SearchLoader({
  active,
  label = 'Searching...',
  className,
}: {
  active: boolean;
  label?: string;
  className?: string;
}) {
  if (!active) return null;
  return (
    <span
      role="status"
      aria-live="polite"
      className={clsx(
        'inline-flex items-center gap-1.5 text-xs font-medium text-[#475569]',
        className,
      )}
    >
      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D6AA48]" />
      <span>{label}</span>
    </span>
  );
}

/* 4. REUSABLE BUTTON LOADER (Normal / Loading / Disabled / Success / Error) */
export function ButtonLoader({
  children,
  loading = false,
  status,
  loadingText = 'Processing...',
  successText = 'Completed',
  errorText,
  variant = 'primary',
  size = 'md',
  className,
  disabled,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  status?: OperationStatus;
  loadingText?: string;
  successText?: string;
  errorText?: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'gold';
  size?: 'sm' | 'md' | 'lg';
}) {
  const effectiveStatus: OperationStatus =
    status ?? (loading ? 'loading' : 'idle');

  const variants = {
    primary: 'bg-[#111D35] text-white hover:bg-[#1a2d4f] border border-[#111D35]',
    gold: 'bg-[#D6AA48] text-[#111D35] hover:bg-[#c5973b] border border-[#D6AA48] font-semibold',
    secondary: 'bg-[#237A5B] text-white hover:bg-[#1c6249] border border-[#237A5B]',
    outline: 'bg-white text-[#111D35] border border-[#d6cfc0] hover:border-[#111D35]',
    ghost: 'bg-transparent text-[#17243A] hover:bg-[#efeae0] border border-transparent',
    danger: 'bg-red-700 text-white hover:bg-red-800 border border-red-700',
  };
  const sizes = {
    sm: 'min-h-[38px] px-3.5 py-1.5 text-sm',
    md: 'min-h-[44px] px-5 py-2.5 text-sm sm:text-base',
    lg: 'min-h-[48px] px-6 py-3 text-base',
  };

  const statusStyle =
    effectiveStatus === 'success'
      ? 'bg-[#237A5B] text-white border-[#237A5B] hover:bg-[#237A5B]'
      : effectiveStatus === 'error'
        ? 'bg-red-700 text-white border-red-700 hover:bg-red-800'
        : variants[variant];

  const isDisabled = disabled || effectiveStatus === 'loading';

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={effectiveStatus === 'loading'}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer',
        statusStyle,
        sizes[size],
        className,
      )}
      {...props}
    >
      {effectiveStatus === 'loading' && (
        <>
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>{loadingText}</span>
        </>
      )}
      {effectiveStatus === 'success' && (
        <>
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successText}</span>
        </>
      )}
      {effectiveStatus === 'error' && (
        <>
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorText || children}</span>
        </>
      )}
      {effectiveStatus === 'idle' && children}
    </button>
  );
}

/* 5. PROGRESS BAR & UPLOAD / DOWNLOAD LOADER */
export function ProgressBar({
  value,
  label,
  tone = 'gold',
  className,
}: {
  value: number | null; // null = indeterminate (never fake progress)
  label?: string;
  tone?: 'gold' | 'green' | 'danger';
  className?: string;
}) {
  const isIndeterminate = value === null || Number.isNaN(value);
  const clamped = isIndeterminate ? 0 : Math.max(0, Math.min(100, Math.round(value)));
  const fillColor =
    tone === 'green'
      ? 'bg-[#237A5B]'
      : tone === 'danger'
        ? 'bg-red-600'
        : 'bg-[#D6AA48]';

  return (
    <div className={clsx('w-full', className)}>
      {label && (
        <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#111D35]">
          <span className="truncate">{label}</span>
          {!isIndeterminate && <span>{clamped}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isIndeterminate ? undefined : clamped}
        className="h-2 w-full rounded-full bg-[#e8e2d5] overflow-hidden"
      >
        {isIndeterminate ? (
          <div className={clsx('h-full w-1/2 rounded-full bc-indeterminate-bar', fillColor)} />
        ) : (
          <div
            className={clsx('h-full rounded-full transition-all duration-150', fillColor)}
            style={{ width: `${clamped}%` }}
          />
        )}
      </div>
    </div>
  );
}

export function UploadLoader({
  fileName,
  fileSize,
  progress,
  status = 'active',
  errorMessage,
  onCancel,
  className,
}: {
  fileName: string;
  fileSize?: number;
  progress: number | null;
  status?: 'active' | 'success' | 'error' | 'canceled';
  errorMessage?: string;
  onCancel?: () => void;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        'rounded-xl border p-3.5 text-xs space-y-2 transition-colors',
        status === 'success'
          ? 'border-[#237A5B]/35 bg-[#ECFDF5] text-[#14532D]'
          : status === 'error'
            ? 'border-red-300 bg-red-50 text-red-900'
            : 'border-[#e5dfd0] bg-[#F7F6F2] text-[#111D35]',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {status === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-[#237A5B] shrink-0" />
          ) : status === 'error' ? (
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          ) : (
            <UploadCloud className="h-4 w-4 text-[#D6AA48] shrink-0" />
          )}
          <span className="font-semibold truncate">{fileName}</span>
          {typeof fileSize === 'number' && fileSize > 0 && (
            <span className="text-[11px] opacity-75 shrink-0">
              ({formatFileSize(fileSize)})
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status === 'active' && typeof progress === 'number' && (
            <span className="font-bold">{progress}%</span>
          )}
          {status === 'active' && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel upload"
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {status === 'active' && (
        <ProgressBar
          value={progress}
          tone="gold"
        />
      )}
      {status === 'success' && (
        <p className="text-[11px] font-medium text-[#237A5B]">
          Upload verified & saved.
        </p>
      )}
      {status === 'error' && errorMessage && (
        <p className="text-[11px] font-medium text-red-700">{errorMessage}</p>
      )}
    </div>
  );
}

/* 6. FORM PROCESSING LOADER & INLINE FEEDBACK */
export function FormLoader({
  loading,
  loadingText = 'Submitting cleanly, please wait...',
  successMessage,
  errorMessage,
  className,
}: {
  loading: boolean;
  loadingText?: string;
  successMessage?: string | null;
  errorMessage?: string | null;
  className?: string;
}) {
  if (!loading && !successMessage && !errorMessage) return null;

  return (
    <div role="status" aria-live="polite" className={clsx('space-y-2', className)}>
      {loading && (
        <div className="rounded-xl border border-[#D6AA48]/50 bg-[#FBF6EE] px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-[#111D35]">
          <Loader2 className="h-4 w-4 animate-spin text-[#D6AA48] shrink-0" />
          <span className="flex-1">{loadingText}</span>
        </div>
      )}
      {!loading && successMessage && (
        <div className="rounded-xl border border-[#237A5B]/35 bg-[#ECFDF5] px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-[#14532D]">
          <CheckCircle2 className="h-4 w-4 text-[#237A5B] shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}
      {!loading && errorMessage && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 flex items-center gap-2.5 text-xs font-medium text-red-800">
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}

/* 7. INFINITE SCROLL / PAGINATED BATCH LOADER */
export function InfiniteScrollLoader({
  hasMore,
  isLoadingMore,
  error,
  onLoadMore,
  endText = 'You have viewed all available records.',
  className,
}: {
  hasMore: boolean;
  isLoadingMore: boolean;
  error?: string | null;
  onLoadMore: () => void;
  endText?: string;
  className?: string;
}) {
  const { ref, isVisible } = useLazyLoad<HTMLDivElement>({
    rootMargin: '220px 0px',
    triggerOnce: false,
  });

  useEffect(() => {
    if (isVisible && hasMore && !isLoadingMore && !error) {
      onLoadMore();
    }
  }, [isVisible, hasMore, isLoadingMore, error, onLoadMore]);

  return (
    <div ref={ref} className={clsx('py-6 text-center', className)}>
      {isLoadingMore && (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-2 rounded-full border border-[#e5dfd0] bg-white px-4 py-2 text-xs font-semibold text-[#111D35] shadow-xs"
        >
          <Loader2 className="h-4 w-4 animate-spin text-[#D6AA48]" />
          <span>Loading more items...</span>
        </div>
      )}

      {!isLoadingMore && error && (
        <div className="inline-flex flex-col sm:flex-row items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
          <span>{error}</span>
          <button
            type="button"
            onClick={onLoadMore}
            className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}

      {!isLoadingMore && !error && hasMore && (
        <button
          type="button"
          onClick={onLoadMore}
          className="inline-flex items-center gap-2 rounded-lg border border-[#d6cfc0] bg-white px-4 py-2 text-xs font-semibold text-[#111D35] hover:border-[#111D35] cursor-pointer"
        >
          Load More
        </button>
      )}

      {!hasMore && !isLoadingMore && !error && (
        <p className="text-xs text-[#475569]">{endText}</p>
      )}
    </div>
  );
}

/* 8. EMPTY & ERROR STATES */
export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Inbox,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[#d6cfc0] bg-white p-10 text-center">
      <Icon className="mx-auto h-10 w-10 text-[#475569] mb-3" />
      <h3 className="text-base font-semibold text-[#111D35]">{title}</h3>
      {description && (
        <p className="mt-1 text-sm text-[#475569] max-w-md mx-auto">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load this section',
  description = 'Please check your connection and try again.',
  statusCode,
  referenceId,
  onRetry,
  isOffline = false,
  className,
}: {
  title?: string;
  description?: string;
  statusCode?: number;
  referenceId?: string;
  onRetry?: () => void;
  isOffline?: boolean;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={clsx(
        'rounded-2xl border border-red-200 bg-white p-6 text-center shadow-xs',
        className,
      )}
    >
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-700">
        {isOffline ? (
          <WifiOff className="h-5 w-5" />
        ) : (
          <AlertCircle className="h-5 w-5" />
        )}
      </div>
      {statusCode && (
        <div className="mb-1 inline-block rounded-full bg-[#101D35] px-2.5 py-0.5 text-[10px] font-bold text-[#D6AA48]">
          HTTP {statusCode}
        </div>
      )}
      <h3 className="text-base font-bold text-[#111D35]">{title}</h3>
      <p className="mt-1 text-sm text-[#475569] max-w-md mx-auto">{description}</p>
      {referenceId && (
        <p className="mt-1.5 text-[11px] text-[#475569]">
          Reference ID: <code className="font-mono font-semibold text-[#101D35]">{referenceId}</code>
        </p>
      )}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#111D35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1b2e52] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

/* 9. INTELLIGENT LAZY IMAGE & LAZY SECTION */
export function LazyImage({
  src,
  alt,
  className,
  containerClassName,
  aspectClass = 'aspect-[4/3]',
  priority = false,
  sizes = '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 480px',
}: {
  src?: string | null;
  alt: string;
  className?: string;
  containerClassName?: string;
  aspectClass?: string;
  priority?: boolean;
  sizes?: string;
}) {
  const { ref, isVisible } = useLazyLoad<HTMLDivElement>({
    rootMargin: '200px 0px',
    eager: priority,
  });
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(priority);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(priority);
    }
  }, [src, isVisible, priority]);

  if (!src || failed) {
    return (
      <div
        className={clsx(
          'relative w-full overflow-hidden rounded-xl bg-gradient-to-br from-[#18294A] via-[#111D35] to-[#1f345c] border border-[#D6AA48]/35 flex flex-col items-center justify-center text-[#F7F6F2] p-3',
          aspectClass,
          containerClassName,
        )}
      >
        <ImageOff className="h-6 w-6 text-[#D6AA48] mb-1.5 shrink-0" aria-hidden="true" />
        <span className="text-[11px] font-semibold px-2 text-center line-clamp-2 max-w-full text-[#F6CA6E]">
          {alt || 'Babar Community'}
        </span>
      </div>
    );
  }

  const trimmed = src.trim();
  const bypassOptimizer =
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.includes('://localhost:') ||
    trimmed.includes('://127.0.0.1:');

  return (
    <div
      ref={ref}
      className={clsx(
        'relative w-full overflow-hidden bg-[#ebe5d8]',
        aspectClass,
        containerClassName,
      )}
    >
      {!loaded && (
        <ImageSkeleton
          aspectClass="h-full w-full"
          className="absolute inset-0 z-0 rounded-none"
        />
      )}
      {isVisible && (
        <Image
          ref={imgRef}
          src={trimmed}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          unoptimized={bypassOptimizer}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={clsx(
            'relative z-10 object-cover transition-opacity duration-200',
            className,
          )}
        />
      )}
    </div>
  );
}

export function LazySection({
  children,
  fallback,
  rootMargin = '240px 0px',
  className,
}: {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  rootMargin?: string;
  className?: string;
}) {
  const { ref, isVisible } = useLazyLoad<HTMLDivElement>({
    rootMargin,
    triggerOnce: true,
  });

  return (
    <div ref={ref} className={className}>
      {isVisible ? children : fallback || <ComponentLoader />}
    </div>
  );
}

/* 10. BACKGROUND TRANSFER & TASK FLOATING TRAY (non-blocking) */
export function BackgroundTaskIndicator({
  transfers,
  onCancel,
}: {
  transfers: ActiveLoadingTask[];
  onCancel: (id: string) => void;
}) {
  if (!transfers.length) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-50 space-y-2 pointer-events-auto"
    >
      {transfers.slice(-2).map((t) => (
        <div
          key={t.id}
          className="rounded-xl border border-[#D6AA48]/50 bg-white p-3 shadow-lg text-xs"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0 font-semibold text-[#111D35]">
              <FileText className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
              <span className="truncate">{t.fileName || t.label || 'Transferring...'}</span>
            </div>
            {t.status === 'active' && t.onCancel && (
              <button
                type="button"
                onClick={() => onCancel(t.id)}
                aria-label="Cancel transfer"
                className="p-0.5 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5 text-[#475569]" />
              </button>
            )}
          </div>
          <ProgressBar
            value={t.progress}
            tone={
              t.status === 'success'
                ? 'green'
                : t.status === 'error'
                  ? 'danger'
                  : 'gold'
            }
          />
        </div>
      ))}
    </div>
  );
}
