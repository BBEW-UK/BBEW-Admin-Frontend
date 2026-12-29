import { Package } from 'lucide-react';

import { Thumb } from '@/components/ui/Thumb';
import { cn } from '@/lib/cn';

/**
 * A product wherever records list one (orders, invoices, returns, stock…): its picture,
 * name and SKU. Records without a picture (live lines carry none yet) show a placeholder.
 *
 * @param {{ name: React.ReactNode, sku?: string | null, src?: string | null, detail?: React.ReactNode,
 *   size?: 'sm' | 'md', truncate?: boolean, className?: string }} props
 *   detail: shown after the SKU (brand, quantity, price each)
 */
export function ProductCell({ name, sku, src, detail, size = 'sm', truncate = false, className }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-3', className)}>
      <Thumb src={src} icon={Package} size={size} fit="contain" />
      <span className="min-w-0 flex-1">
        <span className={cn('block text-fg', truncate ? 'truncate' : 'break-words')}>{name}</span>
        {(sku || detail) && (
          <span className="block text-meta font-normal break-words text-muted">
            {sku && <span className="font-mono">{sku}</span>}
            {sku && detail ? ' · ' : ''}
            {detail}
          </span>
        )}
      </span>
    </span>
  );
}

/** The first few products of a record, overlapped, for a list row. */
export function ProductThumbs({ lines, max = 3 }) {
  return (
    <span className="flex shrink-0 -space-x-3">
      {lines.slice(0, max).map((l) => (
        <Thumb key={l.lineNumber ?? l.productId ?? l.sku} src={l.imageUrl} icon={Package} size="sm" fit="contain" />
      ))}
    </span>
  );
}
