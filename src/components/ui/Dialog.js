'use client';

import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

import { useIsDesktop } from '@/lib/hooks/useMediaQuery';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { duration, spring } from '@/lib/motion';

const noopSubscribe = () => () => {};

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog. Mobile: bottom sheet that slides up and can be dragged down to close.
 * Desktop: centred panel. Escape closes, focus is trapped and restored, the page behind
 * does not scroll.
 *
 * Closes itself when its route is hidden by Next's <Activity> (cacheComponents), so
 * returning to a page never shows a stale dialog.
 *
 * size: 'md' (default, 512px on desktop) or 'lg' (672px) for detail panels and forms
 * with tables of options. 'drawer' (560px) and 'drawer-lg' (680px) slide in from the
 * right edge on desktop, full height, like the designs' side drawers; on phones they are
 * bottom sheets like the others.
 */
const SIZES = {
  md: 'lg:max-w-lg',
  lg: 'lg:max-w-2xl',
  drawer: 'lg:h-full lg:max-h-none lg:max-w-[560px]',
  'drawer-lg': 'lg:h-full lg:max-h-none lg:max-w-[680px]',
};

export function Dialog({ open, onClose, title, description, children, footer, dismissible = true, size = 'md' }) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef(null);
  const isDesktop = useIsDesktop();
  const reduceMotion = useReducedMotion();
  const onCloseRef = useRef(onClose);
  const openRef = useRef(open);
  const connectedRef = useRef(false);
  // false during SSR/prerender and hydration, true in the browser afterwards.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  useEffect(() => {
    onCloseRef.current = onClose;
    openRef.current = open;
  });

  // Route hidden by Activity (or unmounted): close. In development, Strict Mode also runs
  // this cleanup once straight after mount and re-runs the effect at once, so wait a
  // microtask and close only if the effect did not come back. Otherwise dialogs that are
  // mounted already open would close as soon as they appear. A dialog that was not open has
  // nothing to close: when a changed `key` replaces it, closing would shut its replacement.
  useLayoutEffect(() => {
    connectedRef.current = true;
    return () => {
      connectedRef.current = false;
      queueMicrotask(() => {
        if (!connectedRef.current && openRef.current) onCloseRef.current?.();
      });
    };
  }, []);

  useScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement;

    const frame = requestAnimationFrame(() => {
      const first = panelRef.current?.querySelector('[data-autofocus]') ?? panelRef.current?.querySelector(FOCUSABLE);
      (first ?? panelRef.current)?.focus();
    });

    function onKeyDown(event) {
      if (event.key === 'Escape' && dismissible) {
        event.stopPropagation();
        onCloseRef.current?.();
      }
      if (event.key === 'Tab' && panelRef.current) {
        const items = [...panelRef.current.querySelectorAll(FOCUSABLE)];
        if (items.length === 0) return;
        const first = items[0];
        const last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, dismissible]);

  if (!mounted) return null;

  const sheet = !isDesktop;
  const drawer = isDesktop && size.startsWith('drawer');
  const panelMotion = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : sheet
      ? { initial: { y: '100%' }, animate: { y: 0 }, exit: { y: '100%' } }
      : drawer
        ? { initial: { x: '100%' }, animate: { x: 0 }, exit: { x: '100%' } }
        : { initial: { opacity: 0, scale: 0.96, y: 8 }, animate: { opacity: 1, scale: 1, y: 0 }, exit: { opacity: 0, scale: 0.96, y: 8 } };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={`fixed inset-0 z-50 flex items-end justify-center ${drawer ? 'lg:items-stretch lg:justify-end' : 'lg:items-center lg:p-6'}`}>
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.base }}
            onClick={() => dismissible && onClose?.()}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            tabIndex={-1}
            {...panelMotion}
            transition={spring.sheet}
            drag={sheet && dismissible && !reduceMotion ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) onClose?.();
            }}
            className={`relative flex max-h-[90dvh] w-full flex-col rounded-t-2xl border border-border bg-surface shadow-modal outline-none ${drawer ? 'lg:rounded-none lg:rounded-l-2xl' : 'lg:rounded-2xl'} ${SIZES[size] ?? SIZES.md}`}
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {sheet && <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-surface-3" />}
            <div className="flex items-start gap-3 px-5 pt-4 pb-2">
              <div className="flex-1">
                <h2 id={titleId} className="text-section text-fg">
                  {title}
                </h2>
                {description && (
                  <p id={descriptionId} className="mt-1 text-caption text-muted">
                    {description}
                  </p>
                )}
              </div>
              {dismissible && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="-mr-2 grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2"
                >
                  <X aria-hidden className="size-5" />
                </button>
              )}
            </div>
            {/* Scrolls without a visible scrollbar (owner's choice). */}
            <div className="scrollbar-none flex-1 overflow-y-auto overscroll-contain px-5 py-2">{children}</div>
            {footer && (
              <div className="flex flex-col-reverse gap-2 px-5 pt-3 pb-5 sm:flex-row sm:justify-end">{footer}</div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
