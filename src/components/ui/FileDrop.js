'use client';

import { UploadCloud } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { cn } from '@/lib/cn';

import { Spinner } from './Spinner';

/**
 * File picker with drag-and-drop. Tapping opens the platform picker (the only way on
 * phones); dropping files works on desktop. Calls `onFiles(File[])`; checking type and
 * size is up to the caller (and the API).
 *
 * @param {{ onFiles: (files: File[]) => void, accept?: string, multiple?: boolean,
 *   title: string, hint?: string, busy?: boolean, disabled?: boolean, compact?: boolean }} props
 */
export function FileDrop({ onFiles, accept, multiple = false, title, hint, busy = false, disabled = false, compact = false, className }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);
  const off = disabled || busy;

  function take(list) {
    const files = [...(list ?? [])];
    if (files.length && !off) onFiles(multiple ? files : files.slice(0, 1));
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!off) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      className={cn(
        'relative flex items-center gap-3 rounded-lg border border-dashed bg-surface text-left transition-colors',
        compact ? 'p-3' : 'flex-col justify-center px-6 py-8 text-center',
        over ? 'border-primary bg-primary-soft' : 'border-border-strong',
        off && 'opacity-60',
        className,
      )}
    >
      <span className={cn('grid shrink-0 place-items-center rounded-full bg-surface-2 text-muted', compact ? 'size-10' : 'size-12')}>
        {busy ? <Spinner className="size-5" /> : <UploadCloud aria-hidden className={compact ? 'size-5' : 'size-6'} />}
      </span>
      <span className="min-w-0 flex-1">
        <label htmlFor={inputId} className={cn('block font-medium text-fg', !off && 'cursor-pointer underline-offset-2 hover:underline')}>
          {busy ? 'Uploading…' : title}
        </label>
        {hint && <span className="mt-0.5 block text-meta text-muted">{hint}</span>}
      </span>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={off}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
        className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
    </div>
  );
}
