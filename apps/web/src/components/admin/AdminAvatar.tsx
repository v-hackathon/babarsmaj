'use client';

import React, { useState } from 'react';

const SIZE_CLASSES = {
  sm: 'h-12 w-12',
  md: 'h-16 w-16',
  lg: 'h-24 w-24',
  xl: 'h-28 w-28',
} as const;

export function AdminAvatar({
  fullName,
  photoUrl,
  size = 'md',
  className = '',
}: {
  fullName: string;
  photoUrl?: string | null;
  size?: keyof typeof SIZE_CLASSES;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const dim = SIZE_CLASSES[size];

  if (photoUrl && failedUrl !== photoUrl) {
    return (
      <img
        key={photoUrl}
        src={photoUrl}
        alt={fullName}
        loading="lazy"
        onError={() => setFailedUrl(photoUrl)}
        className={`${dim} rounded-2xl object-cover border-2 border-[#D6AA48] shrink-0 bg-white shadow-sm ${className}`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-2xl bg-[#101D35] border-2 border-[#D6AA48] flex items-center justify-center shrink-0 overflow-hidden shadow-sm ${className}`}
      aria-label={`${fullName} profile fallback avatar`}
    >
      <svg viewBox="0 0 64 64" className="h-[72%] w-[72%] text-[#D6AA48]" fill="none">
        <circle cx="32" cy="23" r="11" fill="currentColor" opacity="0.92" />
        <path
          d="M14 54c1.5-10 9-16 18-16s16.5 6 18 16"
          fill="currentColor"
          opacity="0.86"
        />
      </svg>
    </div>
  );
}
