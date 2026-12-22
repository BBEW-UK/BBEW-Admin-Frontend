import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Stacked } from '@/components/ui/DataTable';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';

/** Customer types the designs use: Regular customer, Trade account, Guest. */
export const CUSTOMER_TYPE_LABELS = { REGULAR: 'Regular customer', TRADE: 'Trade account', GUEST: 'Guest' };

export const customerTypeOptions = [
  { value: 'ALL', label: 'All customer types' },
  { value: 'REGULAR', label: 'Regular customers' },
  { value: 'TRADE', label: 'Trade accounts' },
  { value: 'GUEST', label: 'Guests' },
];

export function CustomerTypeBadge({ type }) {
  return <StatusBadge status={type} label={CUSTOMER_TYPE_LABELS[type] ?? type} />;
}

/** Name over company (or customer code). */
export function CustomerCell({ customer }) {
  return <Stacked main={customer.name} detail={customer.company ?? customer.code} />;
}

export const money = (value) => <span className="tabular-nums">{formatMoney(value)}</span>;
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
