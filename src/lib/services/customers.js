import { ApiError, ApiNotAvailableError } from '@/lib/api/errors';
import { apiRequest, toQuery } from '@/lib/api/http';
import { IS_MOCK } from '@/lib/config';
import { unattachedCustomerUsers } from '@/lib/mock/data';
import { accountCodes, invoices, orders, quotations, returns } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { dormancyOf } from '@/lib/mock/dormancy';
import { addMoney, fromPennies, MOCK_NOW, pennies } from '@/lib/mock/seed';
import { tickets as ticketSeed } from '@/lib/mock/support';
import { MOCK_STAFF_USER, accountSummary, mockStore } from '@/lib/mock/store';

import { summaryOf } from './reports';
import { clone, defineService, eachOf, paginate, toPage, withinDays } from './service';

/**
 * Customer accounts (BBEW-Backend docs/api/customers.md, admin routes).
 *
 * Account type, account status, Trade application status and credit status are
 * independent: show each on its own and never derive one from another.
 *
 * Methods:
 *   list(query)                       → { items: Account[], nextCursor }; `code`, `orderCount` and
 *                                       `totalSpend` are mock only (the API has none of them yet)
 *   statusCounts(query)               → { ALL, ACTIVE, PENDING, SUSPENDED, CLOSED } for the
 *                                       list's other filters, or null (live: no totals)
 *   typeCounts(query)                 → { ALL, TRADE, RETAIL } for the search and dropdowns, or null (live)
 *   summary()                         → KPI counts, or null (live: no totals)
 *   get(accountId)                    → AccountDetail
 *   changeStatus(accountId, { status, reason })        → AccountDetail
 *   bulkChangeStatus({ ids, status, reason })          → { updated, failed } (one request per account)
 *   changeTradeStatus(accountId, { status, reason })   → Account
 *   addMember(accountId, { email, role })              → AccountDetail
 *   changeMemberRole(accountId, userId, role)          → AccountDetail
 *   removeMember(accountId, userId)                    → null
 */

/** What only the mock has: account numbers (shown and searchable) and who is dormant. */
export const CUSTOMER_FEATURES = { codes: IS_MOCK, dormancy: IS_MOCK };

/** Account statuses, in the order the status tabs show them. */
export const ACCOUNT_STATUSES = ['ACTIVE', 'PENDING', 'SUSPENDED', 'CLOSED'];

/** Moves the API allows from each account status (domain/account.js in the backend). */
export const STATUS_TRANSITIONS = {
  ACTIVE: ['SUSPENDED', 'CLOSED'],
  PENDING: ['ACTIVE', 'SUSPENDED', 'CLOSED'],
  SUSPENDED: ['ACTIVE', 'CLOSED'],
  CLOSED: [],
};

const base = '/admin/customer-accounts';

const live = {
  /**
   * @param {{ q?: string, memberEmail?: string, accountType?: string, accountStatus?: string,
   *   tradeApplicationStatus?: string, creditStatus?: string, limit?: number, cursor?: string }} [query]
   */
  async list(query = {}) {
    return toPage(await apiRequest(`${base}${toQuery(query)}`, { withMeta: true }));
  },
  /**
   * KPI figures. `withDiscounts`: accounts with their own price list, group list or agreed prices.
   */
  async summary() {
    const s = await summaryOf('customers');
    return s && { ...s, withDiscounts: s.withOwnPricing };
  },
  typeCounts: async () => null,
  statusCounts: async () => null,
  get: (accountId) => apiRequest(`${base}/${accountId}`),
  changeStatus: (accountId, { status, reason }) =>
    apiRequest(`${base}/${accountId}/status`, { method: 'POST', body: { status, reason: reason || null } }),
  bulkChangeStatus: ({ ids, status, reason }) => eachOf(ids, (id) => live.changeStatus(id, { status, reason })),
  changeTradeStatus: (accountId, { status, reason }) =>
    apiRequest(`${base}/${accountId}/trade-status`, { method: 'POST', body: { status, reason: reason || null } }),
  addMember: (accountId, { email, role }) =>
    apiRequest(`${base}/${accountId}/members`, { method: 'POST', body: { email, role } }),
  changeMemberRole: (accountId, userId, role) =>
    apiRequest(`${base}/${accountId}/members/${userId}`, { method: 'PATCH', body: { role } }),
  removeMember: (accountId, userId) =>
    apiRequest(`${base}/${accountId}/members/${userId}`, { method: 'DELETE' }),
  // Designs 28 and 38: the API has no admin create/edit or export for accounts yet
  // (docs/backend-review.md).
  create: async () => {
    throw new ApiNotAvailableError({ module: 'Customer create', phase: 'Phase 1 follow-up' });
  },
  update: async () => {
    throw new ApiNotAvailableError({ module: 'Customer edit', phase: 'Phase 1 follow-up' });
  },
  exportRows: async () => {
    throw new ApiNotAvailableError({ module: 'Customer export', phase: 'Phase 1 follow-up' });
  },
  /**
   * The 360 summary from what is live: order counts and recent orders (orders API) and
   * open quotes (quotes API). Spend, balance, returns and tickets need the invoices,
   * returns and support APIs, so they are null until those ship.
   */
  async activity(accountId) {
    const orders = (params) => apiRequest(`/admin/orders${toQuery({ accountId, ...params })}`);
    const quotes = (status) => apiRequest(`/admin/quotes${toQuery({ accountId, status, page: 1, pageSize: 1 })}`).then((d) => d.total);
    const [recent, cancelled, ...open] = await Promise.all([
      orders({ page: 1, pageSize: 5 }),
      orders({ status: 'CANCELLED', page: 1, pageSize: 1 }).then((d) => d.total),
      ...['REQUESTED', 'SENT', 'REVISION_REQUESTED', 'ACCEPTED'].map(quotes),
    ]);
    return {
      orderCount: recent.total - cancelled,
      spend: null,
      averageOrder: null,
      lastOrderAt: recent.items[0]?.placedAt ?? null,
      outstanding: null,
      overdueCount: null,
      openQuotations: open.reduce((sum, n) => sum + n, 0),
      openReturns: null,
      openTickets: null,
      recentOrders: recent.items.map((o) => ({ id: o.id, orderNumber: o.reference, placedAt: o.placedAt, totalIncVat: o.totalGross, status: o.status, paymentStatus: o.paymentStatus })),
    };
  },
};

// ---------------------------------------------------------------------------- mock

const store = mockStore.customers;

const fail = (code, message, status, details) => new ApiError({ code, message, status, details });

function find(accountId) {
  const account = store.find((a) => a.id === accountId);
  if (!account) throw fail('NOT_FOUND', 'Customer account not found.', 404);
  return account;
}

const codeOf = (account) => account.code ?? accountCodes.get(account.id) ?? null;

/** Orders placed (without cancelled ones) and their total inc VAT, standing in for the API. */
function orderTotals(accountId) {
  const counted = orders.filter((o) => o.customer?.id === accountId && o.status !== 'CANCELLED');
  return { orderCount: counted.length, totalSpend: counted.reduce((sum, o) => addMoney(sum, o.totalIncVat), '0.00') };
}

/** Only an account that can still order can go quiet. */
function dormancy(account) {
  if (account.accountStatus !== 'ACTIVE') return null;
  return dormancyOf(orders.filter((o) => o.customer?.id === account.id && o.status !== 'CANCELLED').map((o) => o.placedAt));
}

const summary = (account) => ({ ...accountSummary(account), code: codeOf(account), ...orderTotals(account.id), dormancy: dormancy(account) });

function detail(account) {
  return clone({
    ...summary(account),
    allowedStatusChanges: STATUS_TRANSITIONS[account.accountStatus],
    members: account.members,
    addresses: account.addresses,
    statusHistory: account.statusHistory.slice(0, 20),
    internalNotes: account.internalNotes ?? '',
    updatedBy: account.updatedBy ?? null,
  });
}

function touch(account) {
  account.updatedAt = new Date().toISOString();
}

function assertMembersEditable(account) {
  if (account.accountType === 'RETAIL') {
    throw fail('RETAIL_ACCOUNT_SINGLE_USER', 'Retail accounts have one member.', 409);
  }
  if (account.accountStatus === 'CLOSED') throw fail('ACCOUNT_NOT_ACTIVE', 'The account is closed.', 409);
}

function assertOwnerKept(account, members) {
  if (!members.some((m) => m.role === 'OWNER')) {
    throw fail('LAST_ACCOUNT_OWNER', 'An account must keep at least one owner.', 409);
  }
  account.members = members;
}

/** The list query's filters, as the API applies them ('ALL' or empty means any). */
function matching({ q, memberEmail, accountType, accountStatus, tradeApplicationStatus, creditStatus, activity } = {}) {
  const term = q?.trim().toLowerCase();
  const email = memberEmail?.trim().toLowerCase();
  const any = (value) => !value || value === 'ALL';
  return store.filter(
    (a) =>
      (!term || a.name.toLowerCase().includes(term) || codeOf(a)?.toLowerCase().includes(term)) &&
      (!email || a.members.some((m) => m.email === email)) &&
      (any(accountType) || a.accountType === accountType) &&
      (any(accountStatus) || a.accountStatus === accountStatus) &&
      (any(tradeApplicationStatus) || a.tradeApplicationStatus === tradeApplicationStatus) &&
      (any(creditStatus) || a.creditStatus === creditStatus) &&
      (any(activity) || Boolean(dormancy(a))),
  );
}

const mock = {
  async list({ limit, cursor, ...query } = {}) {
    await delay();
    const page = paginate(matching(query), { limit, cursor });
    return { items: page.items.map(summary), nextCursor: page.nextCursor };
  },

  /** Counts for the status tabs, under the list's other filters. */
  async statusCounts(query = {}) {
    await delay(250);
    const list = matching({ ...query, accountStatus: 'ALL' });
    return {
      ALL: list.length,
      ...Object.fromEntries(ACCOUNT_STATUSES.map((status) => [status, list.filter((a) => a.accountStatus === status).length])),
    };
  },

  /**
   * Account counts for the KPI row. Dormant accounts and customer discounts are not in
   * the API: dormancy is worked out from the sample orders, discounts are sample figures.
   */
  async summary() {
    await delay(300);
    const now = Date.now();
    const within = (iso, days) => withinDays(iso, days, now);
    const active = store.filter((a) => a.accountStatus === 'ACTIVE');
    const suspended = store.filter((a) => a.accountStatus === 'SUSPENDED');
    const dormant = active.map(dormancy).filter(Boolean);
    return {
      total: store.length,
      newLast30Days: store.filter((a) => within(a.createdAt, 30)).length,
      active: active.length,
      dormant: dormant.length,
      suspended: suspended.length,
      suspendedLast30Days: suspended.filter((a) => within(a.statusChangedAt, 30)).length,
      withDiscounts: store.filter((a, i) => a.accountType === 'TRADE' && i % 2 === 0).length,
    };
  },

  /** Counts for the account type tabs: search and dropdowns apply, the status tab does not. */
  async typeCounts(query = {}) {
    await delay(250);
    const list = matching({ ...query, accountType: 'ALL', accountStatus: 'ALL' });
    return { ALL: list.length, ...Object.fromEntries(['TRADE', 'RETAIL'].map((type) => [type, list.filter((a) => a.accountType === type).length])) };
  },

  async get(accountId) {
    await delay(300);
    return detail(find(accountId));
  },

  async changeStatus(accountId, { status, reason }) {
    await delay(500);
    const account = find(accountId);
    const allowed = STATUS_TRANSITIONS[account.accountStatus];
    if (!allowed.includes(status)) {
      throw fail('INVALID_STATUS_CHANGE', 'Not allowed from the current status.', 409, [{ allowed }]);
    }
    if (['SUSPENDED', 'CLOSED'].includes(status) && !reason?.trim()) {
      throw fail('STATUS_REASON_REQUIRED', 'A reason is required.', 400);
    }
    const changedAt = new Date().toISOString();
    account.statusHistory.unshift({
      id: `mock-${changedAt}`,
      fromStatus: account.accountStatus,
      toStatus: status,
      reason: reason?.trim() || null,
      changedById: MOCK_STAFF_USER.userId,
      changedAt,
    });
    account.accountStatus = status;
    account.statusChangedAt = changedAt;
    touch(account);
    return detail(account);
  },

  bulkChangeStatus: ({ ids, status, reason }) =>
    eachOf(ids, (id) => {
      const allowed = STATUS_TRANSITIONS[find(id).accountStatus].includes(status);
      if (!allowed) throw fail('INVALID_STATUS_CHANGE', `${find(id).name} can't be changed from ${find(id).accountStatus.toLowerCase()}.`, 409);
      return mock.changeStatus(id, { status, reason });
    }),

  async changeTradeStatus(accountId, { status, reason }) {
    await delay(500);
    const account = find(accountId);
    const from = account.tradeApplicationStatus;
    const valid =
      account.accountType === 'TRADE' &&
      ((from === 'APPROVED' && status === 'SUSPENDED') || (from === 'SUSPENDED' && status === 'APPROVED'));
    if (!valid) throw fail('INVALID_TRADE_STATUS_CHANGE', 'Only APPROVED ↔ SUSPENDED on Trade accounts.', 409);
    if (status === 'SUSPENDED' && !reason?.trim()) {
      throw fail('DECISION_MESSAGE_REQUIRED', 'A message is required.', 400);
    }
    account.tradeApplicationStatus = status;
    touch(account);
    return summary(account);
  },

  async addMember(accountId, { email, role = 'BUYER' }) {
    await delay(500);
    const account = find(accountId);
    assertMembersEditable(account);
    const normalised = email.trim().toLowerCase();
    if (account.members.some((m) => m.email === normalised)) {
      throw fail('ALREADY_ACCOUNT_MEMBER', 'Already a member.', 409);
    }
    const user =
      store.flatMap((a) => a.members).find((m) => m.email === normalised) ??
      unattachedCustomerUsers.find((u) => u.email === normalised);
    if (!user) throw fail('USER_NOT_FOUND', 'Nobody has registered with that email.', 404);
    account.members.push({
      userId: user.userId,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role,
      joinedAt: new Date().toISOString(),
    });
    touch(account);
    return detail(account);
  },

  async changeMemberRole(accountId, userId, role) {
    await delay(400);
    const account = find(accountId);
    assertMembersEditable(account);
    if (!account.members.some((m) => m.userId === userId)) throw fail('NOT_FOUND', 'Member not found.', 404);
    assertOwnerKept(
      account,
      account.members.map((m) => (m.userId === userId ? { ...m, role } : m)),
    );
    touch(account);
    return detail(account);
  },

  async removeMember(accountId, userId) {
    await delay(400);
    const account = find(accountId);
    assertMembersEditable(account);
    if (!account.members.some((m) => m.userId === userId)) throw fail('NOT_FOUND', 'Member not found.', 404);
    assertOwnerKept(
      account,
      account.members.filter((m) => m.userId !== userId),
    );
    touch(account);
    return null;
  },
};

/** Customer accounts: live since backend Phase 1c. */
// ---------------------------------------------------------------- create / edit (28, 38)

const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let created = 0;

function checkForm(input, { creating }) {
  const errors = {};
  if (!input.firstName?.trim()) errors.firstName = 'Enter a first name.';
  if (!input.lastName?.trim()) errors.lastName = 'Enter a last name.';
  if (creating) {
    if (!EMAIL.test(input.email ?? '')) errors.email = 'Enter an email address like name@example.co.uk.';
    else if (store.some((a) => a.members.some((m) => m.email === input.email.trim().toLowerCase()))) errors.email = 'Someone with this email already has an account.';
    if (!input.address?.line1?.trim()) errors.line1 = 'Enter the first line of the address.';
    if (!input.address?.townCity?.trim()) errors.townCity = 'Enter a town or city.';
    if (!POSTCODE.test(input.address?.postcode?.trim() ?? '')) errors.postcode = 'Enter a UK postcode like B46 1HT.';
  }
  if (input.accountType === 'TRADE') {
    if (!input.company?.legalName?.trim()) errors.legalName = 'Enter the registered company name.';
    if (input.company?.companyNumber && !/^[A-Z0-9]{8}$/i.test(input.company.companyNumber.trim())) errors.companyNumber = 'A company number has 8 characters.';
    if (input.company?.vatNumber && !/^GB ?\d{3} ?\d{4} ?\d{2}$/i.test(input.company.vatNumber.trim())) errors.vatNumber = 'Enter a UK VAT number like GB 123 4567 89.';
  }
  const details = Object.entries(errors).map(([path, message]) => ({ location: 'body', path, message, code: 'invalid' }));
  if (details.length) throw fail('VALIDATION_ERROR', 'Check the highlighted fields.', 400, details);
}

Object.assign(mock, {
  /** Create a Retail or approved Trade account with one owner (designs 28 and 38). */
  async create(input) {
    await delay(420);
    checkForm(input, { creating: true });
    created += 1;
    const now = new Date().toISOString();
    const trade = input.accountType === 'TRADE';
    const owner = { userId: `00000006-0000-4000-8000-9${String(created).padStart(11, '0')}`, email: input.email.trim().toLowerCase(), firstName: input.firstName.trim(), lastName: input.lastName.trim(), role: 'OWNER', joinedAt: now };
    const company = trade ? { id: `0000000a-0000-4000-8000-9${String(created).padStart(11, '0')}`, legalName: input.company.legalName.trim(), tradingName: input.company.legalName.trim().replace(/ Ltd$/, ''), companyNumber: input.company.companyNumber?.trim() || null, vatNumber: input.company.vatNumber?.trim() || null } : null;
    const addr = (label, extra) => ({ id: `00000007-0000-4000-8000-9${String(created).padStart(10, '0')}${label}`, label: trade ? 'Head office' : 'Home', contactName: `${owner.firstName} ${owner.lastName}`, companyName: company?.tradingName ?? null, line1: input.address.line1.trim(), line2: input.address.line2?.trim() || null, townCity: input.address.townCity.trim(), county: null, postcode: input.address.postcode.trim().toUpperCase(), countryCode: 'GB', phone: input.phone?.trim() || null, createdAt: now, updatedAt: now, ...extra });
    const account = {
      id: `00000002-0000-4000-8000-9${String(created).padStart(11, '0')}`,
      code: `${trade ? 'TRD' : 'CUS'}-${9200 + created}`,
      accountType: trade ? 'TRADE' : 'RETAIL',
      name: trade ? company.legalName : `${owner.firstName} ${owner.lastName}`,
      company,
      accountStatus: 'ACTIVE',
      statusChangedAt: null,
      tradeApplicationStatus: trade ? 'APPROVED' : 'NOT_APPLIED',
      creditStatus: 'NOT_REQUESTED',
      memberCount: 1,
      createdAt: now,
      updatedAt: now,
      members: [owner],
      addresses: [addr(0, { isDefaultBilling: true, isDefaultDelivery: input.deliverySame !== false })],
      statusHistory: [],
      internalNotes: input.internalNotes?.trim() || '',
      updatedBy: `${MOCK_STAFF_USER.firstName} ${MOCK_STAFF_USER.lastName}`,
    };
    store.unshift(account);
    return detail(account);
  },

  /** Edit the owner's name, company details and internal notes; email stays with sign-in. */
  async update(accountId, input) {
    await delay(380);
    const account = find(accountId);
    checkForm({ ...input, accountType: account.accountType }, { creating: false });
    const owner = account.members.find((m) => m.role === 'OWNER') ?? account.members[0];
    owner.firstName = input.firstName.trim();
    owner.lastName = input.lastName.trim();
    if (account.accountType === 'TRADE' && input.company) {
      account.company = { ...account.company, legalName: input.company.legalName.trim(), companyNumber: input.company.companyNumber?.trim() || null, vatNumber: input.company.vatNumber?.trim() || null };
      account.name = account.company.legalName;
    } else if (account.accountType === 'RETAIL') {
      account.name = `${owner.firstName} ${owner.lastName}`;
    }
    if (typeof input.phone === 'string' && account.addresses[0]) account.addresses[0].phone = input.phone.trim() || null;
    account.internalNotes = input.internalNotes?.trim() ?? account.internalNotes ?? '';
    account.updatedBy = `${MOCK_STAFF_USER.firstName} ${MOCK_STAFF_USER.lastName}`;
    touch(account);
    return detail(account);
  },

  /** Commercial 360 for designs 26 and 36: orders, spend, invoices, quotations, returns, tickets. */
  async activity(accountId) {
    await delay(260);
    const mine = (list) => list.filter((x) => x.customer?.id === accountId);
    const theirOrders = mine(orders);
    const { orderCount, totalSpend: spend } = orderTotals(accountId);
    const theirInvoices = mine(invoices).filter((i) => i.status !== 'DRAFT');
    const unpaid = theirInvoices.filter((i) => ['ISSUED', 'PARTIALLY_PAID', 'UNPAID', 'OVERDUE'].includes(i.status));
    const overdue = unpaid.filter((i) => i.dueAt && Date.parse(i.dueAt) < MOCK_NOW);
    return clone({
      orderCount,
      spend,
      averageOrder: orderCount ? fromPennies(Math.round(pennies(spend) / orderCount)) : null,
      lastOrderAt: theirOrders[0]?.placedAt ?? null,
      outstanding: unpaid.reduce((sum, i) => addMoney(sum, i.balance), '0.00'),
      overdueCount: overdue.length,
      openQuotations: mine(quotations).filter((q) => ['REQUESTED', 'SENT', 'REVISION_REQUESTED', 'ACCEPTED'].includes(q.status) && !(q.validUntil && Date.parse(q.validUntil) < MOCK_NOW)).length,
      openReturns: mine(returns).filter((r) => !['REFUNDED', 'REJECTED', 'CLOSED', 'COMPLETED'].includes(r.status)).length,
      openTickets: ticketSeed.filter((t) => t.customer?.id === accountId && !['RESOLVED', 'CLOSED'].includes(t.status)).length,
      recentOrders: theirOrders.slice(0, 5).map((o) => ({ id: o.id, orderNumber: o.orderNumber, placedAt: o.placedAt, totalIncVat: o.totalIncVat, status: o.status, paymentStatus: o.paymentStatus })),
    });
  },

  /** Rows for the CSV export: the filtered list, or only the given ids. */
  async exportRows({ ids, ...query } = {}) {
    await delay(300);
    const rows = ids?.length ? store.filter((a) => ids.includes(a.id)) : matching(query);
    return rows.map((a) => {
      const owner = a.members.find((m) => m.role === 'OWNER') ?? a.members[0];
      const addr = a.addresses[0];
      return {
        id: a.id,
        name: a.name,
        accountType: a.accountType,
        accountStatus: a.accountStatus,
        tradeApplicationStatus: a.tradeApplicationStatus,
        creditStatus: a.creditStatus,
        ownerName: owner ? `${owner.firstName} ${owner.lastName}` : '',
        ownerEmail: owner?.email ?? '',
        phone: addr?.phone ?? '',
        legalName: a.company?.legalName ?? '',
        companyNumber: a.company?.companyNumber ?? '',
        vatNumber: a.company?.vatNumber ?? '',
        townCity: addr?.townCity ?? '',
        postcode: addr?.postcode ?? '',
        members: a.members.length,
        createdAt: a.createdAt,
      };
    });
  },
});

export const customersService = defineService({ module: 'Customers', phase: 'Phase 1', mock, live });
