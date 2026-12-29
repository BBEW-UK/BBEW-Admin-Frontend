'use client';

import { Check, Pipette } from 'lucide-react';
import { useId } from 'react';

import { TagChip } from '@/components/ui/TagChip';
import { cn } from '@/lib/cn';
import { TAG_COLOURS, textOnTag } from '@/lib/tagColours';

/**
 * A tag's colour: ready-made ones, or any colour from the browser's picker, with the tag
 * shown as customers will see it.
 * @param {{ name: string, value: string | null, onChange: (hex: string | null) => void }} props
 */
export function TagColourPicker({ name, value, onChange }) {
  const id = useId();
  const custom = Boolean(value) && !TAG_COLOURS.some((c) => c.value === value);
  const swatch = 'grid size-11 place-items-center rounded-full transition-transform active:scale-[0.96] motion-reduce:transform-none';
  return (
    <fieldset className="min-w-0">
      <legend className="flex w-full items-center gap-2 text-label text-fg">
        Colour <TagChip name={name.trim() || 'Preview'} colour={value} />
      </legend>
      <div className="mt-1.5 -ml-1 flex flex-wrap">
        {TAG_COLOURS.map((c) => (
          <button key={c.value} type="button" aria-label={c.label} title={c.label} aria-pressed={value === c.value} onClick={() => onChange(value === c.value ? null : c.value)} className={swatch}>
            <span
              className={cn('grid size-8 place-items-center rounded-full', value === c.value && 'outline-2 outline-offset-2 outline-fg')}
              style={{ backgroundColor: c.value, color: textOnTag(c.value) }}
            >
              {value === c.value && <Check aria-hidden className="size-4" />}
            </span>
          </button>
        ))}
        <span className={cn(swatch, 'relative')}>
          <span
            className={cn('grid size-8 place-items-center rounded-full border border-border-strong text-muted', custom && 'outline-2 outline-offset-2 outline-fg')}
            style={custom ? { backgroundColor: value, color: textOnTag(value) } : undefined}
          >
            <Pipette aria-hidden className="size-4" />
          </span>
          <label htmlFor={id} className="sr-only">
            Another colour
          </label>
          <input id={id} type="color" title="Another colour" value={value ?? TAG_COLOURS[0].value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </span>
      </div>
      <p className="text-meta text-muted">Customers see the tag in this colour. Choose the same one again for no colour.</p>
    </fieldset>
  );
}
