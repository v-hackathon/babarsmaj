'use client';

import React from 'react';
import { clsx } from 'clsx';

export function Skeleton({
  className,
  shimmer = true,
}: {
  className?: string;
  shimmer?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'rounded-lg bg-[#ebe5d8]',
        shimmer && 'bc-shimmer',
        className,
      )}
    />
  );
}

export function ImageSkeleton({
  aspectClass = 'aspect-[4/3]',
  className,
}: {
  aspectClass?: string;
  className?: string;
}) {
  return (
    <Skeleton
      className={clsx('w-full rounded-xl', aspectClass, className)}
    />
  );
}

export function CardSkeleton({
  hasImage = true,
  hasButton = true,
  lines = 2,
  className,
}: {
  hasImage?: boolean;
  hasButton?: boolean;
  lines?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'rounded-2xl bg-white border border-[#e5dfd0] p-4 space-y-3.5 shadow-xs',
        className,
      )}
    >
      {hasImage && <ImageSkeleton aspectClass="aspect-[16/10]" />}
      <div className="space-y-2">
        <Skeleton className="h-5 w-3/4 rounded-md" />
        {Array.from({ length: lines }).map((_, idx) => (
          <Skeleton
            key={idx}
            className={clsx('h-3.5 rounded-md', idx === lines - 1 ? 'w-2/3' : 'w-full')}
          />
        ))}
      </div>
      {hasButton && <Skeleton className="h-10 w-32 rounded-lg" />}
    </div>
  );
}

export function ProfileSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'rounded-2xl bg-white border border-[#e5dfd0] p-5 space-y-4 shadow-xs',
        className,
      )}
    >
      <div className="flex items-center gap-3.5">
        <Skeleton className="h-14 w-14 rounded-full shrink-0" />
        <div className="flex-1 min-w-0 space-y-2">
          <Skeleton className="h-4 w-40 max-w-full rounded-md" />
          <Skeleton className="h-3 w-28 rounded-md" />
        </div>
      </div>
      <div className="space-y-2 pt-1 border-t border-[#f1ecdf]">
        <Skeleton className="h-3.5 w-4/5 rounded-md" />
        <Skeleton className="h-3.5 w-3/5 rounded-md" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
    </div>
  );
}

export function TableSkeleton({
  rows = 6,
  cols = 5,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading table data"
      className={clsx(
        'rounded-2xl bg-white border border-[#e5dfd0] overflow-hidden shadow-xs',
        className,
      )}
    >
      <div className="bg-[#111D35]/5 px-4 py-3 border-b border-[#e5dfd0] grid gap-3"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cols }).map((_, idx) => (
          <Skeleton key={idx} className="h-3.5 w-4/5 rounded" />
        ))}
      </div>
      <div className="divide-y divide-[#f1ecdf]">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className="px-4 py-3.5 grid gap-3 items-center"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }).map((_, cIdx) => (
              <Skeleton
                key={cIdx}
                className={clsx(
                  'h-4 rounded',
                  cIdx === 0 ? 'w-11/12' : cIdx === cols - 1 ? 'w-20 ml-auto' : 'w-3/4',
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading dashboard metrics"
      className={clsx('space-y-6', className)}
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl bg-white border border-[#e5dfd0] p-4 space-y-2.5 shadow-xs"
          >
            <Skeleton className="h-3.5 w-24 rounded" />
            <Skeleton className="h-8 w-20 rounded-md" />
            <Skeleton className="h-3 w-32 rounded" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white border border-[#e5dfd0] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-44 rounded" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
          <div className="h-52 flex items-end gap-3 pt-4">
            {[45, 72, 58, 88, 65, 92, 74, 60].map((h, i) => (
              <Skeleton
                key={i}
                className="flex-1 rounded-t-md"
                shimmer
              />
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#e5dfd0] p-5 space-y-3.5">
          <Skeleton className="h-5 w-36 rounded" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-full shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-4/5 rounded" />
                <Skeleton className="h-3 w-1/2 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function GallerySkeleton({
  count = 6,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading gallery media"
      className={clsx('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5', className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-white border border-[#e5dfd0] overflow-hidden shadow-xs"
        >
          <ImageSkeleton aspectClass="aspect-[4/3]" className="rounded-none" />
          <div className="p-4 space-y-2">
            <Skeleton className="h-4 w-3/4 rounded" />
            <Skeleton className="h-3 w-1/2 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MatrimonialCardSkeleton({
  count = 6,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading matrimonial profiles"
      className={clsx('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5', className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-white border border-[#e5dfd0] overflow-hidden shadow-xs flex flex-col"
        >
          <ImageSkeleton aspectClass="aspect-[4/4]" className="rounded-none" />
          <div className="p-4 space-y-2.5 flex-1">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-5 w-36 rounded" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-3.5 w-28 rounded" />
            <Skeleton className="h-3.5 w-4/5 rounded" />
            <Skeleton className="h-3.5 w-2/3 rounded" />
            <div className="pt-2 flex gap-2">
              <Skeleton className="h-10 flex-1 rounded-lg" />
              <Skeleton className="h-10 w-24 rounded-lg" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function JobCardSkeleton({
  count = 4,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading job opportunities"
      className={clsx('space-y-4', className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-white border border-[#e5dfd0] p-5 shadow-xs space-y-3"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Skeleton className="h-12 w-12 rounded-xl shrink-0" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-5 w-60 max-w-full rounded" />
                <Skeleton className="h-3.5 w-40 rounded" />
              </div>
            </div>
            <Skeleton className="h-6 w-20 rounded-full shrink-0" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-5/6 rounded" />
          <div className="pt-1 flex justify-end gap-2">
            <Skeleton className="h-10 w-28 rounded-lg" />
            <Skeleton className="h-10 w-28 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EventCardSkeleton({
  count = 4,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading community events"
      className={clsx('grid grid-cols-1 md:grid-cols-2 gap-5', className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-white border border-[#e5dfd0] overflow-hidden shadow-xs p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-4 w-28 rounded" />
          </div>
          <Skeleton className="h-5 w-4/5 rounded" />
          <Skeleton className="h-3.5 w-full rounded" />
          <Skeleton className="h-3.5 w-2/3 rounded" />
          <div className="pt-2 flex items-center justify-between">
            <Skeleton className="h-4 w-32 rounded" />
            <Skeleton className="h-10 w-32 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
