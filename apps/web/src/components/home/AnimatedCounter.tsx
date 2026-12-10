'use client';

import React, { useEffect, useState } from 'react';
import { useLazyLoad } from '@/hooks/useLoading';

export function AnimatedCounter({ value }: { value: number }) {
  const { ref, isVisible } = useLazyLoad<HTMLSpanElement>({
    rootMargin: '80px 0px',
    triggerOnce: true,
  });
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!isVisible) return;
    if (value <= 0) {
      setDisplay(0);
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      setDisplay(value);
      return;
    }

    let frame = 0;
    const duration = 680;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) {
        frame = window.requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    frame = window.requestAnimationFrame(tick);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [isVisible, value]);

  return (
    <span ref={ref} className="tabular-nums">
      {display.toLocaleString('en-IN')}
    </span>
  );
}
