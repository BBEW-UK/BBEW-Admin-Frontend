import { commerceProducts, creditNotes, orders, parties, quotations, refunds, returns, staffNames } from './commerce';
import { createSeed, mockId, ref } from './seed';

/** Support and tickets (designs 175–224). Sample data until the support API exists. */
const s = createSeed(20261224);

export const TICKET_STATUSES = ['NEW', 'ACCEPTED', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_INTERNAL', 'ESCALATED', 'RESOLVED', 'CLOSED', 'REOPENED'];
export const PRIORITIES = ['CRITICAL', 'URGENT', 'HIGH', 'NORMAL', 'LOW'];
export const CHANNELS = ['EMAIL', 'PHONE', 'WEB_FORM', 'TRADE_PORTAL'];
export const DEPARTMENTS = ['Customer support', 'Trade support', 'Technical support', 'Product management', 'Logistics', 'Warehouse', 'Finance', 'Sales', 'Senior management'];

/** Response and resolution targets in business minutes. */
export const slaMatrix = [
  { priority: 'CRITICAL', firstResponse: 60, resolution: 240, pauseOnCustomer: true },
  { priority: 'URGENT', firstResponse: 120, resolution: 240, pauseOnCustomer: true },
  { priority: 'HIGH', firstResponse: 240, resolution: 960, pauseOnCustomer: true },
  { priority: 'NORMAL', firstResponse: 480, resolution: 2880, pauseOnCustomer: true },
  { priority: 'LOW', firstResponse: 1440, resolution: 2880, pauseOnCustomer: true },
];

export const ticketCategories = [
  ['General enquiry', 'Customer support', ['Opening hours', 'Account question', 'Other']],
  ['Account support', 'Customer support', ['Login problem', 'Change details', 'Close account']],
  ['Trade account support', 'Trade support', ['Credit limit', 'Price list', 'Add a user']],
  ['Product specifications', 'Technical support', ['Datasheet request', 'Compliance certificate', 'Compatibility']],
  ['Technical support', 'Technical support', ['Installation', 'Fault finding', 'Dimming']],
  ['Product availability', 'Product management', ['Lead time', 'Discontinued item', 'Alternative product']],
  ['Order support', 'Customer support', ['Change order', 'Cancel order', 'Missing item']],
  ['Delivery and tracking', 'Logistics', ['Delivery window change', 'Courier delay', 'Failed delivery']],
  ['Payment support', 'Finance', ['Card declined', 'Bank transfer', 'Duplicate charge']],
  ['Invoice support', 'Finance', ['Invoice copy', 'VAT query', 'Remittance']],
  ['Quotation support', 'Sales', ['Revision request', 'Expiry extension', 'Convert to order']],
  ['Return request', 'Warehouse', ['Damaged in transit', 'Wrong item', 'Not needed']],
  ['Refund support', 'Finance', ['Refund timing', 'Partial refund']],
  ['Credit note support', 'Finance', ['Apply credit', 'Credit note copy']],
  ['Warranty support', 'Technical support', ['Warranty claim', 'Manufacturer return']],
  ['Complaint', 'Senior management', ['Service', 'Product quality', 'Delivery']],
  ['Other', 'Customer support', ['Other']],
].map(([name, department, subcategories], i) => ({ id: mockId('0601', i + 1), name, department, subcategories, status: i === 16 && s.chance(0.5) ? 'INACTIVE' : 'ACTIVE' }));

/** Agents are staff users; the first is the signed-in mock user. */
export const agents = [
  ['Eleanor Wright', 'Customer and trade support', 'AVAILABLE'],
  ['Sarah Jenkins', 'Trade support', 'AVAILABLE'],
  ['James Harrison', 'Technical support', 'BUSY'],
  ['Priya Shah', 'Finance', 'OUT_OF_OFFICE'],
].map(([name, department, availability], i) => ({
  id: mockId('0602', i + 1),
  name,
  email: `${name.toLowerCase().replace(' ', '.')}@bbew.co.uk`,
  department,
  availability,
  role: ['Owner', 'Trade desk', 'Supervisor', 'Sales / Account'][i],
  maxActive: 20,
}));

export const responseTemplates = [
  ['Delivery window confirmation', 'Delivery and tracking', 'Your delivery for {{order_ref}} ({{ticket_id}})', 'Hello {{customer_name}},\n\nWe have asked the courier to deliver {{order_ref}} in the afternoon slot. You will get a tracking update by email.\n\nKind regards,\n{{agent_name}}'],
  ['Technical datasheet dispatch', 'Technical support', 'Datasheet for your enquiry ({{ticket_id}})', 'Hello {{customer_name}},\n\nPlease find the verified datasheet attached. Let us know if you need the compliance certificate too.\n\n{{agent_name}}'],
  ['Invoice copy', 'Invoice support', 'Copy of your VAT invoice ({{ticket_id}})', 'Hello {{customer_name}},\n\nA copy of your VAT invoice is attached.\n\n{{agent_name}}'],
  ['Request photographs', 'Return request', 'Photographs needed for {{order_ref}}', 'Hello {{customer_name}},\n\nPlease upload clear photographs of the outer carton and product label so we can process your return.\n\n{{agent_name}}'],
  ['Quotation revision received', 'Quotation support', 'We are revising your quotation ({{ticket_id}})', 'Hello {{customer_name}},\n\nWe have passed your revision request to the sales team and will send the updated quotation shortly.\n\n{{agent_name}}'],
  ['Resolution confirmation', 'General enquiry', 'Your support request {{ticket_id}} is resolved', 'Hello {{customer_name}},\n\nWe have marked your request as resolved. Reply to this email within 7 days if you need anything else.\n\n{{agent_name}}'],
].map(([name, category, subject, body], i) => ({ id: mockId('0603', i + 1), name, category, subject, body, status: i === 5 && s.chance(0.3) ? 'INACTIVE' : 'ACTIVE', updatedAt: s.isoAgo(s.int(20, 900)), updatedBy: s.pick(staffNames.slice(0, 4)) }));

export const supportSettings = {
  supportEmail: 'support@bbew.co.uk',
  hours: 'Monday to Friday 08:00 to 17:30, Europe/London',
  duplicateLock: true,
  autoCloseDays: 7,
  attachmentLimitMb: 10,
  allowedFileTypes: 'PDF, JPG, PNG, WebP',
  feedbackRequest: true,
  notifyOnNewTicket: true,
};

// -------------------------------------------------------------------------- Tickets

const SUBJECTS = {
  'Delivery and tracking': ['Site delivery window change', 'Courier has not arrived', 'Delivery left at wrong address', 'Tracking not updating'],
  'Product specifications': ['Compliance certificate request', 'Datasheet for downlight', 'IP rating confirmation', 'Fire rating question'],
  'Technical support': ['Dimmer flicker with LED lamps', 'RCBO tripping on install', 'Consumer unit wiring guide'],
  'Invoice support': ['VAT invoice copy request', 'Invoice address correction', 'Remittance advice query'],
  'Payment support': ['Card payment declined', 'Charged twice', 'Bank transfer not matched'],
  'Quotation support': ['Revise quantities on quotation', 'Extend quotation expiry', 'Quotation pricing query'],
  'Return request': ['Damaged consumer unit in transit', 'Wrong cable size delivered', 'Return unused stock'],
  'Refund support': ['When will my refund arrive', 'Partial refund query'],
  'Trade account support': ['Credit limit increase', 'Add a user to trade account'],
  'Order support': ['Change order before dispatch', 'Item missing from order'],
  'Product availability': ['Lead time for armoured cable', 'Alternative to discontinued fitting'],
  Complaint: ['Repeated late deliveries'],
  'Warranty support': ['Faulty emergency bulkhead'],
  'Credit note support': ['Apply credit note to invoice'],
  'General enquiry': ['Trade counter opening hours'],
};
const CATEGORY_WEIGHTS = Object.keys(SUBJECTS).map((c) => [c, ['Delivery and tracking', 'Product specifications', 'Technical support', 'Invoice support'].includes(c) ? 6 : 2]);
const STATUS_WEIGHTS = [['NEW', 5], ['ACCEPTED', 2], ['ASSIGNED', 3], ['IN_PROGRESS', 8], ['AWAITING_CUSTOMER', 6], ['AWAITING_INTERNAL', 4], ['ESCALATED', 3], ['RESOLVED', 14], ['CLOSED', 12], ['REOPENED', 2]];
const PRIORITY_WEIGHTS = [['CRITICAL', 1], ['URGENT', 3], ['HIGH', 5], ['NORMAL', 9], ['LOW', 3]];
const CUSTOMER_LINES = {
  'Delivery and tracking': 'Could the delivery for {order} come after 13:00? The site is closed in the morning.',
  'Product specifications': 'Can you send the compliance certificate and datasheet for {sku}?',
  'Technical support': 'We are seeing flicker with {sku} on a trailing-edge dimmer. Any advice?',
  'Invoice support': 'Please send a copy of {invoice} with our PO reference on it.',
  'Return request': 'The item from {order} arrived with a cracked cover. Photos to follow.',
};

const HOUR = 60;
const agentNames = agents.map((a) => a.name);

export const tickets = Array.from({ length: 64 }, (_, i) => {
  const status = i < 3 ? ['IN_PROGRESS', 'AWAITING_INTERNAL', 'NEW'][i] : s.weighted(STATUS_WEIGHTS);
  const categoryName = s.weighted(CATEGORY_WEIGHTS);
  const category = ticketCategories.find((c) => c.name === categoryName);
  const order = s.chance(0.75) ? orders[s.int(0, orders.length - 1)] : null;
  const party = order ? parties.find((p) => p.id === order.customer.id) ?? s.pick(parties) : s.pick(parties);
  const priority = i === 0 ? 'URGENT' : s.weighted(PRIORITY_WEIGHTS);
  const createdMinutes = i < 3 ? [100, 160, 40][i] : s.int(30, 24 * 30 * HOUR);
  const createdAt = s.isoAgo(createdMinutes / 60);
  const assigned = !['NEW'].includes(status) && !(status === 'ACCEPTED' && s.chance(0.5));
  const agent = assigned ? (i === 0 ? 'Eleanor Wright' : s.pick(agentNames)) : null;
  const unassigned = status === 'ACCEPTED' && !agent;
  const product = s.pick(commerceProducts);
  const subject = s.pick(SUBJECTS[categoryName]);
  const sla = slaMatrix.find((x) => x.priority === priority);
  const responded = !['NEW'].includes(status);
  const firstResponseMinutes = responded ? Math.min(createdMinutes - 1, s.int(5, Math.max(6, Math.round(sla.firstResponse * 1.3)))) : null;
  const done = ['RESOLVED', 'CLOSED'].includes(status);
  const resolutionMinutes = done ? Math.min(createdMinutes - 1, s.int(30, Math.round(sla.resolution * 1.2))) : null;
  const ret = order ? returns.find((r) => r.orderNumber === order.orderNumber) : null;
  const refund = order ? refunds.find((r) => r.orderNumber === order.orderNumber) : null;
  const creditNote = refund ? creditNotes.find((c) => c.refundNumber === refund.number) : null;
  const quotation = categoryName === 'Quotation support' ? s.pick(quotations) : order?.quotationNumber ? quotations.find((q) => q.number === order.quotationNumber) : null;
  const firstLine = (CUSTOMER_LINES[categoryName] ?? 'Please can you help with {order}?')
    .replace('{order}', order ? order.orderNumber : 'my account')
    .replace('{sku}', product.sku)
    .replace('{invoice}', order?.invoiceNumber ?? 'my last invoice');
  const messages = [{ id: `m${i}-1`, kind: 'CUSTOMER', author: party.name, at: createdAt, body: firstLine }];
  const events = [{ at: createdAt, by: party.name, label: `Ticket created by ${s.pick(['email', 'web form', 'phone call'])}` }];
  if (responded) {
    const acceptedAt = s.isoAgo((createdMinutes - Math.min(firstResponseMinutes, 4)) / 60);
    events.unshift({ at: acceptedAt, by: agent ?? 'Eleanor Wright', label: agent ? `Accepted and assigned to ${agent}` : 'Accepted' });
    if (agent && firstResponseMinutes != null) {
      const at = s.isoAgo((createdMinutes - firstResponseMinutes) / 60);
      if (s.chance(0.5)) {
        messages.push({ id: `m${i}-n`, kind: 'NOTE', author: agent, at, body: 'Checked with the warehouse; waiting on confirmation from the courier.' });
        events.unshift({ at, by: agent, label: 'Internal note added' });
      }
      messages.push({ id: `m${i}-2`, kind: 'AGENT', author: agent, at, body: `Hello ${party.name.split(' ')[0]}, thanks for getting in touch. We are looking into this now.` });
      events.unshift({ at, by: agent, label: 'Reply sent to customer' });
    }
  }
  if (status === 'ESCALATED') events.unshift({ at: s.isoAgo(createdMinutes / 120), by: agent, label: `Escalated to ${s.pick(['Finance', 'Technical support', 'Senior management'])}` });
  if (done) events.unshift({ at: s.isoAgo((createdMinutes - resolutionMinutes) / 60), by: agent, label: 'Resolved' });
  if (status === 'CLOSED') events.unshift({ at: s.isoAgo(Math.max(0.5, (createdMinutes - resolutionMinutes) / 60 - 24 * 7)), by: 'System', label: 'Closed after 7 days without a reply' });
  if (status === 'REOPENED') events.unshift({ at: s.isoAgo(2), by: party.name, label: 'Reopened by customer reply' });

  return {
    id: mockId('0604', i + 1),
    number: ref('TKT', 914 - i),
    subject: order && categoryName === 'Delivery and tracking' ? `${subject} (${order.orderNumber})` : subject,
    customer: { id: party.id, code: party.code, type: party.type, name: party.name, company: party.company, email: party.email, phone: party.phone },
    categoryId: category.id,
    subcategory: s.pick(category.subcategories),
    department: category.department,
    priority,
    channel: s.pick(CHANNELS),
    status,
    agent: unassigned ? null : agent,
    createdAt,
    firstResponseMinutes,
    resolutionMinutes,
    resolvedAt: done ? s.isoAgo((createdMinutes - resolutionMinutes) / 60) : null,
    awaitingSince: status === 'AWAITING_CUSTOMER' ? s.isoAgo(s.int(1, 40)) : null,
    links: {
      orderNumber: order?.orderNumber ?? null,
      invoiceNumber: order?.invoiceNumber ?? null,
      trackingNumber: order?.delivery.trackingNumber ?? null,
      quotationNumber: quotation?.number ?? null,
      returnNumber: ['Return request', 'Refund support', 'Credit note support'].includes(categoryName) ? ret?.number ?? null : null,
      refundNumber: ['Return request', 'Refund support', 'Credit note support'].includes(categoryName) ? refund?.number ?? null : null,
      creditNoteNumber: ['Return request', 'Refund support', 'Credit note support'].includes(categoryName) ? creditNote?.number ?? null : null,
      productId: ['Product specifications', 'Technical support', 'Warranty support', 'Product availability'].includes(categoryName) ? product.id : null,
    },
    messages,
    attachments: s.chance(0.4)
      ? [
          { id: `a${i}-1`, name: categoryName === 'Return request' ? 'Damaged_carton_01.jpg' : 'Site_photo.jpg', type: 'image', sizeKb: s.int(200, 3200), by: party.name },
          ...(order?.invoiceNumber && s.chance(0.5) ? [{ id: `a${i}-2`, name: `${order.invoiceNumber}.pdf`, type: 'pdf', sizeKb: 142, by: 'System' }] : []),
        ]
      : [],
    events,
    feedback: done && s.chance(0.6) ? { rating: s.weighted([[5, 7], [4, 3], [3, 1], [2, 0.4], [1, 0.3]]), comment: s.pick(['Fast reply, thank you.', 'Datasheet sent within 15 minutes.', 'Took a couple of days but sorted.', 'Courier still late, but support was helpful.', '']), at: s.isoAgo(Math.max(1, (createdMinutes - resolutionMinutes) / 60 - 2)) } : null,
    draft: '',
    resolution: done ? { outcome: s.pick(['Issue resolved', 'Information provided', 'Delivery window updated']), summary: 'Resolved by support.' } : null,
  };
});

export const notifications = [
  ['OVERDUE', 2],
  ['CUSTOMER_REPLY', 0],
  ['ESCALATED', 6],
  ['NEW_TICKET', 1],
  ['ASSIGNED', 3],
  ['FEEDBACK', 8],
].map(([kind, n], i) => ({ id: mockId('0605', i + 1), kind, ticketId: tickets[n].id, at: s.isoAgo(i * 1.5 + 0.2), read: i > 2 }));
