import { cn } from '@/lib/cn';
import { humanize } from '@/lib/format';

const TONES = {
  neutral: 'bg-surface-2 text-muted border-border',
  primary: 'bg-primary-soft text-primary-ink border-transparent',
  success: 'bg-success-soft text-success border-transparent',
  warning: 'bg-warning-soft text-warning border-transparent',
  danger: 'bg-danger-soft text-danger border-transparent',
  info: 'bg-info-soft text-info border-transparent',
};

/** Status → tone. Status colour is always paired with the text label, never alone. */
const STATUS_TONES = {
  // generic
  ACTIVE: 'success',
  PENDING: 'warning',
  SUSPENDED: 'danger',
  CLOSED: 'neutral',
  // catalogue
  PUBLISHED: 'success',
  DRAFT: 'neutral',
  ARCHIVED: 'neutral',
  PUBLIC: 'info',
  TRADE_ONLY: 'primary',
  TRADE_HIDDEN: 'primary',
  RESTRICTED: 'warning',
  HIDDEN: 'neutral',
  // catalogue imports
  IN_REVIEW: 'warning',
  COMPLETED: 'success',
  CREATE: 'info',
  UPDATE: 'primary',
  UNCHANGED: 'neutral',
  INVALID: 'danger',
  FAILED: 'danger',
  NOT_APPLICABLE: 'neutral',
  // orders / payments / fulfilment
  PLACED: 'info',
  CONFIRMED: 'info',
  PROCESSING: 'warning',
  READY_FOR_COLLECTION: 'primary',
  DISPATCHED: 'info',
  DELAYED: 'warning',
  DELIVERED: 'success',
  CANCELLED: 'neutral',
  PAID: 'success',
  AWAITING_PAYMENT: 'warning',
  REFUNDED: 'neutral',
  FULFILLED: 'success',
  UNFULFILLED: 'warning',
  NOT_REQUIRED: 'neutral',
  // trade & credit
  NOT_APPLIED: 'neutral',
  NOT_REQUESTED: 'neutral',
  MORE_INFORMATION_REQUIRED: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
  TRADE_SUSPENDED: 'danger',
  TRADE_REINSTATED: 'success',
  // account types
  TRADE: 'primary',
  RETAIL: 'neutral',
  REGULAR: 'neutral',
  GUEST: 'info',
  // orders (design statuses), payments, delivery
  RETURNED: 'danger',
  INVOICED: 'info',
  OVERDUE: 'danger',
  VOIDED: 'neutral',
  PARTIALLY_REFUNDED: 'warning',
  SUCCEEDED: 'success',
  AMOUNT_MISMATCH: 'danger',
  DUPLICATE: 'warning',
  VERIFIED: 'success',
  NEEDS_REVIEW: 'warning',
  UNVERIFIED: 'neutral',
  NOT_STARTED: 'neutral',
  PICKING: 'primary',
  PREPARING_SHIPMENT: 'primary',
  READY_FOR_DISPATCH: 'info',
  IN_TRANSIT: 'info',
  OUT_FOR_DELIVERY: 'primary',
  DELIVERY_EXCEPTION: 'danger',
  COLLECTED: 'success',
  // quotations and baskets
  REQUESTED: 'info',
  PENDING_APPROVAL: 'warning',
  SENT: 'primary',
  REVISION_REQUESTED: 'warning',
  ACCEPTED: 'success',
  DECLINED: 'danger',
  EXPIRED: 'neutral',
  CONVERTED: 'success',
  ABANDONED: 'warning',
  BLOCKED: 'danger',
  // invoices and credit notes
  ISSUED: 'info',
  UNPAID: 'danger',
  PARTIALLY_PAID: 'warning',
  CREDITED: 'neutral',
  APPLIED: 'success',
  VOID: 'neutral',
  // returns
  AWAITING_RETURN: 'info',
  RECEIVED: 'primary',
  INSPECTED: 'primary',
  RESALEABLE: 'success',
  DAMAGED: 'danger',
  FAULTY: 'warning',
  // website content and blog
  SCHEDULED: 'info',
  CHANGES_REQUESTED: 'warning',
  INACTIVE: 'neutral',
  RUNNING: 'success',
  ENDED: 'neutral',
  // stock
  IN_STOCK: 'success',
  LOW_STOCK: 'warning',
  OUT_OF_STOCK: 'danger',
  // support tickets and agents
  NEW: 'info',
  ASSIGNED: 'primary',
  IN_PROGRESS: 'primary',
  AWAITING_CUSTOMER: 'warning',
  AWAITING_INTERNAL: 'warning',
  ESCALATED: 'danger',
  RESOLVED: 'success',
  REOPENED: 'warning',
  AVAILABLE: 'success',
  BUSY: 'warning',
  OUT_OF_OFFICE: 'neutral',
  // access governance
  UNDER_REVIEW: 'info',
  REVOKED: 'neutral',
};

/** `wrap` lets long text break onto a second line in narrow places (KPI cards on phones). */
export function Badge({ tone = 'neutral', wrap = false, className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 border px-2 text-meta font-semibold',
        wrap ? 'max-w-full min-h-6 rounded-lg py-0.5' : 'h-6 whitespace-nowrap rounded-full',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Kinds, not statuses: these badges carry no dot. */
const KINDS = new Set(['TRADE', 'RETAIL', 'REGULAR', 'GUEST', 'PUBLIC', 'TRADE_ONLY', 'TRADE_HIDDEN', 'RESTRICTED', 'HIDDEN']);

/**
 * Badge for a backend enum value; label is the humanised value unless given. Statuses show
 * a dot before the label (admin review: "a label and a dot with every status colour").
 */
export function StatusBadge({ status, label, className }) {
  return (
    <Badge tone={STATUS_TONES[status] ?? 'neutral'} className={cn('gap-1.5', className)}>
      {!KINDS.has(status) && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />}
      {label ?? humanize(status)}
    </Badge>
  );
}
