'use client';

import { MotionConfig } from 'motion/react';

import { ToastProvider } from '@/components/feedback/ToastProvider';
import { AuthProvider } from '@/lib/auth/AuthProvider';
import { ThemeSync } from '@/lib/theme/theme';

/** Client-side app providers. reducedMotion="user" honours the OS setting everywhere. */
export function Providers({ children }) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeSync />
      <AuthProvider>
        <ToastProvider>{children}</ToastProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
