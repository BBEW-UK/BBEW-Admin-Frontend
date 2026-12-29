import { ApiError } from '@/lib/api/errors';
import { createCollection } from '@/lib/mock/collection';
import { delay } from '@/lib/mock/delay';
import { createSeed, MOCK_NOW, mockId } from '@/lib/mock/seed';
import { mockStore } from '@/lib/mock/store';

import { clone, defineService } from './service';

/**
 * Email to customers. Anyone who unsubscribed is never emailed by either service.
 *
 * newsletterService: who gets news by email. Customers subscribe and unsubscribe
 * themselves on the storefront; staff can record either for someone who asks.
 * campaignsService: one email to all Trade accounts, all Retail accounts, or chosen ones.
 *
 * The API has subscribers and campaigns (BBEW-Backend docs/api/marketing.md) but can't
 * send to chosen accounts yet, so both are mock only (docs/backend-review.md).
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const now = () => new Date(MOCK_NOW).toISOString();
const fail = (message, status = 422) => new ApiError({ code: 'VALIDATION_FAILED', message, status });

const s = createSeed(20261228);
const ownerOf = (account) => account.members.find((m) => m.role === 'OWNER') ?? account.members[0];

const seedSubscribers = [
  ...mockStore.customers.filter((a) => ownerOf(a)).map((a) => ({ email: ownerOf(a).email, name: `${ownerOf(a).firstName} ${ownerOf(a).lastName}`, accountType: a.accountType, source: 'Account settings' })),
  ...['hello@sparksandsons.co.uk', 'info@brightfuture.co.uk', 'office@wiredright.co.uk', 'karen.lowe@mail.co.uk'].map((email) => ({ email, name: null, accountType: null, source: 'Website footer' })),
].map((row, i) => {
  const left = s.chance(0.2);
  const hours = s.int(200, 4000);
  return { id: mockId('0901', i + 1), ...row, status: left ? 'UNSUBSCRIBED' : 'SUBSCRIBED', subscribedAt: s.isoAgo(hours), unsubscribedAt: left ? s.isoAgo(Math.floor(hours / 3)) : null };
});
const subscribers = createCollection(seedSubscribers, {
  tabs: { SUBSCRIBED: (x) => x.status === 'SUBSCRIBED', UNSUBSCRIBED: (x) => x.status === 'UNSUBSCRIBED' },
  search: (x) => `${x.email} ${x.name ?? ''}`,
});
const optedOut = (email) => subscribers.items.some((x) => x.email === email && x.status === 'UNSUBSCRIBED');

const newsletterMock = {
  list: (q) => subscribers.list(q),
  counts: (q) => subscribers.counts(q),
  async summary() {
    await delay(200);
    const count = (status) => subscribers.items.filter((x) => x.status === status).length;
    return {
      total: subscribers.items.length,
      subscribed: count('SUBSCRIBED'),
      unsubscribed: count('UNSUBSCRIBED'),
      recent: subscribers.items.filter((x) => x.status === 'SUBSCRIBED' && MOCK_NOW - Date.parse(x.subscribedAt) < 30 * 86400000).length,
    };
  },
  /** `source` says where the person agreed; it is kept as the record of consent. */
  async subscribe({ email, name, source }) {
    const address = email.trim().toLowerCase();
    if (!EMAIL.test(address)) throw fail('Enter a valid email address.');
    if (!source?.trim()) throw fail('Say how they agreed to receive news.');
    const existing = subscribers.items.find((x) => x.email.toLowerCase() === address);
    if (existing?.status === 'SUBSCRIBED') throw fail('This address is already subscribed.', 409);
    const patch = { status: 'SUBSCRIBED', source: source.trim(), subscribedAt: now(), unsubscribedAt: null };
    if (existing) return subscribers.update(existing.id, patch);
    return subscribers.create({ id: mockId('0901', 900 + subscribers.items.length), email: address, name: name?.trim() || null, accountType: null, ...patch });
  },
  unsubscribe: (id) => subscribers.update(id, { status: 'UNSUBSCRIBED', unsubscribedAt: now() }),
};

/** Accounts a campaign can reach: active or pending ones with someone to email. */
const reachable = () =>
  mockStore.customers
    .filter((a) => ['ACTIVE', 'PENDING'].includes(a.accountStatus) && ownerOf(a))
    .map((a) => ({ id: a.id, name: a.company?.tradingName ?? a.company?.legalName ?? a.name, accountType: a.accountType, email: ownerOf(a).email, optedOut: optedOut(ownerOf(a).email) }));

function recipientsOf({ audience, accountIds = [] }) {
  const all = reachable();
  if (audience === 'CHOSEN') return all.filter((a) => accountIds.includes(a.id));
  return audience === 'ALL' ? all : all.filter((a) => a.accountType === audience);
}

const campaigns = createCollection(
  [
    ['December trade counter hours', 'Our Christmas opening hours', 'TRADE', 'SENT', 60],
    ['LED clearance', 'Up to 20% off LED downlights this week', 'ALL', 'SENT', 340],
    ['January price list', 'Your new trade prices from January', 'TRADE', 'DRAFT', 8],
  ].map(([name, subject, audience, status, hours], i) => ({
    id: mockId('0902', i + 1),
    name,
    subject,
    message: `${subject}.\n\nSign in to your BBEW account to see more.`,
    audience,
    accountIds: [],
    status,
    updatedAt: s.isoAgo(hours),
    sentAt: status === 'SENT' ? s.isoAgo(hours) : null,
    sentTo: status === 'SENT' ? recipientsOf({ audience }).filter((r) => !r.optedOut).length : null,
  })),
  { tabs: { DRAFT: (c) => c.status === 'DRAFT', SENT: (c) => c.status === 'SENT' }, search: (c) => `${c.name} ${c.subject}` },
);

export const AUDIENCES = [
  { value: 'TRADE', label: 'All Trade accounts' },
  { value: 'RETAIL', label: 'All Retail customers' },
  { value: 'ALL', label: 'Everyone, Trade and Retail' },
  { value: 'CHOSEN', label: 'Accounts I choose' },
];

function check(input) {
  if (!input.name?.trim()) throw fail('Give the campaign a name.');
  if (!input.subject?.trim()) throw fail('Enter the email subject.');
  if (!input.message?.trim()) throw fail('Write the message.');
}

const campaignsMock = {
  list: (q) => campaigns.list(q),
  counts: (q) => campaigns.counts(q),
  get: (id) => campaigns.get(id),
  /** Every account a campaign could go to, for choosing by hand. */
  async accounts() {
    await delay(240);
    return clone(reachable());
  },
  async save({ id, name, subject, message, audience, accountIds = [] }) {
    if (!name?.trim()) throw fail('Give the campaign a name.');
    const patch = { name: name.trim(), subject: subject ?? '', message: message ?? '', audience, accountIds: audience === 'CHOSEN' ? accountIds : [], updatedAt: now() };
    if (!id) return campaigns.create({ id: mockId('0902', 900 + campaigns.items.length), status: 'DRAFT', sentAt: null, sentTo: null, ...patch });
    if (campaigns.items.find((c) => c.id === id)?.status === 'SENT') throw fail('A sent campaign cannot be changed.', 409);
    return campaigns.update(id, patch);
  },
  async sendTest(input) {
    check(input);
    await delay(400);
  },
  /** Saves and sends. People who unsubscribed are left out. */
  async send(input) {
    check(input);
    const to = recipientsOf(input).filter((r) => !r.optedOut);
    if (!to.length) throw fail('Nobody in this audience can be emailed. Choose at least one account that has not unsubscribed.');
    const saved = await campaignsMock.save(input);
    return campaigns.update(saved.id, { status: 'SENT', sentAt: now(), sentTo: to.length });
  },
};

export const newsletterService = defineService({ module: 'News subscribers', phase: 'Phase 8', mock: newsletterMock });
export const campaignsService = defineService({ module: 'Email campaigns', phase: 'Phase 8', mock: campaignsMock });
