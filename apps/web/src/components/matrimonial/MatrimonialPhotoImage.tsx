'use client';

import React, { useEffect, useState } from 'react';
import { ImageOff, Lock } from 'lucide-react';
import { clsx } from 'clsx';

export function profileStatusTone(status: string): 'green' | 'red' | 'gold' | 'slate' {
  if (status === 'APPROVED') return 'green';
  if (status === 'REJECTED' || status === 'SUSPENDED' || status === 'DELETED') return 'red';
  if (status === 'DEACTIVATED') return 'slate';
  return 'gold';
}

export function MatrimonialPhotoImage({
  src,
  alt,
  fallbackText,
  protectedLabel,
  className,
  containerClassName,
  onClick,
}: {
  src?: string | null;
  alt: string;
  fallbackText?: string;
  protectedLabel?: string;
  className?: string;
  containerClassName?: string;
  onClick?: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        onClick={onClick}
        className={clsx(
          'flex flex-col items-center justify-center bg-[#101D35] text-[#D6A84B] select-none',
          containerClassName,
          onClick && 'cursor-pointer',
        )}
      >
        {fallbackText ? (
          <div className="text-2xl font-bold tracking-wider">
            {fallbackText.slice(0, 2).toUpperCase()}
          </div>
        ) : (
          <ImageOff className="h-6 w-6 opacity-75" />
        )}
        {protectedLabel && (
          <div className="text-[11px] text-slate-300 flex items-center justify-center gap-1 mt-1 px-2 text-center">
            <Lock className="h-3 w-3 shrink-0" /> {protectedLabel}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className={clsx(
        'relative overflow-hidden bg-[#efeae0]',
        containerClassName,
        onClick && 'cursor-pointer',
      )}
    >
      {!loaded && (
        <div className="absolute inset-0 bc-shimmer" aria-hidden="true" />
      )}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={clsx(
          'transition-opacity duration-200',
          loaded ? 'opacity-100' : 'opacity-0',
          className,
        )}
      />
    </div>
  );
}
