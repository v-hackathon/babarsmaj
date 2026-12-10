export type LoadingCategory =
  | 'api'
  | 'page'
  | 'navigation'
  | 'upload'
  | 'download'
  | 'background';

export interface ActiveLoadingTask {
  id: string;
  category: LoadingCategory;
  label?: string;
  startedAt: number;
  progress: number | null; // null = indeterminate (never fake %)
  fileName?: string;
  fileSize?: number;
  status: 'active' | 'success' | 'error' | 'canceled';
  onCancel?: () => void;
}

export interface LoadingSnapshot {
  tasks: ActiveLoadingTask[];
  activeApiCount: number;
  activePageCount: number;
  activeBackgroundCount: number;
  isNavigating: boolean;
  transfers: ActiveLoadingTask[];
}

class LoadingManager {
  private tasks = new Map<string, ActiveLoadingTask>();
  private listeners = new Set<() => void>();
  private snapshot: LoadingSnapshot = {
    tasks: [],
    activeApiCount: 0,
    activePageCount: 0,
    activeBackgroundCount: 0,
    isNavigating: false,
    transfers: [],
  };
  private cleanupTimers = new Map<string, ReturnType<typeof setTimeout>>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): LoadingSnapshot => this.snapshot;

  private recompute() {
    const all = Array.from(this.tasks.values());
    let activeApiCount = 0;
    let activePageCount = 0;
    let activeBackgroundCount = 0;
    let isNavigating = false;
    const transfers: ActiveLoadingTask[] = [];

    for (const t of all) {
      if (t.category === 'upload' || t.category === 'download') {
        transfers.push(t);
      }
      if (t.status !== 'active') continue;
      if (t.category === 'api') activeApiCount++;
      else if (t.category === 'page') activePageCount++;
      else if (t.category === 'navigation') isNavigating = true;
      else if (t.category === 'background') activeBackgroundCount++;
    }

    this.snapshot = {
      tasks: all,
      activeApiCount,
      activePageCount,
      activeBackgroundCount,
      isNavigating,
      transfers,
    };

    for (const fn of this.listeners) {
      fn();
    }
  }

  start(
    id: string,
    opts: {
      category?: LoadingCategory;
      label?: string;
      progress?: number | null;
      fileName?: string;
      fileSize?: number;
      onCancel?: () => void;
    } = {},
  ): string {
    const existingTimer = this.cleanupTimers.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.cleanupTimers.delete(id);
    }

    this.tasks.set(id, {
      id,
      category: opts.category || 'api',
      label: opts.label,
      startedAt: Date.now(),
      progress: opts.progress ?? null,
      fileName: opts.fileName,
      fileSize: opts.fileSize,
      status: 'active',
      onCancel: opts.onCancel,
    });
    this.recompute();
    return id;
  }

  updateProgress(id: string, progress: number | null, label?: string) {
    const current = this.tasks.get(id);
    if (!current) return;
    this.tasks.set(id, {
      ...current,
      progress:
        typeof progress === 'number'
          ? Math.max(0, Math.min(100, Math.round(progress)))
          : null,
      ...(label !== undefined ? { label } : {}),
    });
    this.recompute();
  }

  finish(
    id: string,
    status: 'success' | 'error' | 'canceled' = 'success',
    retainMs = 0,
  ) {
    const current = this.tasks.get(id);
    if (!current) return;

    if (retainMs <= 0) {
      this.tasks.delete(id);
      this.recompute();
      return;
    }

    this.tasks.set(id, {
      ...current,
      status,
      progress: status === 'success' ? 100 : current.progress,
      onCancel: undefined,
    });
    this.recompute();

    const timer = setTimeout(() => {
      this.tasks.delete(id);
      this.cleanupTimers.delete(id);
      this.recompute();
    }, retainMs);
    this.cleanupTimers.set(id, timer);
  }

  remove(id: string) {
    const existingTimer = this.cleanupTimers.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.cleanupTimers.delete(id);
    }
    if (this.tasks.delete(id)) {
      this.recompute();
    }
  }

  cancel(id: string) {
    const current = this.tasks.get(id);
    if (current?.onCancel) {
      try {
        current.onCancel();
      } catch {
        // Ignore abort cleanup error
      }
    }
    this.finish(id, 'canceled', 2200);
  }
}

export const loadingManager = new LoadingManager();

export function createTaskId(prefix = 'task'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
