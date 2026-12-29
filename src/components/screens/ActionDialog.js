'use client';

import { useLayoutEffect, useRef, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea } from '@/components/ui/Field';
import { ApiError, errorMessage } from '@/lib/api/errors';

/**
 * Confirmation dialog for a workflow step, with an optional reason (a list of reasons,
 * free text, or both). Used for status changes the designs show as popups: cancel an
 * order, reject a refund, close a ticket and so on.
 *
 * `onConfirm({ reason, note })` may return a promise; the dialog shows progress, closes
 * on success with `successMessage`, and stays open with the error message on failure.
 *
 * @param {{
 *   open: boolean, onClose: () => void, title: string, description?: React.ReactNode,
 *   confirmLabel: string, tone?: 'primary' | 'danger',
 *   reasons?: string[], reasonLabel?: string,
 *   noteLabel?: string, noteRequired?: boolean, notePlaceholder?: string,
 *   onConfirm: (input: { reason: string, note: string }) => Promise<unknown> | unknown,
 *   successMessage?: string, children?: React.ReactNode, size?: 'md' | 'lg' | 'drawer',
 * }} props
 */
export function ActionDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  tone = 'primary',
  reasons,
  reasonLabel = 'Reason',
  noteLabel,
  noteRequired = false,
  notePlaceholder,
  onConfirm,
  successMessage,
  children,
  size = 'md',
}) {
  const { toast } = useToast();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // A second click can land before `busy` disables the button.
  const running = useRef(false);

  // Start clean each time it opens, and when the route is hidden.
  const reset = () => {
    setReason('');
    setNote('');
    setError(null);
    setBusy(false);
  };
  useLayoutEffect(() => () => reset(), []);

  const missingReason = reasons && !reason;
  const missingNote = noteRequired && !note.trim();

  async function confirm() {
    if (missingReason || missingNote) {
      setError(missingReason ? `Choose a ${reasonLabel.toLowerCase()}.` : `Fill in ${noteLabel?.toLowerCase() ?? 'the note'}.`);
      return;
    }
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await onConfirm({ reason, note: note.trim() });
      if (successMessage) toast({ title: successMessage, tone: 'success' });
      reset();
      onClose();
    } catch (e) {
      setError(e instanceof ApiError || !e?.message ? errorMessage(e) : e.message);
      setBusy(false);
    } finally {
      running.current = false;
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (busy) return;
        reset();
        onClose();
      }}
      title={title}
      description={description}
      size={size}
      footer={
        <>
          <Button variant="secondary" onClick={() => { reset(); onClose(); }} disabled={busy}>
            Cancel
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={confirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {children}
        {reasons && (
          <SelectField
            label={reasonLabel}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            options={[{ value: '', label: `Choose a ${reasonLabel.toLowerCase()}…`, disabled: true }, ...reasons.map((r) => ({ value: r, label: r }))]}
          />
        )}
        {noteLabel && (
          <TextArea label={noteLabel} value={note} onChange={(e) => setNote(e.target.value)} placeholder={notePlaceholder} rows={3} />
        )}
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

/**
 * Open/close state for several dialogs on one screen: `const dialogs = useDialogs();`
 * `dialogs.open('cancel')`, `dialogs.is('cancel')`, `dialogs.close()`.
 */
export function useDialogs() {
  const [current, setCurrent] = useState(null);
  useLayoutEffect(() => () => setCurrent(null), []);
  return { current, open: setCurrent, close: () => setCurrent(null), is: (name) => current === name };
}
