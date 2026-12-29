import { cn } from '@/lib/cn';

const COLOURS = ['bg-avatar-1', 'bg-avatar-2', 'bg-avatar-3', 'bg-avatar-4', 'bg-avatar-5', 'bg-avatar-6'];
const SIZES = { md: 'size-11 text-meta', lg: 'size-14 text-body' };

/** Same id, same colour, on every screen. */
function colourOf(seed) {
  let hash = 0;
  for (const char of String(seed)) hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  return COLOURS[hash % COLOURS.length];
}

/** First letters of the first two words; "Volt & Co" gives VC. */
function lettersOf(name) {
  const words = String(name).split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase();
}

/**
 * Initials in a soft coloured circle, for rows about people and companies. Decorative: the
 * name always stands beside it.
 * @param {{ name: string, seed?: string, size?: 'md' | 'lg' }} props  seed: a stable id (default: the name)
 */
export function Avatar({ name, seed = name, size = 'md', className }) {
  return (
    <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full font-semibold text-fg', SIZES[size], colourOf(seed), className)}>
      {lettersOf(name)}
    </span>
  );
}
