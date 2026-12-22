'use client';

import { ArrowLeft, Mail, MailCheck, Send } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { authApi } from '@/lib/api/auth';
import { errorMessage } from '@/lib/api/errors';
import { spring } from '@/lib/motion';

/**
 * POST /auth/password-reset/request with realm "admin". The API always answers 202
 * whether or not the email exists, so the confirmation is deliberately neutral.
 */
export function ForgotPasswordView() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function onSubmit(event) {
    event.preventDefault();
    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await authApi.requestPasswordReset({ email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SlidePanels index={sent ? 1 : 0} panelKey={sent ? 'sent' : 'form'}>
      {sent ? (
        <div className="flex flex-col gap-5">
          <motion.span
            initial={{ scale: 0.5, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={spring.snappy}
            className="grid size-14 place-items-center rounded-full bg-success-soft text-success"
          >
            <MailCheck aria-hidden className="size-7" />
          </motion.span>
          <div>
            <h1 className="font-display text-title font-medium tracking-tight text-fg">Check your inbox</h1>
            <p className="mt-2 text-caption text-muted">
              If <strong className="text-fg">{email.trim()}</strong> belongs to a staff account, we have sent a
              link to reset the password. It works once and expires after 30 minutes.
            </p>
          </div>
          <Button href="/login" variant="secondary" icon={ArrowLeft} fullWidth>
            Back to sign in
          </Button>
          <button type="button" onClick={() => setSent(false)} className="text-body font-medium text-primary-ink hover:underline">
            Use a different email
          </button>
        </div>
      ) : (
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
          <div>
            <h1 className="font-display text-title font-medium tracking-tight text-fg">Reset your password</h1>
            <p className="mt-1 text-caption text-muted">We will email you a link to choose a new one.</p>
          </div>
          <TextField
            label="Email"
            type="email"
            icon={Mail}
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
          <Button type="submit" size="lg" fullWidth loading={submitting} iconRight={Send}>
            Send reset link
          </Button>
          <Link href="/login" className="text-center text-body font-medium text-primary-ink hover:underline">
            Back to sign in
          </Link>
        </form>
      )}
    </SlidePanels>
  );
}
