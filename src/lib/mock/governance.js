import { roles, staff } from './data';
import { createSeed, mockId } from './seed';

/**
 * Access governance (designs 86, 88–93). Sample data until the backend has access
 * requests, approval rules, an audit log and session lists. Temporary access is a role
 * granted with an expiry, which the staff API already supports (`expiresAt`).
 */
const s = createSeed(20261225);

const people = staff.map((m) => ({ id: m.user.id, name: `${m.user.firstName} ${m.user.lastName}`, email: m.user.email, isOwner: m.isOwner, invitationPending: m.user.invitationPending, roles: m.roles }));
const roleByName = (name) => roles.find((r) => r.name === name);

export const REQUEST_STATUSES = ['PENDING', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'EXPIRED', 'WITHDRAWN'];
export const REQUEST_CATEGORIES = ['TEMPORARY_ACCESS', 'ROLE_CHANGE', 'APPROVAL_RULE_CHANGE', 'BULK_CATALOGUE_OPERATION'];
export const DURATIONS = [
  { value: 24, label: '24 hours' },
  { value: 48, label: '48 hours' },
  { value: 168, label: '7 days' },
  { value: 720, label: '30 days' },
];

const REQUESTS = [
  ['Sarah Jenkins', 'TEMPORARY_ACCESS', 'Sales / Account', 48, 'Covering the sales desk while Priya is on leave.', 'PENDING'],
  ['James Harrison', 'TEMPORARY_ACCESS', 'Product / Content', 168, 'Publishing the January lighting range.', 'UNDER_REVIEW'],
  ['Priya Shah', 'ROLE_CHANGE', 'Trade desk', null, 'Now handling trade applications permanently.', 'APPROVED'],
  ['Tom Gallagher', 'BULK_CATALOGUE_OPERATION', 'Product / Content', 24, 'Bulk price update for 140 cable SKUs from the supplier list.', 'PENDING'],
  ['Eleanor Wright', 'APPROVAL_RULE_CHANGE', null, null, 'Raise the single-approver refund limit from £250 to £500.', 'PENDING'],
  ['Sarah Jenkins', 'TEMPORARY_ACCESS', 'Supervisor', 24, 'Approving dispatch batches on Saturday.', 'REJECTED'],
  ['James Harrison', 'TEMPORARY_ACCESS', 'Sales / Account', 48, 'Quote follow-ups for the hospital project.', 'APPROVED'],
  ['Eleanor Wright', 'TEMPORARY_ACCESS', 'Trade desk', 168, 'Clearing the application backlog.', 'CHANGES_REQUESTED'],
  ['Priya Shah', 'TEMPORARY_ACCESS', 'Supervisor', 24, 'Month-end refunds.', 'EXPIRED'],
  ['Tom Gallagher', 'ROLE_CHANGE', 'Read only', null, 'Contractor access for the catalogue audit.', 'APPROVED'],
];

export const accessRequests = REQUESTS.map(([requester, category, roleName, hours, justification, status], i) => {
  const person = people.find((p) => p.name === requester);
  const submittedAt = s.isoAgo(i * 9 + 3);
  return {
    id: mockId('0701', i + 1),
    number: `REQ-${String(2041 - i).padStart(4, '0')}`,
    requester: { id: person.id, name: person.name },
    category,
    role: roleName ? { id: roleByName(roleName).id, name: roleName } : null,
    durationHours: hours,
    justification,
    status,
    version: status === 'CHANGES_REQUESTED' ? 1 : s.int(1, 2),
    submittedAt,
    reviewer: ['APPROVED', 'REJECTED', 'CHANGES_REQUESTED', 'UNDER_REVIEW'].includes(status) ? s.pick(people.filter((p) => p.name !== requester && !p.invitationPending)).name : null,
    decidedAt: ['APPROVED', 'REJECTED', 'CHANGES_REQUESTED', 'EXPIRED'].includes(status) ? s.isoAgo(i * 9) : null,
    reviewNote: status === 'REJECTED' ? 'Weekend dispatch is covered by the supervisor rota.' : status === 'CHANGES_REQUESTED' ? 'Please narrow this to 48 hours.' : '',
  };
});

/** Time-limited role grants (design 90). Auto-renewal is never applied. */
export const grants = [
  // [staff, role, expires in hours (negative: already ended), approver, status, extension requested]
  ['Sarah Jenkins', 'Sales / Account', 40, 'Eleanor Wright', 'ACTIVE'],
  ['James Harrison', 'Sales / Account', 30, 'Eleanor Wright', 'ACTIVE'],
  ['Priya Shah', 'Trade desk', 24 * 40, 'Eleanor Wright', 'ACTIVE'],
  ['Tom Gallagher', 'Read only', 24 * 25, 'James Harrison', 'ACTIVE'],
  ['James Harrison', 'Product / Content', 20, 'Eleanor Wright', 'ACTIVE', true],
  ['Hannah Moss', 'Read only', -24 * 19, 'Eleanor Wright', 'EXPIRED'],
  ['Priya Shah', 'Supervisor', -24 * 4, 'James Harrison', 'EXPIRED'],
  ['Sarah Jenkins', 'Supervisor', -24 * 9, 'Eleanor Wright', 'REVOKED'],
].map(([name, roleName, expiresIn, approver, status, extensionRequested], i) => {
  const person = people.find((p) => p.name === name);
  const role = roleByName(roleName);
  return {
    id: mockId('0702', i + 1),
    number: `EXT-${210 - i}`,
    staff: { id: person.id, name },
    role: { id: role.id, name: roleName, permissions: role.permissions },
    grantedAt: s.isoAgo(24 * s.int(2, 30)),
    expiresAt: expiresIn >= 0 ? s.isoAhead(expiresIn) : s.isoAgo(-expiresIn),
    approver,
    status,
    extensionRequested: Boolean(extensionRequested),
    reason: s.pick(['Holiday cover', 'Project work', 'Month-end close', 'Catalogue audit']),
  };
});

export const RULE_MODULES = ['Refunds', 'Credit notes', 'Quotations', 'Products', 'Pricing', 'Inventory', 'Website content', 'Blogs and news', 'Roles and access'];

export const approvalRules = [
  ['Refunds', 'Approve refund', 'Amount over £250 inc VAT', 'AMOUNT', '250.00', 'SINGLE', 4, 'Finance lead'],
  ['Refunds', 'Approve refund', 'Amount over £1,000 inc VAT', 'AMOUNT', '1000.00', 'DUAL', 8, 'Owner'],
  ['Credit notes', 'Issue credit note', 'Any amount', 'ALWAYS', null, 'SINGLE', 8, 'Finance lead'],
  ['Quotations', 'Send quotation', 'Discount over 10%', 'PERCENT', '10', 'SINGLE', 4, 'Sales lead'],
  ['Products', 'Publish product', 'Any change', 'ALWAYS', null, 'SINGLE', 24, 'Supervisor'],
  ['Pricing', 'Change trade price list', 'Any change', 'ALWAYS', null, 'DUAL', 24, 'Owner'],
  ['Inventory', 'Write off stock', 'Value over £500 ex VAT', 'AMOUNT', '500.00', 'SINGLE', 8, 'Supervisor'],
  ['Website content', 'Publish policy', 'Any change', 'ALWAYS', null, 'SINGLE', 48, 'Owner'],
  ['Blogs and news', 'Publish article', 'Any change', 'ALWAYS', null, 'SINGLE', 24, 'Supervisor'],
  ['Roles and access', 'Grant temporary access', 'Any grant', 'ALWAYS', null, 'SINGLE', 4, 'Owner'],
].map(([module, action, trigger, kind, threshold, mode, slaHours, escalateTo], i) => ({
  id: mockId('0703', i + 1),
  number: `RUL-${String(i + 1).padStart(3, '0')}`,
  module,
  action,
  trigger,
  kind,
  threshold,
  mode,
  slaHours,
  escalateTo,
  version: s.int(1, 4),
  state: i === 6 ? 'DRAFT' : 'ACTIVE',
  updatedAt: s.isoAgo(24 * s.int(3, 90)),
  updatedBy: s.pick(['Eleanor Wright', 'James Harrison']),
}));

const AUDIT_EVENTS = [
  ['Roles and access', 'Role granted', 'ROLE', 'SUCCESS'],
  ['Roles and access', 'Temporary access revoked', 'GRANT', 'SUCCESS'],
  ['Roles and access', 'Self-approval blocked', 'REQUEST', 'FAILED'],
  ['Products', 'Product published', 'PRODUCT', 'SUCCESS'],
  ['Products', 'Product price changed', 'PRODUCT', 'SUCCESS'],
  ['Products', 'CSV import approved', 'IMPORT', 'SUCCESS'],
  ['Orders', 'Order dispatched', 'ORDER', 'SUCCESS'],
  ['Refunds', 'Refund approved', 'REFUND', 'SUCCESS'],
  ['Refunds', 'Refund over limit rejected', 'REFUND', 'FAILED'],
  ['Security', 'Signed in', 'SESSION', 'SUCCESS'],
  ['Security', 'Sign-in failed (wrong password)', 'SESSION', 'FAILED'],
  ['Security', 'Session revoked', 'SESSION', 'SUCCESS'],
  ['Customers', 'Trade application approved', 'APPLICATION', 'SUCCESS'],
  ['Website content', 'Homepage published', 'CONTENT', 'SUCCESS'],
  ['Settings', 'VAT settings changed', 'SETTINGS', 'SUCCESS'],
];
export const AUDIT_MODULES = [...new Set(AUDIT_EVENTS.map((e) => e[0]))];

export const auditLog = Array.from({ length: 140 }, (_, i) => {
  const [module, action, entityType, outcome] = s.pick(AUDIT_EVENTS);
  const actor = s.pick(people.filter((p) => !p.invitationPending));
  return {
    id: mockId('0704', i + 1),
    at: s.isoAgo(i * 0.55 + s.rand() * 0.3),
    actor: { id: actor.id, name: actor.name, roleAtEvent: actor.roles.find((r) => r.active)?.name ?? 'No role' },
    module,
    action,
    entity: { type: entityType, ref: `${entityType.slice(0, 3)}-${s.int(1000, 9999)}` },
    outcome,
    ip: `81.${s.int(100, 199)}.${s.int(0, 255)}.${s.int(1, 254)}`,
    correlationId: `cor_${(0x5f3a00 + i * 977).toString(16)}`,
    changes: outcome === 'SUCCESS' && ['PRODUCT', 'SETTINGS', 'ROLE'].includes(entityType) ? [{ field: s.pick(['Price ex VAT', 'Status', 'Standard VAT rate', 'Role']), before: s.pick(['£4.20', 'Draft', '20%', 'Read only']), after: s.pick(['£3.95', 'Published', '20%', 'Trade desk']) }] : [],
    detail: outcome === 'FAILED' ? s.pick(['Blocked by the approval rule', 'Wrong password', 'You cannot approve your own request']) : '',
  };
});

const DEVICES = ['Chrome on Windows', 'Safari on iPhone', 'Edge on Windows', 'Chrome on macOS', 'Firefox on Ubuntu'];
const PLACES = ['Leeds, UK', 'Manchester, UK', 'Birmingham, UK', 'London, UK'];

/** Security posture per staff user (design 93). MFA is planned; the API does not offer it yet. */
export const securityProfiles = people.map((p, i) => ({
  staffId: p.id,
  mfa: p.invitationPending ? 'NOT_SET_UP' : ['ENABLED', 'ENABLED', 'NOT_SET_UP', 'ENABLED', 'NOT_SET_UP', 'ENABLED'][i],
  lastLoginAt: p.invitationPending ? null : s.isoAgo(s.int(1, 72)),
  suspended: false,
  alerts: i === 2 ? ['3 failed sign-ins in 10 minutes'] : i === 3 ? ['Sign-in from a new device'] : [],
  sessions: p.invitationPending
    ? []
    : Array.from({ length: i === 0 ? 2 : s.int(1, 2) }, (_, j) => ({
        id: mockId('0705', i * 10 + j + 1),
        device: s.pick(DEVICES),
        place: s.pick(PLACES),
        startedAt: s.isoAgo(s.int(1, 96)),
        lastSeenAt: s.isoAgo(j === 0 ? 0.1 : s.int(1, 30)),
        current: i === 0 && j === 0,
      })),
}));

export const governancePeople = people;
