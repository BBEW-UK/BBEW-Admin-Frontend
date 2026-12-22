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
 * Target of the staff invitation email: {ADMIN_URL}/accept-invitation?token=…
 * POST /auth/invitations/accept { token, password } → 204. It sets the first password
 * (and verifies the email) but does not sign in, so the next step is the sign-in page.
 * Links are single use and expire after 72 hours.
 */
export function AcceptInvitationView() {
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
      await authApi.acceptInvitation({ token, password });
      setDone(true);
    } catch (err) {
      if (err?.code === 'PASSWORD_POLICY_VIOLATION') setErrors({ password: errorMessage(err) });
      else setErrors({ form: errorMessage(err), tokenProblem: err?.code === 'TOKEN_INVALID_OR_EXPIRED' });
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
          <h1 className="font-display text-title font-medium tracking-tight text-fg">This invitation link does not work</h1>
          <p className="mt-2 text-caption text-muted">
            {errors.tokenProblem ? 'It has been used already or has expired.' : 'The link is missing its token.'}{' '}
            Invitation links work once and expire after 72 hours. Ask the person who invited you to send it again.
          </p>
        </div>
        <Button href="/login" variant="secondary" fullWidth>
          Go to sign in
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
            <h1 className="font-display text-title font-medium tracking-tight text-fg">You&rsquo;re all set</h1>
            <p className="mt-2 text-caption text-muted">Your password is saved. Sign in with your work email to continue.</p>
          </div>
          <Button href="/login" fullWidth>
            Sign in
          </Button>
        </div>
      ) : (
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="mb-1">
            <h1 className="font-display text-title font-medium tracking-tight text-fg">Welcome to BBEW Admin</h1>
            <p className="mt-1 text-caption text-muted">
              Choose a password to finish setting up your account. At least {PASSWORD_MIN} characters; a few unrelated
              words work well.
            </p>
          </div>
          {errors.form && (
            <p role="alert" className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body">
              {errors.form}
            </p>
          )}
          <TextField
            label="Password"
            type="password"
            icon={KeyRound}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <TextField
            label="Confirm password"
            type="password"
            icon={KeyRound}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
          />
          <Button type="submit" size="lg" fullWidth loading={submitting}>
            Set password
          </Button>
        </form>
      )}
    </SlidePanels>
  );
}
