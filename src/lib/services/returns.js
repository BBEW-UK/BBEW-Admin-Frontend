import { createCollection } from '@/lib/mock/collection';
import { returns as seed } from '@/lib/mock/commerce';
import { delay } from '@/lib/mock/delay';
import { addMoney, MOCK_NOW, mockId, mulMoney, ref, sumMoney, vatOf } from '@/lib/mock/seed';

import { ordersService } from './orders';
import { defineService } from './service';

/** RMA lifecycle (designs 161–164). Returned stock is never restocked automatically. */
export const RETURN_STATUSES = ['REQUESTED', 'APPROVED', 'AWAITING_RETURN', 'RECEIVED', 'INSPECTED', 'COMPLETED', 'REJECTED'];
export const RETURN_REASONS = ['Damaged in transit', 'Wrong item sent', 'Faulty on installation', 'No longer required', 'Ordered in error', 'Not as described'];
export const RETURN_METHODS = { COURIER_COLLECTION: 'Courier collection (DPD return)', CUSTOMER_DROP_OFF: 'Customer posts it back', TRADE_COUNTER: 'Trade counter drop-off' };
const ACTOR = 'Eleanor Wright';

const returns = createCollection(seed.map((r) => ({ ...r, history: r.history ?? [{ label: 'Return requested', at: r.requestedAt, by: r.customer.name }] })), {
  tabs: {
    OPEN: (r) => !['COMPLETED', 'REJECTED'].includes(r.status),
    ...Object.fromEntries(RETURN_STATUSES.map((s) => [s, (r) => r.status === s])),
  },
  search: (r) => [r.number, r.orderNumber, r.invoiceNumber, r.customer.name, r.customer.company, r.reason, ...r.lines.map((l) => l.sku)].filter(Boolean).join(' '),
});
const now = () => new Date(MOCK_NOW).toISOString();
const step = (label, note) => (r) => ({ history: [...r.history, { label, at: now(), by: ACTOR, note }] });
let seq = 120;

const mock = {
  list: (query) => returns.list(query),
  counts: (query) => returns.counts(query),
  get: (id) => returns.get(id),
  async summary() {
    await delay(220);
    const all = returns.items;
    return {
      open: all.filter((r) => !['COMPLETED', 'REJECTED'].includes(r.status)).length,
      pendingInspection: all.filter((r) => r.status === 'RECEIVED').length,
      value: sumMoney(all.filter((r) => r.status !== 'REJECTED').map((r) => r.valueIncVat)),
      completed: all.filter((r) => r.status === 'COMPLETED').length,
      requested: all.filter((r) => r.status === 'REQUESTED').length,
    };
  },
  /** Delivered orders a return can be raised against (design 162). */
  async eligibleOrders() {
    const list = await ordersService.list({ tab: 'DELIVERED' });
    return list;
  },
  async create({ orderId, reason, method, comment, lines }) {
    const order = await ordersService.get(orderId);
    const chosen = order.lines
      .map((l) => ({ ...l, returnQuantity: lines.find((x) => x.productId === l.productId)?.quantity ?? 0, condition: null }))
      .filter((l) => l.returnQuantity > 0);
    if (chosen.length === 0) throw new Error('Choose at least one item to return.');
    const valueExVat = sumMoney(chosen.map((l) => mulMoney(l.unitPriceExVat, l.returnQuantity)));
    seq += 1;
    return returns.create({
      id: mockId('0109', 500 + seq), number: ref('RMA', seq), orderId: order.id, orderNumber: order.orderNumber, invoiceNumber: order.invoiceNumber,
      customer: order.customer, status: 'REQUESTED', reason, customerComment: comment || '', lines: chosen,
      valueExVat, valueIncVat: addMoney(valueExVat, vatOf(valueExVat)), returnMethod: method, returnTracking: null,
      requestedAt: now(), evidence: [], restockQuantity: null,
      history: [{ label: 'Return raised by staff', at: now(), by: ACTOR }],
    });
  },
  async approve(id, { method, tracking, note }) {
    return returns.update(id, (r) => ({ status: tracking ? 'AWAITING_RETURN' : 'APPROVED', returnMethod: method ?? r.returnMethod, returnTracking: tracking || null, ...step('Return approved', note)(r) }));
  },
  async reject(id, reason, note) {
    return returns.update(id, (r) => ({ status: 'REJECTED', rejectionReason: reason, ...step(`Rejected: ${reason}`, note)(r) }));
  },
  async markReceived(id) {
    return returns.update(id, (r) => ({ status: 'RECEIVED', receivedAt: now(), ...step('Parcel received at Trafford Park')(r) }));
  },
  /** Grade each unit (design 164). Only the sellable quantity goes back into stock, and only when staff confirm. */
  async inspect(id, { sellable, quarantined, damaged, note }) {
    return returns.update(id, (r) => ({
      status: 'INSPECTED',
      inspection: { sellable, quarantined, damaged, note, at: now(), by: ACTOR },
      restockQuantity: sellable,
      lines: r.lines.map((l) => ({ ...l, condition: damaged > 0 ? 'DAMAGED' : quarantined > 0 ? 'FAULTY' : 'RESALEABLE' })),
      ...step(`Inspected: ${sellable} sellable, ${quarantined} quarantined, ${damaged} damaged`, note)(r),
    }));
  },
  async complete(id) {
    return returns.update(id, (r) => ({ status: 'COMPLETED', ...step('Return completed')(r) }));
  },
};

export const returnsService = defineService({ module: 'Returns', phase: 'Phase 6', mock });
