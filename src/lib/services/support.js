import { ApiError } from '@/lib/api/errors';
import { catalogueSeed } from '@/lib/mock/catalogue';
import { createCollection } from '@/lib/mock/collection';
import { commerceProducts, creditNotes, invoices, orders, parties, payments, quotations, refunds, returns } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { MOCK_NOW, mockId, ref } from '@/lib/mock/seed';
import {
  agents as agentSeed,
  CHANNELS,
  DEPARTMENTS,
  notifications as notificationSeed,
  PRIORITIES,
  responseTemplates,
  slaMatrix as slaSeed,
  supportSettings,
  TICKET_STATUSES,
  ticketCategories,
  tickets as ticketSeed,
} from '@/lib/mock/support';

import { clone, defineService } from './service';

export { CHANNELS, DEPARTMENTS, PRIORITIES, TICKET_STATUSES };

const ACTOR = 'Eleanor Wright';
const MINUTE = 60000;
const now = () => new Date(MOCK_NOW).toISOString();
const fail = (code, message, status = 422) => new ApiError({ code, message, status });

const OPEN = ['NEW', 'ACCEPTED', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_INTERNAL', 'ESCALATED', 'REOPENED'];
export const OPEN_STATUSES = OPEN;

const categories = clone(ticketCategories);
const agents = clone(agentSeed);
const templates = clone(responseTemplates);
const sla = clone(slaSeed);
const settings = clone(supportSettings);
const notifications = clone(notificationSeed);

const catalogue = catalogueSeed();

/** Verified specifications: only values held in the catalogue, never typed by an agent. */
function verifiedSpecs(sku) {
  const p = catalogue.products.find((x) => x.sku === sku);
  if (!p) return [];
  return Object.entries(p.values)
    .map(([attributeId, value]) => {
      const a = catalogue.attributes.find((x) => x.id === attributeId);
      if (!a) return null;
      const shown = Array.isArray(value) ? value.join(', ') : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value);
      return { id: attributeId, name: a.name, value: a.unit ? `${shown} ${a.unit}` : shown };
    })
    .filter(Boolean);
}

const TECHNICAL = ['Product specifications', 'Technical support', 'Warranty support'];
const categoryOf = (t) => categories.find((c) => c.id === t.categoryId);

/**
 * SLA position, measured in wall-clock minutes in the mock (the API should count UK
 * business hours). Paused while waiting for the customer.
 */
function slaFor(t) {
  const target = sla.find((x) => x.priority === t.priority);
  if (['RESOLVED', 'CLOSED'].includes(t.status)) return { state: t.resolutionMinutes <= target.resolution ? 'MET' : 'MISSED', minutesLeft: null };
  if (t.status === 'AWAITING_CUSTOMER' && target.pauseOnCustomer) return { state: 'PAUSED', minutesLeft: null };
  const due = Date.parse(t.createdAt) + (t.firstResponseMinutes == null ? target.firstResponse : target.resolution) * MINUTE;
  const minutesLeft = Math.round((due - MOCK_NOW) / MINUTE);
  return { state: minutesLeft < 0 ? 'BREACHED' : minutesLeft <= 60 ? 'DUE_SOON' : 'ON_TRACK', minutesLeft, measure: t.firstResponseMinutes == null ? 'response' : 'resolution', dueAt: new Date(due).toISOString() };
}

const overdue = (t) => slaFor(t).state === 'BREACHED';

const tickets = createCollection(ticketSeed, {
  tabs: {
    ...Object.fromEntries(TICKET_STATUSES.map((st) => [st, (t) => t.status === st])),
    OPEN: (t) => OPEN.includes(t.status),
    UNASSIGNED: (t) => !t.agent && OPEN.includes(t.status),
    MINE: (t) => t.agent === ACTOR && OPEN.includes(t.status),
    TECHNICAL: (t) => TECHNICAL.includes(categoryOf(t)?.name),
    OVERDUE: (t) => OPEN.includes(t.status) && overdue(t),
  },
  search: (t) => `${t.number} ${t.subject} ${t.customer.name} ${t.customer.company ?? ''} ${t.customer.email} ${Object.values(t.links).filter(Boolean).join(' ')} ${commerceProducts.find((p) => p.id === t.links.productId)?.sku ?? ''}`,
});

function row(t) {
  return { ...t, category: { id: t.categoryId, name: categoryOf(t)?.name ?? 'Other' }, sla: slaFor(t) };
}

async function getRaw(id) {
  const t = tickets.items.find((x) => x.id === id);
  if (!t) throw fail('NOT_FOUND', 'That ticket no longer exists.', 404);
  return t;
}

const event = (label, by = ACTOR) => ({ at: now(), by, label });

/** Applies a change and records it in the activity log. */
async function change(id, patch, label) {
  const t = await tickets.update(id, (cur) => ({ ...(typeof patch === 'function' ? patch(cur) : patch), events: [event(label), ...cur.events] }));
  return row(t);
}

function linkedRecords(t) {
  const order = t.links.orderNumber ? orders.find((o) => o.orderNumber === t.links.orderNumber) : null;
  const invoice = t.links.invoiceNumber ? invoices.find((x) => x.number === t.links.invoiceNumber) : null;
  const payment = order ? payments.find((p) => p.orderNumber === order.orderNumber) : null;
  const quotation = t.links.quotationNumber ? quotations.find((q) => q.number === t.links.quotationNumber) : null;
  const ret = t.links.returnNumber ? returns.find((r) => r.number === t.links.returnNumber) : null;
  const refund = t.links.refundNumber ? refunds.find((r) => r.number === t.links.refundNumber) : null;
  const creditNote = t.links.creditNoteNumber ? creditNotes.find((c) => c.number === t.links.creditNoteNumber) : null;
  const product = t.links.productId ? commerceProducts.find((p) => p.id === t.links.productId) : null;
  return {
    order: order && { id: order.id, orderNumber: order.orderNumber, placedAt: order.placedAt, status: order.status, paymentStatus: order.paymentStatus, fulfilmentStatus: order.fulfilmentStatus, totalIncVat: order.totalIncVat, delivery: order.delivery, items: order.items },
    invoice: invoice && { id: invoice.id, number: invoice.number, status: invoice.status, totalIncVat: invoice.totalIncVat, dueAt: invoice.dueAt },
    payment: payment && { id: payment.id, reference: payment.reference, provider: payment.provider, status: payment.status, amount: payment.amount, method: payment.method },
    quotation: quotation && { id: quotation.id, number: quotation.number, status: quotation.status, totalIncVat: quotation.totalIncVat, validUntil: quotation.validUntil },
    return: ret && { id: ret.id, number: ret.number, status: ret.status },
    refund: refund && { id: refund.id, number: refund.number, status: refund.status, amount: refund.amount },
    creditNote: creditNote && { id: creditNote.id, number: creditNote.number, status: creditNote.status, totalIncVat: creditNote.totalIncVat },
    product: product && {
      id: product.id,
      sku: product.sku,
      name: product.name,
      brand: product.brand,
      specs: verifiedSpecs(product.sku),
    },
  };
}

function customer360(t) {
  const p = parties.find((x) => x.id === t.customer.id);
  const theirOrders = orders.filter((o) => o.customer.id === t.customer.id);
  const theirTickets = tickets.items.filter((x) => x.customer.id === t.customer.id && x.id !== t.id);
  return {
    ...t.customer,
    vatNumber: p?.vatNumber ?? null,
    orders: theirOrders.length,
    recentOrder: theirOrders[0] ? { id: theirOrders[0].id, orderNumber: theirOrders[0].orderNumber, totalIncVat: theirOrders[0].totalIncVat, paymentStatus: theirOrders[0].paymentStatus } : null,
    openQuotations: quotations.filter((q) => q.customer?.id === t.customer.id && ['SENT', 'APPROVED', 'PENDING_APPROVAL'].includes(q.status)).length,
    previousTickets: theirTickets.map((x) => ({ id: x.id, number: x.number, subject: x.subject, status: x.status })),
  };
}

const avg = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);

const mock = {
  async list(query = {}) {
    const { filters = {}, ...rest } = query;
    const { categoryId, ...others } = filters;
    const rows = await tickets.list({ ...rest, filters: others });
    return rows.filter((t) => !categoryId || categoryId === 'ALL' || t.categoryId === categoryId).map(row);
  },
  async counts(query = {}) {
    const { filters = {} } = query;
    const { categoryId, ...others } = filters;
    if (!categoryId || categoryId === 'ALL') return tickets.counts({ ...query, filters: others });
    const all = await mock.list({ ...query, tab: 'ALL' });
    const ids = new Set(all.map((t) => t.id));
    const out = await tickets.counts({ ...query, filters: others });
    for (const tab of Object.keys(out)) out[tab] = (await tickets.list({ ...query, tab, filters: others })).filter((t) => ids.has(t.id)).length;
    return out;
  },

  /** Dashboard and analytics figures (designs 178, 179). */
  async summary() {
    await delay(260);
    const all = tickets.items;
    const open = all.filter((t) => OPEN.includes(t.status));
    const done = all.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status));
    const ratings = all.filter((t) => t.feedback).map((t) => t.feedback.rating);
    const byType = (type) => all.filter((t) => t.customer.type === type).length;
    return {
      total: all.length,
      new: all.filter((t) => t.status === 'NEW').length,
      unassigned: open.filter((t) => !t.agent).length,
      open: open.length,
      inProgress: all.filter((t) => t.status === 'IN_PROGRESS').length,
      awaitingCustomer: all.filter((t) => t.status === 'AWAITING_CUSTOMER').length,
      awaitingInternal: all.filter((t) => t.status === 'AWAITING_INTERNAL').length,
      escalated: all.filter((t) => t.status === 'ESCALATED').length,
      resolved: done.length,
      reopened: all.filter((t) => t.status === 'REOPENED' || t.events.some((e) => e.label.startsWith('Reopened'))).length,
      resolutionRate: all.length ? Math.round((done.length / all.length) * 1000) / 10 : 0,
      avgFirstResponse: avg(all.filter((t) => t.firstResponseMinutes != null).map((t) => t.firstResponseMinutes)),
      avgResolution: avg(done.map((t) => t.resolutionMinutes)),
      overdue: open.filter(overdue).length,
      satisfaction: ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : null,
      ratings: ratings.length,
      mix: [
        { label: 'Trade accounts', value: byType('TRADE') },
        { label: 'Regular customers', value: byType('REGULAR') },
        { label: 'Guests', value: byType('GUEST') },
      ],
    };
  },
  async urgent() {
    await delay(220);
    return tickets.items
      .filter((t) => OPEN.includes(t.status) && (['CRITICAL', 'URGENT'].includes(t.priority) || ['BREACHED', 'DUE_SOON'].includes(slaFor(t).state)))
      .map(row)
      .sort((a, b) => (a.sla.minutesLeft ?? 1e9) - (b.sla.minutesLeft ?? 1e9))
      .slice(0, 6);
  },
  async workload() {
    await delay(220);
    return agents.map((a) => {
      const mine = tickets.items.filter((t) => t.agent === a.name);
      const active = mine.filter((t) => OPEN.includes(t.status));
      return { ...a, active: active.length, urgent: active.filter((t) => ['CRITICAL', 'URGENT'].includes(t.priority)).length };
    });
  },
  /** Daily volume for the last 14 days and SLA by category. */
  async analytics() {
    await delay(300);
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(MOCK_NOW - (13 - i) * 86400000);
      const key = d.toISOString().slice(0, 10);
      return { label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' }), value: tickets.items.filter((t) => t.createdAt.startsWith(key)).length };
    });
    const total = tickets.items.length;
    const byCategory = categories
      .map((c) => {
        const list = tickets.items.filter((t) => t.categoryId === c.id);
        const done = list.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status));
        const met = done.filter((t) => slaFor(t).state === 'MET').length;
        return { id: c.id, name: c.name, count: list.length, share: total ? Math.round((list.length / total) * 100) : 0, slaRate: done.length ? Math.round((met / done.length) * 100) : null };
      })
      .filter((c) => c.count)
      .sort((a, b) => b.count - a.count);
    const byPriority = PRIORITIES.map((p) => ({ label: p, value: tickets.items.filter((t) => t.priority === p).length }));
    return { days, byCategory, byPriority };
  },

  async get(id) {
    await delay(260);
    const t = await getRaw(id);
    return { ...row(clone(t)), customer360: customer360(t), records: linkedRecords(t) };
  },
  /** Queue beside the workspace: open tickets, most urgent first. */
  async queue() {
    await delay(200);
    return tickets.items
      .filter((t) => OPEN.includes(t.status))
      .map(row)
      .sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority))
      .map(({ id, number, subject, priority, status, customer, agent, sla: s }) => ({ id, number, subject, priority, status, customer, agent, sla: s }));
  },

  // ------------------------------------------------------------------ workflow actions
  /** Accepting starts the SLA clock. With the duplicate lock on, a ticket is accepted once. */
  async accept(id, { message = '', assignTo = ACTOR } = {}) {
    const t = await getRaw(id);
    if (t.status !== 'NEW') throw fail('ALREADY_ACCEPTED', `Already accepted${t.agent ? ` by ${t.agent}` : ''}.`, 409);
    return change(
      id,
      (cur) => ({
        status: assignTo ? 'ASSIGNED' : 'ACCEPTED',
        agent: assignTo || null,
        firstResponseMinutes: message ? Math.round((MOCK_NOW - Date.parse(cur.createdAt)) / MINUTE) : cur.firstResponseMinutes,
        messages: message ? [...cur.messages, { id: `m-${cur.messages.length + 1}`, kind: 'AGENT', author: ACTOR, at: now(), body: message }] : cur.messages,
      }),
      assignTo ? `Accepted and assigned to ${assignTo}` : 'Accepted',
    );
  },
  async assign(id, agentName) {
    const a = agents.find((x) => x.name === agentName);
    if (!a) throw fail('VALIDATION_FAILED', 'Choose an agent.');
    if (a.availability === 'OUT_OF_OFFICE') throw fail('AGENT_UNAVAILABLE', `${a.name} is out of office.`);
    return change(id, (cur) => ({ agent: a.name, status: ['NEW', 'ACCEPTED'].includes(cur.status) ? 'ASSIGNED' : cur.status }), `Assigned to ${a.name}`);
  },
  /** Send a reply. `awaitCustomer` pauses the SLA until the customer answers. */
  async reply(id, { body, awaitCustomer = false }) {
    if (!body?.trim()) throw fail('VALIDATION_FAILED', 'Write a reply first.');
    const t = await getRaw(id);
    if (['CLOSED'].includes(t.status)) throw fail('CLOSED', 'Reopen the ticket to reply.');
    return change(
      id,
      (cur) => ({
        messages: [...cur.messages, { id: `m-${cur.messages.length + 1}`, kind: 'AGENT', author: ACTOR, at: now(), body: body.trim() }],
        status: awaitCustomer ? 'AWAITING_CUSTOMER' : ['NEW', 'ACCEPTED', 'ASSIGNED', 'REOPENED'].includes(cur.status) ? 'IN_PROGRESS' : cur.status,
        awaitingSince: awaitCustomer ? now() : null,
        agent: cur.agent ?? ACTOR,
        firstResponseMinutes: cur.firstResponseMinutes ?? Math.round((MOCK_NOW - Date.parse(cur.createdAt)) / MINUTE),
        draft: '',
      }),
      awaitCustomer ? 'Reply sent; awaiting customer' : 'Reply sent to customer',
    );
  },
  async saveDraft(id, body) {
    await tickets.update(id, { draft: body });
  },
  /** Internal notes are never shown to the customer. */
  async addNote(id, { body, mentions = [] }) {
    if (!body?.trim()) throw fail('VALIDATION_FAILED', 'Write a note first.');
    return change(id, (cur) => ({ messages: [...cur.messages, { id: `m-${cur.messages.length + 1}`, kind: 'NOTE', author: ACTOR, at: now(), body: body.trim(), mentions }] }), mentions.length ? `Internal note added, mentioning ${mentions.join(', ')}` : 'Internal note added');
  },
  async changePriority(id, { priority, reason }) {
    if (!reason?.trim()) throw fail('VALIDATION_FAILED', 'Give a reason for the change.');
    const t = await getRaw(id);
    return change(id, { priority }, `Priority changed from ${t.priority.toLowerCase()} to ${priority.toLowerCase()}: ${reason}`);
  },
  async transfer(id, { department, note }) {
    return change(id, { department, status: 'AWAITING_INTERNAL' }, `Transferred to ${department}${note ? `: ${note}` : ''}`);
  },
  async escalate(id, { department, reason }) {
    if (!reason?.trim()) throw fail('VALIDATION_FAILED', 'Give the reason for escalating.');
    return change(id, { department, status: 'ESCALATED' }, `Escalated to ${department}: ${reason}`);
  },
  async requestInfo(id, { items, message }) {
    if (!items?.trim()) throw fail('VALIDATION_FAILED', 'Say what information you need.');
    return change(
      id,
      (cur) => ({ status: 'AWAITING_CUSTOMER', awaitingSince: now(), messages: [...cur.messages, { id: `m-${cur.messages.length + 1}`, kind: 'AGENT', author: ACTOR, at: now(), body: message || `Please send: ${items}` }] }),
      `Information requested: ${items}`,
    );
  },
  /** Resolving never triggers a refund or credit note; those have their own approvals. */
  async resolve(id, { outcome, summary }) {
    if (!summary?.trim()) throw fail('VALIDATION_FAILED', 'Summarise the resolution for the customer.');
    return change(id, (cur) => ({ status: 'RESOLVED', resolvedAt: now(), resolutionMinutes: Math.round((MOCK_NOW - Date.parse(cur.createdAt)) / MINUTE), resolution: { outcome, summary } }), `Resolved: ${outcome}`);
  },
  async close(id, { reason, note }) {
    const t = await getRaw(id);
    if (t.status !== 'RESOLVED' && ['CRITICAL', 'URGENT'].includes(t.priority)) throw fail('FORBIDDEN', 'Resolve critical and urgent tickets before closing them.', 403);
    if (t.status !== 'RESOLVED' && !note?.trim()) throw fail('VALIDATION_FAILED', 'Explain why an unresolved ticket is being closed.');
    return change(id, { status: 'CLOSED' }, `Closed: ${reason}${note ? ` (${note})` : ''}`);
  },
  /** Reopening keeps every message and the earlier resolution. */
  async reopen(id, { reason }) {
    if (!reason?.trim()) throw fail('VALIDATION_FAILED', 'Give the reason for reopening.');
    return change(id, { status: 'REOPENED' }, `Reopened: ${reason}`);
  },

  // ------------------------------------------------------------------ create (177)
  async parties(type) {
    await delay(160);
    return parties.filter((p) => p.type === type).map(({ id, code, name, company, email }) => ({ id, code, name, company, email }));
  },
  async customerRecords(customerId) {
    await delay(160);
    const theirOrders = orders.filter((o) => o.customer.id === customerId);
    return {
      orders: theirOrders.map((o) => ({ orderNumber: o.orderNumber, invoiceNumber: o.invoiceNumber })),
      quotations: quotations.filter((q) => q.customer?.id === customerId).map((q) => ({ number: q.number })),
    };
  },
  /** An open ticket already about this order (the duplicate warning in design 224). */
  async duplicateFor(orderNumber) {
    if (!orderNumber) return null;
    const t = tickets.items.find((x) => x.links.orderNumber === orderNumber && OPEN.includes(x.status));
    return t ? { id: t.id, number: t.number } : null;
  },
  async create(input, { notify = true } = {}) {
    await delay(420);
    if (!input.customerId) throw fail('VALIDATION_FAILED', 'Choose the customer.');
    if (!input.subject?.trim()) throw fail('VALIDATION_FAILED', 'Enter a subject.');
    if (!input.description?.trim()) throw fail('VALIDATION_FAILED', 'Describe the request.');
    const p = parties.find((x) => x.id === input.customerId);
    const category = categories.find((c) => c.id === input.categoryId) ?? categories[0];
    const order = input.orderNumber ? orders.find((o) => o.orderNumber === input.orderNumber) : null;
    const seq = 915 + tickets.items.length - ticketSeed.length;
    const t = {
      id: mockId('0604', 900 + seq),
      number: ref('TKT', seq),
      subject: input.subject.trim(),
      customer: { id: p.id, code: p.code, type: p.type, name: p.name, company: p.company, email: input.email || p.email, phone: p.phone },
      categoryId: category.id,
      subcategory: input.subcategory || category.subcategories[0],
      department: category.department,
      priority: input.priority,
      channel: input.channel || 'PHONE',
      status: input.agent ? 'ASSIGNED' : 'ACCEPTED',
      agent: input.agent || null,
      createdAt: now(),
      firstResponseMinutes: null,
      resolutionMinutes: null,
      resolvedAt: null,
      awaitingSince: null,
      links: { orderNumber: order?.orderNumber ?? null, invoiceNumber: order?.invoiceNumber ?? null, trackingNumber: order?.delivery.trackingNumber ?? null, quotationNumber: input.quotationNumber || null, returnNumber: null, refundNumber: null, creditNoteNumber: null, productId: null },
      messages: [{ id: 'm-1', kind: 'CUSTOMER', author: `${p.name} (logged by ${ACTOR})`, at: now(), body: input.description.trim() }],
      attachments: [],
      events: [event(`Created on behalf of the customer${notify ? '; customer emailed' : ''}`), ...(input.agent ? [event(`Assigned to ${input.agent}`)] : [])],
      feedback: null,
      draft: '',
      resolution: null,
    };
    return row(await tickets.create(t));
  },

  // ------------------------------------------------------------------ agents (191, 215)
  async listAgents() {
    return mock.workload();
  },
  async getAgent(id) {
    await delay(220);
    const a = agents.find((x) => x.id === id);
    if (!a) throw fail('NOT_FOUND', 'That agent no longer exists.', 404);
    const mine = tickets.items.filter((t) => t.agent === a.name);
    const done = mine.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status));
    const ratings = mine.filter((t) => t.feedback).map((t) => t.feedback.rating);
    return {
      ...a,
      active: mine.filter((t) => OPEN.includes(t.status)).length,
      urgent: mine.filter((t) => OPEN.includes(t.status) && ['CRITICAL', 'URGENT'].includes(t.priority)).length,
      resolved: done.length,
      slaRate: done.length ? Math.round((done.filter((t) => slaFor(t).state === 'MET').length / done.length) * 100) : null,
      avgResponse: avg(mine.filter((t) => t.firstResponseMinutes != null).map((t) => t.firstResponseMinutes)),
      satisfaction: ratings.length ? (ratings.reduce((x, y) => x + y, 0) / ratings.length).toFixed(1) : null,
      ratings: ratings.length,
      tickets: mine.filter((t) => OPEN.includes(t.status)).map(row),
    };
  },
  async setAvailability(id, availability) {
    await delay(260);
    const a = agents.find((x) => x.id === id);
    a.availability = availability;
    return clone(a);
  },

  // ------------------------------------------------------------------ categories (192, 216)
  async listCategories() {
    await delay(220);
    return categories.map((c) => ({ ...c, tickets: tickets.items.filter((t) => t.categoryId === c.id).length, open: tickets.items.filter((t) => t.categoryId === c.id && OPEN.includes(t.status)).length }));
  },
  async saveCategory(input) {
    await delay(320);
    if (!input.name?.trim()) throw fail('VALIDATION_FAILED', 'Enter a category name.');
    const subcategories = (input.subcategories ?? []).map((x) => x.trim()).filter(Boolean);
    if (input.id) {
      Object.assign(categories.find((c) => c.id === input.id), { name: input.name.trim(), department: input.department, subcategories, status: input.status });
      return input.id;
    }
    const c = { id: mockId('0601', 900 + categories.length), name: input.name.trim(), department: input.department, subcategories, status: 'ACTIVE' };
    categories.push(c);
    return c.id;
  },
  activeCategories: async () => categories.filter((c) => c.status === 'ACTIVE').map(clone),

  // ------------------------------------------------------------------ templates (193, 217)
  async listTemplates() {
    await delay(200);
    return clone(templates);
  },
  async saveTemplate(input) {
    await delay(320);
    if (!input.name?.trim() || !input.body?.trim()) throw fail('VALIDATION_FAILED', 'Enter a name and the message.');
    const body = { ...input, updatedAt: now(), updatedBy: ACTOR };
    if (input.id) Object.assign(templates.find((x) => x.id === input.id), body);
    else templates.unshift({ ...body, id: mockId('0603', 900 + templates.length), status: 'ACTIVE' });
  },
  /** Fills `{{ticket_id}}`, `{{customer_name}}`, `{{order_ref}}` and `{{agent_name}}`. */
  async renderTemplate(templateId, ticketId) {
    const tpl = templates.find((x) => x.id === templateId);
    const t = await getRaw(ticketId);
    const vars = { ticket_id: t.number, customer_name: t.customer.name.split(' ')[0], order_ref: t.links.orderNumber ?? 'your order', agent_name: t.agent ?? ACTOR };
    return tpl.body.replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] ?? m);
  },

  // ------------------------------------------------------------------ settings (194, 218)
  async settings() {
    await delay(200);
    return { ...clone(settings), sla: clone(sla) };
  },
  async saveSettings(next) {
    await delay(320);
    const { sla: matrix, ...rest } = next;
    Object.assign(settings, rest);
    if (matrix) {
      if (matrix.some((m) => !(m.firstResponse > 0) || !(m.resolution >= m.firstResponse))) throw fail('VALIDATION_FAILED', 'Each resolution target must be at least its first response target.');
      sla.splice(0, sla.length, ...matrix);
    }
    return mock.settings();
  },

  // ------------------------------------------------------------------ feedback, notifications
  async feedback({ rating = 'ALL' } = {}) {
    await delay(220);
    return tickets.items
      .filter((t) => t.feedback && (rating === 'ALL' || String(t.feedback.rating) === rating))
      .map((t) => ({ id: t.id, number: t.number, customer: t.customer, agent: t.agent, category: categoryOf(t)?.name, ...t.feedback }))
      .sort((a, b) => b.at.localeCompare(a.at));
  },
  async notifications() {
    await delay(200);
    return notifications.map((n) => {
      const t = tickets.items.find((x) => x.id === n.ticketId);
      return { ...n, ticket: { id: t.id, number: t.number, subject: t.subject, customer: t.customer.company ?? t.customer.name, priority: t.priority } };
    });
  },
  async markRead(ids) {
    await delay(160);
    notifications.forEach((n) => ids.includes(n.id) && (n.read = true));
  },

  async exportRows() {
    return tickets.items.map(row).map((t) => ({
      Ticket: t.number,
      Subject: t.subject,
      Customer: t.customer.company ?? t.customer.name,
      'Customer type': t.customer.type,
      Category: t.category.name,
      Priority: t.priority,
      Status: t.status,
      Agent: t.agent ?? '',
      Created: t.createdAt,
      'SLA state': t.sla.state,
    }));
  },
};

export const supportService = defineService({ module: 'Support and tickets', phase: 'Phase 9', mock });
