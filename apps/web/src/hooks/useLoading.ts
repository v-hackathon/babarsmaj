'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  createTaskId,
  LoadingCategory,
  loadingManager,
  LoadingSnapshot,
} from '@/lib/loading-manager';

const SERVER_SNAPSHOT: LoadingSnapshot = {
  tasks: [],
  activeApiCount: 0,
  activePageCount: 0,
  activeBackgroundCount: 0,
  isNavigating: false,
  transfers: [],
};

export function useLoading(): LoadingSnapshot & {
  isBusy: boolean;
  startTask: (
    label?: string,
    category?: LoadingCategory,
    customId?: string,
  ) => string;
  finishTask: (
    id: string,
    status?: 'success' | 'error' | 'canceled',
    retainMs?: number,
  ) => void;
  trackAsync: <T>(
    fn: () => Promise<T>,
    opts?: { category?: LoadingCategory; label?: string },
  ) => Promise<T>;
  cancelTransfer: (id: string) => void;
} {
  const snapshot = useSyncExternalStore(
    loadingManager.subscribe,
    loadingManager.getSnapshot,
    () => SERVER_SNAPSHOT,
  );

  const startTask = useCallback(
    (label?: string, category: LoadingCategory = 'api', customId?: string) => {
      const id = customId || createTaskId(category);
      return loadingManager.start(id, { category, label });
    },
    [],
  );

  const finishTask = useCallback(
    (
      id: string,
      status: 'success' | 'error' | 'canceled' = 'success',
      retainMs = 0,
    ) => {
      loadingManager.finish(id, status, retainMs);
    },
    [],
  );

  const trackAsync = useCallback(
    async <T>(
      fn: () => Promise<T>,
      opts?: { category?: LoadingCategory; label?: string },
    ): Promise<T> => {
      const id = createTaskId(opts?.category || 'api');
      loadingManager.start(id, {
        category: opts?.category || 'api',
        label: opts?.label,
      });
      try {
        const res = await fn();
        loadingManager.finish(id, 'success', 0);
        return res;
      } catch (err) {
        loadingManager.finish(id, 'error', 0);
        throw err;
      }
    },
    [],
  );

  const cancelTransfer = useCallback((id: string) => {
    loadingManager.cancel(id);
  }, []);

  const isBusy =
    snapshot.activeApiCount > 0 ||
    snapshot.activePageCount > 0 ||
    snapshot.isNavigating;

  return {
    ...snapshot,
    isBusy,
    startTask,
    finishTask,
    trackAsync,
    cancelTransfer,
  };
}

export type OperationStatus = 'idle' | 'loading' | 'success' | 'error';

export function useApiLoading(options?: {
  category?: LoadingCategory;
  label?: string;
  successResetMs?: number;
}) {
  const [status, setStatus] = useState<OperationStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const reset = useCallback(() => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    setStatus('idle');
    setError(null);
  }, []);

  const run = useCallback(
    async <T>(fn: () => Promise<T>): Promise<T | undefined> => {
      if (inFlightRef.current) return undefined;
      inFlightRef.current = true;
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      setStatus('loading');
      setError(null);

      const taskId = createTaskId(options?.category || 'api');
      loadingManager.start(taskId, {
        category: options?.category || 'api',
        label: options?.label,
      });

      try {
        const result = await fn();
        setStatus('success');
        loadingManager.finish(taskId, 'success', 0);
        const resetDelay = options?.successResetMs ?? 2400;
        if (resetDelay > 0) {
          resetTimerRef.current = setTimeout(() => {
            setStatus((cur) => (cur === 'success' ? 'idle' : cur));
          }, resetDelay);
        }
        return result;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Something went wrong. Please retry.';
        setError(message);
        setStatus('error');
        loadingManager.finish(taskId, 'error', 0);
        throw err;
      } finally {
        inFlightRef.current = false;
      }
    },
    [options?.category, options?.label, options?.successResetMs],
  );

  return {
    status,
    isLoading: status === 'loading',
    isSuccess: status === 'success',
    isError: status === 'error',
    error,
    run,
    reset,
  };
}

export function useLazyLoad<T extends Element = HTMLDivElement>({
  rootMargin = '180px 0px',
  threshold = 0.01,
  triggerOnce = true,
  eager = false,
}: {
  rootMargin?: string;
  threshold?: number;
  triggerOnce?: boolean;
  eager?: boolean;
} = {}) {
  const ref = useRef<T | null>(null);
  const [isVisible, setIsVisible] = useState(eager);

  useEffect(() => {
    if (eager) {
      setIsVisible(true);
      return;
    }
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            if (triggerOnce) {
              observer.unobserve(entry.target);
            }
          } else if (!triggerOnce) {
            setIsVisible(false);
          }
        }
      },
      { rootMargin, threshold },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [eager, rootMargin, threshold, triggerOnce]);

  return { ref, isVisible };
}
