'use client';

import { CircleCheck, KeyRound, LinkIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { startTransition, useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { Skeleton } from '@/components/ui/States';
import { authApi } from '@/lib/api/auth';
import { errorMessage } from '@/lib/api/errors';
import { PASSWORD_MIN } from '@/lib/config';
import { spring } from '@/lib/motion';

/**
 * Target of the emailed link: {ADMIN_URL}/reset-password?token=…
 * POST /auth/password-reset/confirm { token, newPassword } → 204; all sessions end.
 */
export function ResetPasswordView() {
  const [token, setToken] = useState(undefined); // undefined = not read yet
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  // Read the token after mount (URL data is not available while prerendering), then
  // drop it from the address bar so it does not linger in history or screenshots.
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get('token');
    startTransition(() => setToken(value ?? null));
    if (value) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    const next = {};
    if (password.length < PASSWORD_MIN) next.password = `Use at least ${PASSWORD_MIN} characters.`;
    if (confirm !== password) next.confirm = 'The passwords do not match.';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      await authApi.confirmPasswordReset({ token, newPassword: password });
      setDone(true);
    } catch (err) {
      setErrors({ form: errorMessage(err), tokenProblem: err?.code === 'TOKEN_INVALID_OR_EXPIRED' });
    } finally {
      setSubmitting(false);
    }
  }

  if (token === undefined) {
    return (
      <div className="flex flex-col gap-4" role="status" aria-label="Loading">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }

  if (!token || errors.tokenProblem) {
    return (
      <div className="flex flex-col gap-5">
        <span className="grid size-14 place-items-center rounded-full bg-warning-soft text-warning">
          <LinkIcon aria-hidden className="size-7" />
        </span>
        <div>
          <h1 className="font-display text-title font-medium tracking-tight text-fg">This link does not work</h1>
          <p className="mt-2 text-caption text-muted">
            {errors.form ?? 'The reset link is missing its token.'} Reset links work once and expire after 30
            minutes.
          </p>
        </div>
        <Button href="/forgot-password" fullWidth>
          Request a new link
        </Button>
      </div>
    );
  }

  return (
    <SlidePanels index={done ? 1 : 0} panelKey={done ? 'done' : 'form'}>
      {done ? (
        <div className="flex flex-col gap-5">
          <motion.span
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            transition={spring.snappy}
            className="grid size-14 place-items-center rounded-full bg-success-soft text-success"
          >
            <CircleCheck aria-hidden className="size-7" />
          </motion.span>
          <div>
            <h1 className="font-display text-title font-medium tracking-tight text-fg">Password updated</h1>
            <p className="mt-2 text-caption text-muted">You have been signed out everywhere. Sign in with your new password.</p>
          </div>
          <Button href="/login" fullWidth>
            Sign in
          </Button>
        </div>
      ) : (
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="mb-1">
            <h1 className="font-display text-title font-medium tracking-tight text-fg">Choose a new password</h1>
            <p className="mt-1 text-caption text-muted">
              At least {PASSWORD_MIN} characters. A few unrelated words work well.
            </p>
          </div>
          {errors.form && (
            <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body">
              {errors.form}
            </p>
          )}
          <TextField
            label="New password"
            type="password"
            icon={KeyRound}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <TextField
            label="Confirm new password"
            type="password"
            icon={KeyRound}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
          />
          <Button type="submit" size="lg" fullWidth loading={submitting}>
            Save new password
          </Button>
        </form>
      )}
    </SlidePanels>
  );
}
