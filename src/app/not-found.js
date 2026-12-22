import { Compass } from 'lucide-react';

import { Button } from '@/components/ui/Button';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-surface-2 text-muted">
          <Compass aria-hidden className="size-7" />
        </span>
        <h1 className="text-title font-medium text-fg">Page not found</h1>
        <p className="text-caption text-muted">That address does not match any admin screen.</p>
        <Button href="/dashboard">Go to dashboard</Button>
      </div>
    </main>
  );
}
