'use client';

import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react';

import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

/**
 * An ordered list with move up / move down and show / hide buttons (homepage sections,
 * menu items, page blocks). Keyboard and screen-reader friendly without drag and drop.
 *
 * @param {{ items: Array<{ id: string, visible?: boolean }>, onChange: (next: any[]) => void,
 *   render: (item: any, index: number) => React.ReactNode, label: string,
 *   selectedId?: string, onSelect?: (id: string) => void, noun?: string }} props
 */
export function ReorderList({ items, onChange, render, label, selectedId, onSelect, noun = 'item' }) {
  const move = (i, delta) => {
    const next = [...items];
    const [x] = next.splice(i, 1);
    next.splice(i + delta, 0, x);
    onChange(next);
  };
  return (
    <ol aria-label={label} className="flex flex-col gap-2">
      {items.map((item, i) => (
        <li
          key={item.id}
          className={cn('flex items-center gap-2 rounded-md border p-2 pl-3', selectedId === item.id ? 'border-primary-border bg-primary-soft' : 'border-border bg-surface')}
        >
          <span aria-hidden className="w-5 shrink-0 text-meta text-subtle tabular-nums">
            {i + 1}.
          </span>
          {onSelect ? (
            <button type="button" onClick={() => onSelect(item.id)} aria-pressed={selectedId === item.id} className="min-h-11 min-w-0 flex-1 text-left">
              {render(item, i)}
            </button>
          ) : (
            <div className="min-w-0 flex-1">{render(item, i)}</div>
          )}
          {'visible' in item && (
            <Button
              variant="ghost"
              size="icon"
              icon={item.visible ? Eye : EyeOff}
              aria-label={`${item.visible ? 'Hide' : 'Show'} ${noun} ${i + 1}`}
              aria-pressed={!item.visible}
              onClick={() => onChange(items.map((x) => (x.id === item.id ? { ...x, visible: !x.visible } : x)))}
            />
          )}
          <Button variant="ghost" size="icon" icon={ArrowUp} aria-label={`Move ${noun} ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)} />
          <Button variant="ghost" size="icon" icon={ArrowDown} aria-label={`Move ${noun} ${i + 1} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)} />
        </li>
      ))}
    </ol>
  );
}
