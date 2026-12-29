import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Stacked } from '@/components/ui/DataTable';
import { formatDate, formatDateTime, formatMoney, formatMoneyShort } from '@/lib/format';

/** Customer types the designs use: Regular customer, Trade account, Guest. */
export const CUSTOMER_TYPE_LABELS = { REGULAR: 'Regular customer', TRADE: 'Trade account', GUEST: 'Guest' };

export const customerTypeOptions = [
  { value: 'ALL', label: 'All customer types' },
  { value: 'REGULAR', label: 'Regular customers' },
  { value: 'TRADE', label: 'Trade accounts' },
  { value: 'GUEST', label: 'Guests' },
];

export function CustomerTypeBadge({ type }) {
  if (!type) return '—';
  return <StatusBadge status={type} label={CUSTOMER_TYPE_LABELS[type] ?? type} />;
}

/** Name over company (or customer code). "—" when the API gave no customer. */
export function CustomerCell({ customer }) {
  if (!customer) return '—';
  return <Stacked main={customer.name} detail={customer.company ?? customer.code} />;
}

/** An amount in a table: large ones are shortened ("£12.3K") with the exact amount as a tooltip. */
export const money = (value) => (
  <span title={formatMoney(value)} className="font-display text-amount whitespace-nowrap tabular-nums">
    {formatMoneyShort(value)}
  </span>
);
export const date = (iso) => <span className="whitespace-nowrap">{formatDate(iso)}</span>;
export const dateTime = (iso) => <span className="whitespace-nowrap">{formatDateTime(iso)}</span>;
export const mono = (text) => <span className="font-mono text-meta">{text ?? '—'}</span>;

/** "Mock data" note for figures that have no source yet even in the mock. */
export function SampleBadge() {
  return <Badge tone="neutral">Sample</Badge>;
}

/** Options for a status filter from a list of enum values. */
export function statusOptions(values, allLabel = 'All statuses', humanize = (v) => v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ')) {
  return [{ value: 'ALL', label: allLabel }, ...values.map((v) => ({ value: v, label: humanize(v) }))];
}

/** Tabs from a list of enum values. */
export function statusTabs(values, labels = {}) {
  return values.map((v) => ({ value: v, label: labels[v] ?? v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ') }));
}
