'use client';

import { CircleAlert, CircleCheck, Info, TriangleAlert, Undo2, X } from 'lucide-react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { spring } from '@/lib/motion';

/**
 * App-wide toasts, including the "animated undo" pattern for deletes.
 *
 *   const { toast, undoable } = useToast();
 *   toast({ title: 'Saved', tone: 'success' });
 *   undoable({
 *     title: 'Product deleted',
 *     onUndo: () => restoreLocally(),          // put the item back in the UI
 *     onCommit: () => api.remove(id),          // runs when the undo window ends
 *   });
 *
 * The item disappears immediately (optimistic), the toast shows a draining countdown
 * bar, hovering/focusing pauses it, and the real API call only happens once the window
 * closes. If the call fails, onUndo restores the item and an error toast explains why.
 * Pending commits are flushed when the tab is closed. Lives at the root so navigating
 * away (or Activity hiding the page) never loses a pending delete.
 * See docs/animations.md#animated-undo.
 */

const ToastContext = createContext(null);
const DEFAULT_DURATION = 3500;
const UNDO_DURATION = 6000;
const MAX_VISIBLE = 3;

let nextId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const pending = useRef(new Map()); // id → { onCommit, onUndo }

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(({ title, description, tone = 'info', duration = DEFAULT_DURATION }) => {
    const id = ++nextId;
    setToasts((list) => [...list, { id, kind: 'message', title, description, tone, duration }].slice(-MAX_VISIBLE));
    return id;
  }, []);

  const commit = useCallback(
    async (id) => {
      const entry = pending.current.get(id);
      pending.current.delete(id);
      dismiss(id);
      if (!entry) return;
      try {
        await entry.onCommit?.();
      } catch (error) {
        entry.onUndo?.();
        toast({ title: 'Could not complete that', description: errorMessage(error), tone: 'danger', duration: 5000 });
      }
    },
    [dismiss, toast],
  );

  const undo = useCallback(
    (id) => {
      const entry = pending.current.get(id);
      pending.current.delete(id);
      dismiss(id);
      entry?.onUndo?.();
    },
    [dismiss],
  );

  const undoable = useCallback(({ title, description, onCommit, onUndo, duration = UNDO_DURATION }) => {
    const id = ++nextId;
    pending.current.set(id, { onCommit, onUndo });
    setToasts((list) => {
      const next = [...list, { id, kind: 'undo', title, description, tone: 'neutral', duration }];
      return next.slice(-MAX_VISIBLE);
    });
    return id;
  }, []);

  // A toast pushed out of the visible stack still commits.
  useEffect(() => {
    const visible = new Set(toasts.map((t) => t.id));
    for (const id of pending.current.keys()) {
      if (!visible.has(id)) commit(id);
    }
  }, [toasts, commit]);

  // Closing the tab commits pending actions (best effort, fire-and-forget).
  useEffect(() => {
    function flush() {
      for (const [id, entry] of pending.current) {
        pending.current.delete(id);
        entry.onCommit?.();
      }
    }
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  const value = useMemo(() => ({ toast, undoable, dismiss }), [toast, undoable, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 z-60 flex flex-col items-center gap-2 px-3 lg:inset-x-auto lg:right-6 lg:items-end"
        style={{ bottom: 'calc(var(--toast-offset, 0px) + env(safe-area-inset-bottom) + 12px)' }}
      >
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <ToastItem
              key={t.id}
              toast={t}
              onTimeout={() => (t.kind === 'undo' ? commit(t.id) : dismiss(t.id))}
              onUndo={() => undo(t.id)}
              onClose={() => (t.kind === 'undo' ? commit(t.id) : dismiss(t.id))}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

const TONE_ICON = {
  info: { Icon: Info, className: 'text-info' },
  success: { Icon: CircleCheck, className: 'text-success' },
  danger: { Icon: CircleAlert, className: 'text-danger' },
  warning: { Icon: TriangleAlert, className: 'text-warning' },
  neutral: { Icon: Info, className: 'text-muted' },
};

function ToastItem({ toast, onTimeout, onUndo, onClose }) {
  const reduceMotion = useReducedMotion();
  const bar = useAnimationControls();
  const remaining = useRef(toast.duration);
  const startedAt = useRef(0);
  const timer = useRef(null);
  const onTimeoutRef = useRef(onTimeout);

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  });

  const start = useCallback(() => {
    if (timer.current) return; // already running
    startedAt.current = performance.now();
    timer.current = setTimeout(() => onTimeoutRef.current(), remaining.current);
    bar.start({ scaleX: 0, transition: { duration: remaining.current / 1000, ease: 'linear' } });
  }, [bar]);

  const pause = useCallback(() => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    remaining.current = Math.max(0, remaining.current - (performance.now() - startedAt.current));
    bar.stop();
  }, [bar]);

  useEffect(() => {
    bar.set({ scaleX: 1 });
    start();
    return () => {
      clearTimeout(timer.current);
      timer.current = null;
    };
  }, [bar, start]);

  const { Icon, className: iconClass } = TONE_ICON[toast.tone] ?? TONE_ICON.info;
  const isUndo = toast.kind === 'undo';

  return (
    <motion.div
      role={toast.tone === 'danger' ? 'alert' : 'status'}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 80, transition: { duration: 0.2 } }}
      transition={spring.snappy}
      onPointerEnter={pause}
      onPointerLeave={start}
      onFocus={pause}
      onBlur={start}
      className="pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-xl border border-border bg-surface shadow-pop"
    >
      <div className="flex items-center gap-3 py-3 pr-2 pl-4">
        {isUndo ? (
          <motion.span
            initial={{ rotate: -120, opacity: 0 }}
            animate={{ rotate: 0, opacity: 1 }}
            transition={spring.snappy}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-fg"
          >
            <Undo2 aria-hidden className="size-4" />
          </motion.span>
        ) : (
          <Icon aria-hidden className={cn('size-5 shrink-0', iconClass)} />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-semibold text-fg">{toast.title}</p>
          {toast.description && <p className="text-meta text-muted">{toast.description}</p>}
        </div>
        {isUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="h-9 rounded-md px-3 text-body font-semibold text-primary-ink hover:bg-primary-soft transition-[transform,background-color] duration-100 ease-out active:scale-[0.96]"
          >
            Undo
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss"
          className="grid size-9 place-items-center rounded-md text-muted hover:bg-surface-2"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <motion.div
        aria-hidden
        animate={bar}
        style={{ originX: 0 }}
        className={cn('absolute inset-x-0 bottom-0 h-[3px]', isUndo ? 'bg-primary' : 'bg-border-strong')}
      />
    </motion.div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
