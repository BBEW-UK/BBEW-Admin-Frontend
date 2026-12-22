'use client';

import { TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/Button';

export default function AdminError({ reset }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-lg border border-border bg-surface px-6 py-14 text-center shadow-card">
      <span className="grid size-12 place-items-center rounded-full bg-danger-soft text-danger">
        <TriangleAlert aria-hidden className="size-6" />
      </span>
      <div>
        <h1 className="text-h4 font-medium text-fg">This screen hit a problem</h1>
        <p className="mt-1 text-caption text-muted">Try again. If it keeps happening, reload the page.</p>
      </div>
      <Button variant="secondary" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
