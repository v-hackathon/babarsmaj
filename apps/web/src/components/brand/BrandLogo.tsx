'use client';

import React from 'react';
import Image from 'next/image';
import { clsx } from 'clsx';

export const BRAND_LOGO_SRC = '/images/babar-community-logo.jpg';
export const BRAND_LOGO_ALT = 'Babar Community Platform';

export type BrandLogoVariant =
  | 'navbar'
  | 'compact'
  | 'footer'
  | 'portal'
  | 'splash'
  | 'welcome'
  | 'offline';

const VARIANT_WRAPPER: Record<BrandLogoVariant, string> = {
  navbar:
    'inline-flex items-center justify-center rounded-lg bg-white px-1 py-0.5 transition-transform',
  compact:
    'inline-flex items-center justify-center rounded-lg bg-white px-1.5 py-0.5 border border-[#D6AA48]/80 shadow-xs shrink-0',
  footer:
    'inline-flex items-center justify-center rounded-xl bg-white px-3 py-1.5 border-2 border-[#D6AA48] shadow-sm',
  portal:
    'inline-flex items-center justify-center rounded-xl bg-white px-3 py-1.5 border border-[#D6AA48]/80 shadow-xs',
  splash:
    'inline-flex items-center justify-center rounded-2xl bg-white px-4 py-2.5 border-2 border-[#D6AA48] shadow-[0_12px_40px_-10px_rgba(214,170,72,0.45)]',
  welcome:
    'inline-flex items-center justify-center rounded-2xl bg-white px-3.5 py-2 border border-[#D6AA48]/85 shadow-lg',
  offline:
    'inline-flex items-center justify-center rounded-xl bg-white px-2 py-1 border-2 border-[#D6A84B] shadow-xs shrink-0',
};

const VARIANT_IMAGE_SIZE: Record<BrandLogoVariant, string> = {
  navbar: 'h-9 sm:h-10 lg:h-11 w-auto',
  compact: 'h-7 sm:h-8 w-auto',
  footer: 'h-14 sm:h-16 w-auto',
  portal: 'h-12 sm:h-14 w-auto',
  splash: 'h-16 sm:h-20 w-auto',
  welcome: 'h-14 sm:h-16 md:h-20 w-auto',
  offline: 'h-9 sm:h-10 w-auto',
};

export function BrandLogo({
  variant = 'navbar',
  priority = false,
  className,
  imgClassName,
}: {
  variant?: BrandLogoVariant;
  priority?: boolean;
  className?: string;
  imgClassName?: string;
}) {
  const isAboveFold = priority || variant === 'navbar' || variant === 'compact';
  return (
    <span className={clsx(VARIANT_WRAPPER[variant], className)}>
      <Image
        src={BRAND_LOGO_SRC}
        alt={BRAND_LOGO_ALT}
        width={1024}
        height={682}
        sizes="(max-width: 640px) 120px, 180px"
        priority={isAboveFold}
        loading={isAboveFold ? undefined : 'eager'}
        className={clsx('object-contain block select-none', VARIANT_IMAGE_SIZE[variant], imgClassName)}
      />
    </span>
  );
}
