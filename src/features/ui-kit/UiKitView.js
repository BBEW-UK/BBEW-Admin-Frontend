'use client';

import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Heart,
  Moon,
  PackageMinus,
  Pause,
  Pencil,
  Play,
  Plus,
  ShoppingBasket,
  ShoppingCart,
  Shuffle,
  Sun,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SeriesChart } from '@/components/ui/Charts';
import { Dialog } from '@/components/ui/Dialog';
import { ExpandableCard } from '@/components/ui/ExpandableCard';
import { ExpandingButton } from '@/components/ui/ExpandingButton';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { KpiGrid } from '@/components/ui/KpiCards';
import { IconSwap, MenuMorphIcon, SortArrowIcon } from '@/components/ui/MorphIcon';
import { NumberCounter } from '@/components/ui/NumberCounter';
import { Pagination } from '@/components/ui/Pagination';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { Tabs } from '@/components/ui/Tabs';
import { formatMoney } from '@/lib/format';
import { usePages } from '@/lib/hooks/usePages';
import { spring } from '@/lib/motion';

/**
 * Living reference for every interaction pattern, so the final theme can be judged in
 * one place. Not linked to any API.
 */
export function UiKitView() {
  return (
    <>
      <PageHeader
        title="UI kit"
        description="Every interaction pattern in one place. Colours and fonts are placeholders until the theme is final."
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ButtonsDemo />
        <MagneticDemo />
        <TabsDemo />
        <CounterDemo />
        <IconMorphDemo />
        <ExpandingCardDemo />
        <SortingDemo />
        <UndoDemo />
        <OverlayDemo />
        <KpiDemo />
        <ChartDemo />
        <PaginationDemo />
      </div>
    </>
  );
}

function Demo({ title, note, children, wide = false }) {
  return (
    <section className={`rounded-lg border border-border bg-surface p-4 shadow-card sm:p-5 ${wide ? 'lg:col-span-2' : ''}`}>
      <h2 className="text-section text-fg">{title}</h2>
      {note && <p className="mt-0.5 mb-4 text-meta text-muted">{note}</p>}
      {children}
    </section>
  );
}

function ButtonsDemo() {
  return (
    <Demo title="Button press" note="Flat, no shadow: scales to 0.96 while pressed and back to 1.00 on release (pointer, Space or Enter).">
      <div className="flex flex-wrap gap-3">
        <Button icon={Plus}>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="danger" icon={Trash2}>
          Danger
        </Button>
        <Button variant="ghost">Ghost</Button>
        <Button loading>Saving</Button>
      </div>
      <h3 className="mt-5 mb-2 text-h6 text-muted">Expanding on hover (labels show on focus too)</h3>
      <div className="flex flex-wrap gap-2">
        <ExpandingButton icon={Pencil} label="Edit" />
        <ExpandingButton icon={Download} label="Export CSV" />
        <ExpandingButton icon={Trash2} label="Delete" tone="danger" />
        <ExpandingButton icon={Plus} label="New item" tone="primary" showLabelOnTouch />
      </div>
    </Demo>
  );
}

function MagneticDemo() {
  return (
    <Demo title="Magnetic buttons" note="Mouse and trackpad only. Off on touch and with reduced motion.">
      <div className="flex min-h-24 flex-wrap items-center justify-center gap-6">
        <MagneticButton iconRight={ArrowRight}>Review queue</MagneticButton>
        <MagneticButton variant="secondary" strength={0.5}>
          Strong pull
        </MagneticButton>
      </div>
    </Demo>
  );
}

const DEMO_TABS = [
  { value: 'one', label: 'Overview' },
  { value: 'two', label: 'Activity', count: 12 },
  { value: 'three', label: 'Notes' },
];

const DEMO_STATUSES = [
  { value: 'ALL', label: 'All statuses', count: 30 },
  { value: 'ACTIVE', label: 'Active', count: 22, tone: 'success' },
  { value: 'PENDING', label: 'Pending', count: 5, tone: 'warning' },
  { value: 'SUSPENDED', label: 'Suspended', count: 3, tone: 'danger' },
];

function TabsDemo() {
  const [pill, setPill] = useState('one');
  const [line, setLine] = useState('one');
  const [status, setStatus] = useState('ALL');
  const index = DEMO_TABS.findIndex((t) => t.value === line);
  return (
    <Demo title="Tab indicator slider + directional slide" note="Content enters from the side you are moving towards.">
      <div className="flex flex-col gap-4">
        <Tabs tabs={DEMO_TABS} value={pill} onChange={setPill} ariaLabel="Pill tabs demo" />
        <Tabs tabs={DEMO_TABS} value={line} onChange={setLine} variant="underline" ariaLabel="Underline tabs demo" fullWidth />
        <Tabs tabs={DEMO_STATUSES} value={status} onChange={setStatus} variant="underline" ariaLabel="Status tabs demo" fullWidth />
        <SlidePanels index={index} panelKey={line}>
          <div className="rounded-md bg-surface-2 p-4 text-body text-fg">
            Panel {index + 1}: {DEMO_TABS[index].label}
          </div>
        </SlidePanels>
      </div>
    </Demo>
  );
}

const KPI_DEMO_CARDS = [
  { id: 'highlight', label: 'Highlight', tone: 'highlight', value: (d) => d.total, caption: () => 'Last 30 days', href: '/ui-kit' },
  { id: 'spark', label: 'With a trend', value: (d) => d.active, caption: () => 'Last 30 days', spark: () => [2, 4, 3, 6, 5, 8, 7, 11] },
  { id: 'filter', label: 'Toggle filter', value: (d) => d.active, caption: () => 'Press to select', captionTone: 'success' },
  { id: 'missing', label: 'No data yet', value: () => null },
  {
    id: 'money',
    label: 'Money',
    value: (d) => d.value,
    format: formatMoney,
    badge: () => ({ text: 'Badge', tone: 'info' }),
    caption: () => 'Money arrives as a decimal string',
  },
  { id: 'extra-1', label: 'Hidden at first', value: (d) => d.active, caption: () => 'Behind the toggle' },
  { id: 'extra-2', label: 'Text value', value: () => 'Best seller', caption: () => 'Strings are shown as they are' },
];

function KpiDemo() {
  const [selected, setSelected] = useState(false);
  const cards = KPI_DEMO_CARDS.map((card) =>
    card.id === 'filter' ? { ...card, selected, onSelect: () => setSelected((v) => !v) } : card,
  );
  return (
    <Demo
      wide
      title="KPI cards"
      note="Cards fade up in turn and count up. Clickable cards lift on hover; “—” means the API has no such figure yet."
    >
      <KpiGrid label="KPI demo" cards={cards} initialCount={4} data={{ total: 12480, active: 428, value: '286420.00' }} className="mb-0 lg:mb-0" />
    </Demo>
  );
}

const DEMO_POINTS = [12, 18, 9, 22, 27, 14, 0, 19, 31, 24, 28, 16].map((value, i) => ({ label: `${i + 1} Dec`, value }));
const COMPACT_DEMO_CARDS = [
  { id: 'a', label: 'Orders', icon: ShoppingCart, value: () => 22, caption: () => '12 awaiting dispatch' },
  { id: 'b', label: 'Baskets', icon: ShoppingBasket, iconTone: 'info', value: () => 12, caption: () => '£4,219.40 live value' },
  { id: 'c', label: 'Low stock', icon: PackageMinus, iconTone: 'warning', value: () => 4, caption: () => '1 out of stock', captionTone: 'danger' },
];

function ChartDemo() {
  return (
    <Demo wide title="Charts" note="Select a point to keep its figure; arrow keys move between points.">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SeriesChart points={DEMO_POINTS} caption="Column chart demo" />
        <SeriesChart type="line" points={[...DEMO_POINTS, { label: '13 Dec', value: -6 }]} caption="Line chart demo, with a negative day" />
      </div>
    </Demo>
  );
}

function PaginationDemo() {
  const { rows, pagination } = usePages(DEMO_ROWS);
  return (
    <Demo wide title="Compact cards and page numbers" note="Phones show the arrows and “Page 2 of 12”.">
      <KpiGrid compact label="Compact KPI demo" cards={COMPACT_DEMO_CARDS} data={{}} />
      <p className="text-body text-fg">Rows {rows[0]} to {rows.at(-1)}</p>
      <Pagination {...pagination} label="Demo" />
    </Demo>
  );
}

const DEMO_ROWS = Array.from({ length: 118 }, (_, i) => i + 1);

function CounterDemo() {
  const [value, setValue] = useState(1284);
  const [money, setMoney] = useState('48210.50');
  return (
    <Demo title="Number counter" note="Counts from the previous value. Screen readers get the final value only.">
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-md bg-surface-2 p-3">
          <p className="text-meta text-muted">Orders</p>
          <NumberCounter value={value} className="font-display text-figure tabular-nums" />
        </div>
        <div className="rounded-md bg-surface-2 p-3">
          <p className="text-meta text-muted">Revenue</p>
          <NumberCounter value={money} format={formatMoney} className="font-display text-figure tabular-nums" />
        </div>
      </div>
      <Button
        variant="secondary"
        icon={Shuffle}
        onClick={() => {
          setValue(Math.floor(Math.random() * 5000));
          setMoney((Math.random() * 90000).toFixed(2));
        }}
      >
        New numbers
      </Button>
    </Demo>
  );
}

function IconMorphDemo() {
  const [menu, setMenu] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [liked, setLiked] = useState(false);
  const [dark, setDark] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dir, setDir] = useState('asc');

  const cell = 'grid size-12 place-items-center rounded-md border border-border-strong bg-surface transition-transform duration-100 ease-out active:scale-[0.96]';
  return (
    <Demo title="Icon morphing" note="Path morph (menu), cross-morph (others) and rotation (sort).">
      <div className="flex flex-wrap gap-3">
        <button type="button" className={cell} aria-label="Toggle menu icon" aria-pressed={menu} onClick={() => setMenu((v) => !v)}>
          <MenuMorphIcon open={menu} />
        </button>
        <button type="button" className={cell} aria-label="Play or pause" aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>
          <IconSwap icon={playing ? Pause : Play} iconKey={playing ? 'pause' : 'play'} />
        </button>
        <button type="button" className={cell} aria-label="Like" aria-pressed={liked} onClick={() => setLiked((v) => !v)}>
          <motion.span animate={{ scale: liked ? [1, 1.3, 1] : 1 }} transition={{ duration: 0.3 }}>
            <Heart aria-hidden className={`size-5 ${liked ? 'fill-danger text-danger' : ''}`} />
          </motion.span>
        </button>
        <button type="button" className={cell} aria-label="Light or dark" aria-pressed={dark} onClick={() => setDark((v) => !v)}>
          <IconSwap icon={dark ? Moon : Sun} iconKey={dark ? 'moon' : 'sun'} />
        </button>
        <button
          type="button"
          className={cell}
          aria-label="Copy"
          onClick={() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          }}
        >
          <IconSwap icon={copied ? Check : Copy} iconKey={copied ? 'check' : 'copy'} className={copied ? 'text-success' : ''} />
        </button>
        <button type="button" className={cell} aria-label="Sort direction" onClick={() => setDir((d) => (d === 'asc' ? 'desc' : 'asc'))}>
          <SortArrowIcon direction={dir} />
        </button>
      </div>
    </Demo>
  );
}

function ExpandingCardDemo() {
  return (
    <Demo title="Expanding cards" note="The card grows in place; neighbours glide out of the way.">
      <div className="flex flex-col gap-2">
        {['Order BB-240310', 'Order BB-240323'].map((title) => (
          <ExpandableCard
            key={title}
            summary={
              <div className="flex items-center justify-between gap-2">
                <span className="text-body font-semibold">{title}</span>
                <Badge tone="primary">Processing</Badge>
              </div>
            }
          >
            <p className="text-caption text-muted">Line items, payment and fulfilment details appear here.</p>
          </ExpandableCard>
        ))}
      </div>
    </Demo>
  );
}

const SORT_ITEMS = [
  { id: 'a', name: 'Cable drum', price: 112 },
  { id: 'b', name: 'MCB 32A', price: 4 },
  { id: 'c', name: 'Downlight', price: 9 },
  { id: 'd', name: 'Consumer unit', price: 86 },
  { id: 'e', name: 'Lever connector', price: 14 },
];

function SortingDemo() {
  const [key, setKey] = useState('name');
  const [items, setItems] = useState(SORT_ITEMS);

  function sortBy(next) {
    setKey(next);
    setItems((list) =>
      [...list].sort((a, b) => (next === 'name' ? a.name.localeCompare(b.name) : a.price - b.price)),
    );
  }

  return (
    <Demo title="Animated sorting" note="Items keep their identity, so re-ordering glides instead of jumping.">
      <div className="mb-3 flex gap-2">
        <Button size="sm" variant={key === 'name' ? 'primary' : 'secondary'} onClick={() => sortBy('name')}>
          By name
        </Button>
        <Button size="sm" variant={key === 'price' ? 'primary' : 'secondary'} onClick={() => sortBy('price')}>
          By price
        </Button>
        <Button size="sm" variant="ghost" icon={Shuffle} onClick={() => { setKey(''); setItems((l) => [...l].sort(() => Math.random() - 0.5)); }}>
          Shuffle
        </Button>
      </div>
      <LayoutGroup>
        <ul className="flex flex-col gap-1.5">
          {items.map((item) => (
            <motion.li
              key={item.id}
              layout
              transition={spring.layout}
              className="flex items-center justify-between rounded-md border border-border bg-surface px-3 py-2 text-body"
            >
              <span>{item.name}</span>
              <span className="tabular-nums text-muted">£{item.price}</span>
            </motion.li>
          ))}
        </ul>
      </LayoutGroup>
    </Demo>
  );
}

const UNDO_ITEMS = ['Draft: Spring promo', 'Draft: Cable price update', 'Draft: New brand page', 'Draft: FAQ refresh'];

function UndoDemo() {
  const { undoable } = useToast();
  const [items, setItems] = useState(UNDO_ITEMS);

  function remove(item) {
    const index = items.indexOf(item);
    setItems((list) => list.filter((i) => i !== item));
    undoable({
      title: 'Draft deleted',
      description: item,
      onUndo: () =>
        setItems((list) => {
          const next = [...list];
          next.splice(Math.min(index, next.length), 0, item);
          return next;
        }),
      onCommit: async () => {},
    });
  }

  return (
    <Demo title="Animated undo for delete" note="Hover the toast to pause the countdown.">
      <ul className="flex flex-col gap-1.5">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.li
              key={item}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0, x: -40 }}
              transition={spring.layout}
              className="overflow-hidden"
            >
              <div className="flex items-center justify-between rounded-md border border-border bg-surface py-1.5 pr-1.5 pl-3 text-body">
                {item}
                <ExpandingButton icon={Trash2} label="Delete" tone="danger" size="sm" onClick={() => remove(item)} />
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
        {items.length === 0 && (
          <li>
            <Button size="sm" variant="secondary" onClick={() => setItems(UNDO_ITEMS)}>
              Reset list
            </Button>
          </li>
        )}
      </ul>
    </Demo>
  );
}

function OverlayDemo() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  return (
    <Demo title="Sheets and toasts" note="Bottom sheet on phones (drag down to close), centred dialog on large screens.">
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Open dialog
        </Button>
        <Button variant="secondary" onClick={() => toast({ title: 'Saved', description: 'Changes are live.', tone: 'success' })}>
          Success toast
        </Button>
        <Button variant="secondary" onClick={() => toast({ title: 'Something failed', tone: 'danger' })}>
          Error toast
        </Button>
      </div>
      <p className="mt-4 text-meta text-muted">
        Drag and drop lives in the real work queues: Approval queue (reorder priority) and Trade applications (move
        between statuses).
      </p>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Example dialog"
        description="Focus is trapped here; Escape or the backdrop closes it."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setOpen(false)}>Confirm</Button>
          </>
        }
      >
        <p className="pb-2 text-caption text-muted">Dialog body content.</p>
      </Dialog>
    </Demo>
  );
}
