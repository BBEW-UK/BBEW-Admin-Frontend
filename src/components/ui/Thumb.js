import { ImageOff } from 'lucide-react';

import { cn } from '@/lib/cn';

/**
 * Square image thumbnail with an icon placeholder when there's no image.
 *
 * A plain <img>: images come from the API's media host (later a CDN) or, in mock mode,
 * blob: URLs, which next/image can't optimise without per-environment remotePatterns.
 * Lazy-loaded and sized, so it doesn't shift the layout.
 *
 * @param {{ src?: string | null, alt?: string, size?: 'sm' | 'md' | 'lg', icon?: React.ComponentType,
 *   fit?: 'cover' | 'contain' }} props
 */
const SIZES = { sm: 'size-10', md: 'size-12', lg: 'size-20' };

export function Thumb({ src, alt = '', size = 'md', icon: Icon = ImageOff, fit = 'cover', className }) {
  return (
    <span className={cn('grid shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-surface-2 text-subtle', SIZES[size], className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- see the comment above
        <img src={src} alt={alt} loading="lazy" decoding="async" className={cn('size-full', fit === 'contain' ? 'object-contain p-1' : 'object-cover')} />
      ) : (
        <Icon aria-hidden className="size-1/2 max-h-6 max-w-6" />
      )}
    </span>
  );
}
