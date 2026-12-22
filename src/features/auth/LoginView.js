'use client';

import { Lock, LogIn, Mail } from 'lucide-react';
import { AnimatePresence, motion, useAnimationControls } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { IS_MOCK } from '@/lib/config';
import { duration } from '@/lib/motion';

/** Only same-app relative paths, never "//evil.com" or absolute URLs (open redirect). */
export function safeNextPath(raw) {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/dashboard';
  return raw;
}

function readNext() {
  return safeNextPath(new URLSearchParams(window.location.search).get('next'));
}

export function LoginView() {
  const { status, login, bootError } = useAuth();
  const router = useRouter();
  const shake = useAnimationControls();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fields, setFields] = useState({});

  // Already signed in (e.g. opened /login in a new tab): go straight in.
  useEffect(() => {
    if (status === 'authenticated') router.replace(readNext());
  }, [status, router]);

  async function onSubmit(event) {
    event.preventDefault();
    const local = {};
    if (!email.trim()) local.email = 'Enter your email address.';
    if (!password) local.password = 'Enter your password.';
    setFields(local);
    if (Object.keys(local).length) return;

    setSubmitting(true);
    setError(null);
    try {
      await login({ email: email.trim(), password });
      // The effect above redirects once status flips to authenticated.
    } catch (err) {
      setFields(fieldErrors(err));
      setError(err);
      setPassword('');
      shake.start({ x: [0, -8, 8, -6, 6, -3, 0], transition: { duration: 0.4 } });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.div animate={shake} className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-title font-medium tracking-tight text-fg">Sign in</h1>
        <p className="mt-1 text-caption text-muted">Use your BBEW staff account.</p>
      </div>

      <AnimatePresence initial={false}>
        {(error || bootError) && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: duration.base }}
            className="overflow-hidden"
          >
            <p className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
              {errorMessage(error ?? bootError)}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField
          label="Email"
          type="email"
          icon={Mail}
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fields.email}
          data-autofocus
        />
        <TextField
          label="Password"
          type="password"
          icon={Lock}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fields.password}
        />
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-body font-medium text-primary-ink hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" fullWidth loading={submitting} iconRight={LogIn}>
          Sign in
        </Button>
      </form>

      {IS_MOCK && (
        <p className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-meta text-fg">
          <strong>Mock mode.</strong> Any email with a password of 10+ characters signs in. Use the
          password <code className="font-mono">wrong-password</code> to see the error state.
        </p>
      )}
    </motion.div>
  );
}
