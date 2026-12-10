import type { ReactNode } from 'react';
import { cn } from '@/components/ui/primitives';
import {
  CommunityVisualCategory,
  CommunityVisualFrame,
} from '@/components/media/CommunityVisualFrame';

export interface HeroBannerProps {
  eyebrow?: ReactNode;
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  aside?: ReactNode;
  visual?: {
    imageUrl?: string | null;
    alt: string;
    category?: CommunityVisualCategory;
    caption?: string;
  };
  tone?: 'navy' | 'light';
  className?: string;
}

/**
 * Shared high-contrast hero section banner supporting dark navy and light surfaces,
 * optional visual showcase frame, and consistent Babar Samaj Royal Gold border accents.
 */
export function HeroBanner({
  eyebrow,
  icon,
  title,
  subtitle,
  description,
  actions,
  aside,
  visual,
  tone = 'navy',
  className,
}: HeroBannerProps) {
  const isNavy = tone === 'navy';
  const hasRightPanel = Boolean(aside || visual);

  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-2xl border p-6 sm:p-8 lg:p-10 shadow-sm',
        isNavy
          ? 'bg-[#101E38] border-[#1f3154] border-b-4 border-b-[#D6AD4B] text-white'
          : 'bg-white border-[#e5dfd0] border-b-4 border-b-[#D6AD4B] text-[#17243A]',
        className,
      )}
    >
      {isNavy && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(214,173,75,0.12),transparent_60%)] pointer-events-none"
        />
      )}

      <div
        className={cn(
          'relative z-10',
          hasRightPanel ? 'grid gap-6 lg:grid-cols-12 lg:items-center' : '',
        )}
      >
        <div className={cn(hasRightPanel ? 'lg:col-span-7' : 'max-w-3xl', 'space-y-3')}>
          {eyebrow ? (
            <div
              className={cn(
                'inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]',
                isNavy ? 'text-[#F6CA6E]' : 'text-[#8F6510]',
              )}
            >
              {eyebrow}
            </div>
          ) : null}

          <h1
            className={cn(
              'text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight flex items-start sm:items-center gap-3',
              isNavy ? 'text-white' : 'text-[#101E38]',
            )}
          >
            {icon ? <span className="shrink-0 mt-1 sm:mt-0">{icon}</span> : null}
            <span>{title}</span>
          </h1>

          {subtitle ? (
            <p
              className={cn(
                'text-sm sm:text-base font-medium leading-snug',
                isNavy ? 'text-[#F6CA6E]' : 'text-[#23785B]',
              )}
            >
              {subtitle}
            </p>
          ) : null}

          {description ? (
            <div
              className={cn(
                'text-sm sm:text-base leading-relaxed',
                isNavy ? 'text-slate-200' : 'text-[#475569]',
              )}
            >
              {description}
            </div>
          ) : null}

          {actions ? <div className="pt-2 flex flex-wrap items-center gap-3">{actions}</div> : null}
        </div>

        {aside ? (
          <div className="lg:col-span-5 shrink-0">{aside}</div>
        ) : visual ? (
          <div className="lg:col-span-5">
            <CommunityVisualFrame
              imageUrl={visual.imageUrl}
              alt={visual.alt}
              category={visual.category}
              caption={visual.caption}
              aspectClass="aspect-[16/10]"
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
