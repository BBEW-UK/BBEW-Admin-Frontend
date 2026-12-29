import { cn } from '@/lib/cn';
import { TAG_COLOUR_PATTERN, textOnTag } from '@/lib/tagColours';

/** A product tag in the colour the admin gave it, as customers see it. Without one it is neutral. */
export function TagChip({ name, colour, className }) {
  const coloured = TAG_COLOUR_PATTERN.test(colour ?? '');
  return (
    <span
      className={cn('inline-flex h-6 max-w-full items-center rounded-full px-2.5 text-meta font-semibold', !coloured && 'border border-border bg-surface-2 text-muted', className)}
      style={coloured ? { backgroundColor: colour, color: textOnTag(colour) } : undefined}
    >
      <span className="truncate">{name}</span>
    </span>
  );
}
