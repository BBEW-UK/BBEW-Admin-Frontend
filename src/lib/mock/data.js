/**
 * Deterministic sample data for mock mode. Seeded PRNG + fixed base date, so every
 * load produces the same records (no hydration mismatches, stable screenshots).
 *
 * Customers, Trade applications, staff and roles match the real API (the catalogue's
 * sample data is in catalogue.js). The other shapes
 * follow BBEW_BACKEND_CONTEXT.md (independent status fields, money as decimal strings,
 * VAT kept separate) and are PROVISIONAL until their backend modules exist.
 * docs/modules.md lists every field.
 */

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261211);
const pick = (list) => list[Math.floor(rand() * list.length)];
const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const money = (min, max) => (rand() * (max - min) + min).toFixed(2);

const BASE = Date.parse('2026-12-11T09:00:00.000Z');
const HOUR = 3600 * 1000;
const isoAgo = (hours) => new Date(BASE - hours * HOUR).toISOString();
const uuid = (prefix, n) => `0193f5e2-${prefix}-7000-8000-${String(n).padStart(12, '0')}`;

// ---------------------------------------------------------------------------- Order lines

// Provisional products with prices and stock, used only for the sample orders and the
// dashboard's low-stock count until the pricing and inventory phases ship. The
// catalogue screens use catalogue.js, which matches the real API.

const BRANDS = ['Hager', 'Schneider', 'MK Electric', 'Wago', 'Prysmian', 'Aurora', 'Click', 'ABB'];
const CATEGORY_PRODUCTS = [
  ['Cable', ['6242Y Twin & Earth 2.5mm² 100m', '6242Y Twin & Earth 1.5mm² 100m', 'SWA 3 Core 4mm² 50m', 'Flex 3183Y 1.0mm² 50m']],
  ['Consumer units', ['10 Way Dual RCD Consumer Unit', '18th Edition Garage Unit', 'Metal Enclosure 16 Way']],
  ['Circuit protection', ['32A Type B MCB', '40A 30mA RCBO', '63A 4 Pole Isolator', 'Surge Protection Device T2']],
  ['Wiring accessories', ['Double Socket 13A Switched', '2 Gang 2 Way Switch', 'Fused Spur 13A', 'USB-C Double Socket']],
  ['Lighting', ['LED Downlight Fire Rated 6W', 'IP65 Batten 5ft 40W', 'Emergency Bulkhead 3h']],
  ['Connectors', ['Lever Connector 3 Way (50)', 'Junction Box 30A', 'Wago 221 Assortment']],
];
const UNITS = { Cable: 'DRUM', 'Consumer units': 'EACH', 'Circuit protection': 'EACH', 'Wiring accessories': 'EACH', Lighting: 'EACH', Connectors: 'PACK' };
const PRODUCT_STATUSES = ['PUBLISHED', 'PUBLISHED', 'PUBLISHED', 'DRAFT', 'ARCHIVED'];
const VISIBILITY = ['PUBLIC', 'PUBLIC', 'PUBLIC', 'TRADE_ONLY', 'HIDDEN'];

let productNo = 0;
export const products = CATEGORY_PRODUCTS.flatMap(([category, names]) =>
  names.map((name) => {
    productNo += 1;
    const brand = pick(BRANDS);
    return {
      id: uuid('0001', productNo),
      sku: `BB-${category.slice(0, 3).toUpperCase()}-${String(1000 + productNo * 7)}`,
      name: `${brand} ${name}`,
      brand,
      category,
      sellingUnit: UNITS[category],
      priceExVat: category === 'Cable' ? money(45, 190) : money(2, 140),
      vatRate: '20.00',
      stockOnHand: rand() < 0.15 ? int(0, 6) : int(12, 640),
      lowStockThreshold: 10,
      status: pick(PRODUCT_STATUSES),
      visibility: pick(VISIBILITY),
      updatedAt: isoAgo(int(1, 600)),
    };
  }),
);

// ---------------------------------------------------------------------------- Customers & Trade

/*
 * Shapes follow the real API (BBEW-Backend docs/api/customers.md and
 * trade-applications.md): GET /admin/customer-accounts/:id and
 * GET /admin/trade-applications/:id. Accounts carry their members, addresses and status
 * history here; the service strips them for list responses, as the API does.
 */

const COMPANIES = ['Brightline Electrical Ltd', 'Northgate Contractors Ltd', 'Volt & Co Ltd', 'Harbour Installations Ltd', 'Keystone M&E Ltd', 'Pennine Power Services Ltd', 'Oakfield Builders Ltd', 'Severn Lighting Ltd'];
const APPLICANTS = ['Ridgeway Electrical Ltd', 'Castle Lighting Solutions Ltd', 'Moorland M&E Ltd', 'Swift Rewires Ltd', 'Apex Fire & Security Ltd', 'Greenfield Solar Ltd', 'Lakeside Maintenance Ltd', 'Union Street Electrics Ltd', 'Northern Data Cabling Ltd', 'Bramble Homes Ltd', 'Delta Controls UK Ltd', 'Fenwick Facilities Ltd'];
const FIRST = ['Amelia', 'Oliver', 'Isla', 'Jack', 'Sophie', 'Harry', 'Grace', 'Noah', 'Ruby', 'Leo', 'Freya', 'Arthur', 'Ava', 'George', 'Mia', 'Theo', 'Ella', 'Alfie', 'Lily', 'Oscar'];
const LAST = ['Hughes', 'Patel', 'Morgan', 'Davies', 'Clarke', 'Evans', 'Walker', 'Wright', 'Hall', 'Turner', 'Khan', 'Roberts', 'Price', 'Shaw', 'Lewis', 'Begum'];
const TOWNS = [['Leeds', 'LS1 4AP'], ['Manchester', 'M1 4BT'], ['Sheffield', 'S1 2HE'], ['Bristol', 'BS1 5TR'], ['Birmingham', 'B6 5RQ'], ['York', 'YO1 7HH'], ['Nottingham', 'NG1 5FS'], ['Cardiff', 'CF10 1EP']];
const STREETS = ['Station Road', 'High Street', 'Mill Lane', 'Church Street', 'Victoria Road', 'Park Avenue', 'Canal Wharf', 'Albion Street'];

let personSeq = 0;
function person() {
  personSeq += 1;
  const firstName = FIRST[personSeq % FIRST.length];
  const lastName = LAST[(personSeq * 7) % LAST.length];
  return {
    userId: uuid('0006', personSeq),
    email: `${firstName}.${lastName}${personSeq}@example.com`.toLowerCase(),
    firstName,
    lastName,
  };
}

const companyNumber = () => String(int(1000000, 15999999)).padStart(8, '0');
const vatNumber = () => `GB${int(100000000, 999999999)}`;
const phone = () => `0${int(113, 191)} ${int(100, 999)} ${int(1000, 9999)}`;

function address(n, contactName, companyName, createdAt) {
  const [townCity, postcode] = pick(TOWNS);
  return {
    id: uuid('0007', n),
    label: companyName ? 'Head office' : 'Home',
    contactName,
    companyName,
    line1: `${int(1, 220)} ${pick(STREETS)}`,
    line2: companyName && rand() < 0.4 ? `Unit ${int(1, 30)}` : null,
    townCity,
    county: null,
    postcode,
    countryCode: 'GB',
    phone: phone(),
    isDefaultBilling: true,
    isDefaultDelivery: true,
    createdAt,
    updatedAt: createdAt,
  };
}

function account({ n, accountType, name, company, accountStatus, tradeApplicationStatus, creditStatus, members, createdAt, suspendedReason }) {
  const statusHistory = suspendedReason
    ? [{ id: uuid('0008', n), fromStatus: 'ACTIVE', toStatus: 'SUSPENDED', reason: suspendedReason, changedById: uuid('0009', 2), changedAt: isoAgo(int(24, 400)) }]
    : [];
  return {
    id: uuid('0002', n),
    accountType,
    name,
    company,
    accountStatus,
    statusChangedAt: statusHistory[0]?.changedAt ?? null,
    tradeApplicationStatus,
    creditStatus,
    memberCount: members.length,
    createdAt,
    updatedAt: statusHistory[0]?.changedAt ?? createdAt,
    members: members.map((m, i) => ({ ...m, role: i === 0 ? 'OWNER' : 'BUYER', joinedAt: isoAgo(int(30, 3000)) })),
    addresses: [address(n, `${members[0].firstName} ${members[0].lastName}`, company?.tradingName ?? company?.legalName ?? null, createdAt)],
    statusHistory,
  };
}

const tradeAccounts = COMPANIES.map((legalName, i) => {
  const suspended = i === 3;
  return account({
    n: i + 1,
    accountType: 'TRADE',
    name: legalName.replace(/ Ltd$/, ''),
    company: { id: uuid('000a', i + 1), legalName, tradingName: legalName.replace(/ Ltd$/, ''), companyNumber: companyNumber(), vatNumber: vatNumber() },
    accountStatus: suspended ? 'SUSPENDED' : 'ACTIVE',
    tradeApplicationStatus: i === 6 ? 'SUSPENDED' : 'APPROVED',
    creditStatus: pick(['NOT_REQUESTED', 'PENDING', 'APPROVED', 'APPROVED']),
    members: Array.from({ length: int(1, 4) }, person),
    createdAt: isoAgo(int(400, 9000)),
    suspendedReason: suspended ? 'Account under review after a returned payment.' : null,
  });
});

const retailAccounts = Array.from({ length: 10 }, (_, i) => {
  const owner = person();
  return account({
    n: 100 + i,
    accountType: 'RETAIL',
    name: `${owner.firstName} ${owner.lastName}`,
    company: null,
    accountStatus: i === 7 ? 'SUSPENDED' : 'ACTIVE',
    tradeApplicationStatus: 'NOT_APPLIED',
    creditStatus: 'NOT_REQUESTED',
    members: [owner],
    createdAt: isoAgo(int(50, 6000)),
    suspendedReason: i === 7 ? 'Chargeback raised on two orders.' : null,
  });
});

const APP_STATUSES = ['PENDING', 'PENDING', 'PENDING', 'MORE_INFORMATION_REQUIRED', 'PENDING', 'REJECTED'];
const DOC_NAMES = ['certificate-of-incorporation.pdf', 'vat-registration.pdf', 'trade-reference.pdf', 'utility-bill.jpg', 'niceic-certificate.png'];
const STAFF_REVIEWER = { userId: uuid('0009', 2), email: 'sarah.jenkins@bbew.co.uk', firstName: 'Sarah', lastName: 'Jenkins' };

/** Retail accounts that applied for Trade; each carries one application. */
const applicantAccounts = APPLICANTS.map((legalName, i) => {
  const owner = person();
  const status = pick(APP_STATUSES);
  return account({
    n: 200 + i,
    accountType: 'RETAIL',
    name: `${owner.firstName} ${owner.lastName}`,
    company: null,
    accountStatus: 'ACTIVE',
    tradeApplicationStatus: status,
    creditStatus: 'NOT_REQUESTED',
    members: [owner],
    createdAt: isoAgo(int(400, 3000)),
  });
});

function documents(n, count, uploadedById, submittedAt) {
  return Array.from({ length: count }, (_, d) => {
    const fileName = DOC_NAMES[(n + d) % DOC_NAMES.length];
    return {
      id: uuid('000b', n * 10 + d),
      fileName,
      contentType: fileName.endsWith('.pdf') ? 'application/pdf' : fileName.endsWith('.png') ? 'image/png' : 'image/jpeg',
      sizeBytes: int(80_000, 2_400_000),
      uploadedAt: submittedAt,
      sha256: String(n * 10 + d).padStart(64, 'a'),
      uploadedById,
    };
  });
}

function application({ n, acct, legalName, status, submittedAt, decisions }) {
  const owner = acct.members[0];
  const docs = documents(n, int(1, 4), owner.userId, submittedAt);
  const tradingName = rand() < 0.6 ? legalName.replace(/ Ltd$/, '') : null;
  return {
    id: uuid('0004', n),
    accountId: acct.id,
    status,
    legalName,
    tradingName,
    companyNumber: companyNumber(),
    vatNumber: rand() < 0.8 ? vatNumber() : null,
    phone: phone(),
    businessDescription: pick([
      'Domestic and light commercial electrical installations across the region.',
      'Commercial lighting design and fit-out for offices and retail units.',
      'Fire alarm, emergency lighting and security systems.',
      'Solar PV and battery storage installations.',
      'Planned maintenance for housing associations.',
    ]),
    documentCount: docs.length,
    submittedAt,
    decidedAt: decisions.find((d) => ['APPROVED', 'REJECTED'].includes(d.decision))?.decidedAt ?? null,
    createdAt: submittedAt,
    companyId: null,
    submittedBy: { userId: owner.userId, email: owner.email, firstName: owner.firstName, lastName: owner.lastName },
    documents: docs,
    decisions,
  };
}

export const tradeApplications = [
  ...applicantAccounts.map((acct, i) => {
    const status = acct.tradeApplicationStatus;
    const submittedAt = isoAgo(int(3, 400));
    const decidedAt = isoAgo(2);
    const decisions =
      status === 'MORE_INFORMATION_REQUIRED'
        ? [{ id: uuid('000c', i + 1), decision: status, message: 'Please upload a VAT certificate dated within the last 12 months.', internalNote: 'VAT certificate looks out of date.', decidedBy: STAFF_REVIEWER, decidedAt }]
        : status === 'REJECTED'
          ? [{ id: uuid('000c', i + 1), decision: status, message: 'We could not verify the company with Companies House.', internalNote: 'Company number belongs to a dissolved company.', decidedBy: STAFF_REVIEWER, decidedAt }]
          : [];
    return application({ n: i + 1, acct, legalName: APPLICANTS[i], status, submittedAt, decisions });
  }),
  ...tradeAccounts.map((acct, i) => {
    const submittedAt = isoAgo(int(500, 9000));
    const app = application({
      n: 100 + i,
      acct,
      legalName: acct.company.legalName,
      status: 'APPROVED',
      submittedAt,
      decisions: [{ id: uuid('000c', 100 + i), decision: 'APPROVED', message: null, internalNote: null, decidedBy: STAFF_REVIEWER, decidedAt: submittedAt }],
    });
    return { ...app, tradingName: acct.company.tradingName, companyNumber: acct.company.companyNumber, vatNumber: acct.company.vatNumber, companyId: acct.company.id };
  }),
];

/** Every customer account (Trade first, then Retail), newest first like the API. */
export const customers = [...tradeAccounts, ...retailAccounts, ...applicantAccounts].sort((a, b) =>
  b.createdAt.localeCompare(a.createdAt),
);

/** People registered on the storefront who aren't members of any sample account yet. */
export const unattachedCustomerUsers = Array.from({ length: 4 }, person);

// ---------------------------------------------------------------------------- Staff & roles

/** The backend's permission catalogue (GET /admin/permissions), sorted by key. */
export const permissionCatalogue = [
  ['approvals:APPROVE', 'Approve or reject the changes sub-admins send for approval.'],
  ['approvals:VIEW', 'View the approval queue.'],
  ['catalogue:DELETE', 'Delete never-published products and unused categories, brands, tags, specifications and restricted ranges.'],
  ['catalogue:EDIT', 'Create and edit products (including visibility, media and relations), categories, brands, tags, specifications and restricted ranges; bulk edits.'],
  ['catalogue:EXPORT', 'Download the product catalogue as CSV.'],
  ['catalogue:PUBLISH', 'Publish, unpublish and archive products.'],
  ['catalogue:VIEW', 'View products, categories, brands, tags, specifications, restricted ranges, imports and search reports.'],
  ['catalogue_imports:APPROVE', 'Approve or reject the product changes in an uploaded CSV file.'],
  ['catalogue_imports:SUBMIT', 'Upload product CSV files for review, and cancel imports.'],
  ['carts:VIEW', 'View customers’ abandoned baskets (carts left with items).'],
  ['customers:ARCHIVE', 'Suspend, reactivate or close customer accounts.'],
  ['customers:EDIT', 'Add and remove customer account members.'],
  ['customers:VIEW', 'View customer accounts, their members, addresses and status history.'],
  ['inventory:EDIT', 'Adjust stock (goods received, stock counts, damage, corrections), transfer stock between warehouses, set incoming quantities and import stock CSVs.'],
  ['inventory:EXPORT', 'Download stock levels as CSV.'],
  ['inventory:VIEW', 'View warehouses, stock levels, stock movements and adjustment history.'],
  ['inventory_alerts:VIEW', 'Receive low-stock alert emails.'],
  ['inventory_settings:EDIT', 'Manage warehouses and low-stock thresholds.'],
  ['invoices:EDIT', 'Email invoices and credit notes to the customer again.'],
  ['invoices:EXPORT', 'Export invoices and credit notes as CSV.'],
  ['invoices:VIEW', 'View invoices and credit notes, and download their PDFs.'],
  ['order_alerts:VIEW', 'Receive an email for each new order.'],
  ['orders:EDIT', 'Confirm, fulfil and cancel orders, and add internal notes.'],
  ['orders:EXPORT', 'Export orders as CSV.'],
  ['orders:VIEW', 'View orders, their lines, addresses and history.'],
  ['orders_settings:EDIT', 'Change the delivery charge.'],
  ['payment_alerts:VIEW', 'Receive payment alerts: amount mismatches, duplicate payments, payments after cancellation, failed refunds.'],
  ['payments:EDIT', 'Check payments and refunds with the provider again, and retry webhook events.'],
  ['payments:VIEW', 'View payments, refunds, provider webhook events and the reconciliation report.'],
  ['pricing:EDIT', 'Edit prices and quantity breaks, price lists, customer groups and their members, account price lists and individually agreed prices; import price CSVs.'],
  ['pricing:EXPORT', 'Download price lists as CSV.'],
  ['pricing:VIEW', 'View price lists, customer groups, account prices and pricing previews.'],
  ['pricing_costs:EDIT', 'Set product cost prices.'],
  ['pricing_costs:VIEW', 'See product cost prices and margins (in pricing views and previews).'],
  ['promotions:EDIT', 'Create, edit and end promotions, basket offers and coupons.'],
  ['promotions:VIEW', 'View promotions and coupons.'],
  ['quote_alerts:VIEW', 'Receive emails when customers request, accept or decline quotes, ask for revisions or send messages.'],
  ['quotes:EDIT', 'Start quotes for Trade accounts, issue quote versions (prices, delivery, validity), message customers and cancel quotes.'],
  ['quotes:VIEW', 'View quotes, their versions and messages.'],
  ['refunds:CREATE', 'Refund orders and duplicate payments.'],
  ['roles:CREATE', 'Create custom roles.'],
  ['roles:DELETE', 'Delete custom roles that nobody holds.'],
  ['roles:EDIT', 'Rename roles and change their permissions.'],
  ['roles:VIEW', 'View roles and the permission catalogue.'],
  ['staff:CREATE', 'Create staff accounts and set their passwords (main admin only).'],
  ['staff:EDIT', 'Grant and remove staff roles.'],
  ['staff:VIEW', 'View staff users and their roles.'],
  ['trade_applications:APPROVE', 'Approve, reject or request more information on Trade applications; suspend or reinstate Trade access.'],
  ['trade_applications:VIEW', 'View Trade applications, their documents and decisions.'],
].map(([key, description]) => {
  const [resource, action] = key.split(':');
  return { key, resource, action, description };
});

const ALL_KEYS = permissionCatalogue.map((p) => p.key);
const ROLE_CREATED = isoAgo(24 * 10);

export const roles = [
  { templateKey: 'owner', name: 'Owner', description: 'Main Admin. Holds every permission. Cannot be edited or deleted.', permissions: ALL_KEYS },
  { templateKey: 'supervisor', name: 'Supervisor', description: 'Supervises day-to-day operations. Permissions pending BBEW confirmation.', permissions: [] },
  { templateKey: 'sales_account', name: 'Sales / Account', description: 'Sales and customer account staff. Permissions pending BBEW confirmation.', permissions: [] },
  { templateKey: 'product_content', name: 'Product / Content', description: 'Catalogue and content staff. Permissions pending BBEW confirmation.', permissions: [] },
  { templateKey: null, name: 'Trade desk', description: 'Reviews Trade applications and looks after Trade accounts.', permissions: ['customers:VIEW', 'trade_applications:APPROVE', 'trade_applications:VIEW'] },
  { templateKey: null, name: 'Office manager', description: 'Sub-admin who runs the office: orders, customers, catalogue and staff roles.', permissions: ['catalogue:EDIT', 'catalogue:VIEW', 'customers:EDIT', 'customers:VIEW', 'invoices:VIEW', 'orders:EDIT', 'orders:VIEW', 'roles:EDIT', 'roles:VIEW', 'staff:VIEW'] },
  { templateKey: null, name: 'Read only', description: 'Can see customers, applications and the catalogue but change nothing.', permissions: ['catalogue:VIEW', 'customers:VIEW', 'trade_applications:VIEW'] },
].map((role, i) => ({
  id: uuid('000d', i + 1),
  ...role,
  isOwner: role.templateKey === 'owner',
  isTemplate: role.templateKey !== null,
  assignedUserCount: 0,
  createdAt: ROLE_CREATED,
  updatedAt: ROLE_CREATED,
}));

const roleRef = (name, extra = {}) => {
  const role = roles.find((r) => r.name === name);
  return { id: role.id, name: role.name, templateKey: role.templateKey, grantedAt: ROLE_CREATED, expiresAt: null, active: true, ...extra };
};

/** Staff users (GET /admin/staff). The first one stands in for the signed-in mock user. */
export const staff = [
  { first: 'Eleanor', last: 'Wright', roles: [roleRef('Owner')] },
  { first: 'Sarah', last: 'Jenkins', roles: [roleRef('Trade desk')] },
  { first: 'James', last: 'Harrison', roles: [roleRef('Supervisor'), roleRef('Read only')] },
  { first: 'Priya', last: 'Shah', roles: [roleRef('Sales / Account'), roleRef('Trade desk')] },
  { first: 'Tom', last: 'Gallagher', roles: [roleRef('Product / Content')] },
  { first: 'Hannah', last: 'Moss', roles: [roleRef('Read only')] },
].map((s, i) => ({
  user: {
    id: i === 0 ? '0193f5e2-0000-7000-8000-000000000001' : uuid('0009', i + 1),
    email: `${s.first}.${s.last}@bbew.co.uk`.toLowerCase(),
    firstName: s.first,
    lastName: s.last,
    emailVerified: true,
    invitationPending: false,
    disabled: false,
    createdAt: isoAgo(24 * (40 - i * 5)),
  },
  isOwner: s.roles.some((r) => r.templateKey === 'owner' && r.active),
  roles: s.roles,
}));

for (const role of roles) {
  role.assignedUserCount = staff.filter((s) => s.roles.some((r) => r.id === role.id)).length;
}

// ---------------------------------------------------------------------------- Orders

const ORDER_STATUSES = ['PLACED', 'CONFIRMED', 'PROCESSING', 'READY_FOR_COLLECTION', 'DISPATCHED', 'DELAYED', 'DELIVERED', 'CANCELLED'];
const PAYMENT_FOR = { CANCELLED: 'REFUNDED', PLACED: 'PENDING' };

export const orders = Array.from({ length: 22 }, (_, i) => {
  const customer = pick(customers);
  const status = pick(ORDER_STATUSES);
  const lines = Array.from({ length: int(1, 4) }, () => {
    const p = pick(products);
    const quantity = int(1, 12);
    return {
      sku: p.sku,
      name: p.name,
      sellingUnit: p.sellingUnit,
      quantity,
      unitPriceExVat: p.priceExVat,
      lineTotalExVat: (Number(p.priceExVat) * quantity).toFixed(2),
    };
  });
  const subtotal = lines.reduce((sum, l) => sum + Number(l.lineTotalExVat), 0);
  return {
    id: uuid('0003', i + 1),
    orderNumber: `BB-${String(240310 + i * 13)}`,
    customer: { id: customer.id, name: customer.name, accountType: customer.accountType },
    placedAt: isoAgo(i * 5 + int(0, 4)),
    status,
    paymentStatus: PAYMENT_FOR[status] ?? 'PAID',
    fulfilmentStatus: status === 'DELIVERED' ? 'FULFILLED' : status === 'CANCELLED' ? 'NOT_REQUIRED' : 'UNFULFILLED',
    deliveryMethod: status === 'READY_FOR_COLLECTION' ? 'COLLECTION' : pick(['DELIVERY', 'DELIVERY', 'COLLECTION']),
    poReference: customer.accountType === 'TRADE' && rand() < 0.6 ? `PO-${int(10000, 99999)}` : null,
    subtotalExVat: subtotal.toFixed(2),
    vatAmount: (subtotal * 0.2).toFixed(2),
    totalIncVat: (subtotal * 1.2).toFixed(2),
    items: lines,
  };
});

// ---------------------------------------------------------------------------- Approval queue

/**
 * Changes waiting for the main admin. Only sub-admins' changes, and only those that touch
 * prices, discounts, what is on sale or money going out.
 */
export const approvalRequests = [
  ['PRICING', 'Trade price list: cable drums', 'Sarah Jenkins', [['Price ex VAT', '£112.40', '£104.90'], ['Effective from', '—', '15 Dec 2026']]],
  ['PRODUCT', 'New product: Hager 18 Way Garage Unit', 'Tom Gallagher', [['Status', 'Draft', 'Published'], ['Visibility', '—', 'Public']]],
  ['DISCOUNT', 'Winter lighting promotion', 'Priya Shah', [['Discount', '—', '10% off Lighting'], ['Runs', '—', '1–31 Jan 2027']]],
  ['REFUND', 'Refund over limit: order BB-240349', 'James Harrison', [['Refund inc VAT', '—', '£412.80'], ['Reason', '—', 'Damaged in transit']]],
  ['PRICING', 'Customer price: Keystone M&E', 'Sarah Jenkins', [['32A Type B MCB', '£4.20', '£3.65']]],
  ['PRODUCT', 'Archive: Legacy 17th Edition units', 'Tom Gallagher', [['Status', 'Published', 'Archived']]],
].map(([type, title, submittedBy, changes], i) => ({
  id: uuid('0005', i + 1),
  type,
  title,
  submittedBy,
  submittedByRole: staff.find((m) => `${m.user.firstName} ${m.user.lastName}` === submittedBy)?.roles[0]?.name ?? null,
  submittedAt: isoAgo(i * 7 + 2),
  priority: i + 1,
  changes: changes.map(([field, before, after]) => ({ field, before, after })),
}));

// ---------------------------------------------------------------------------- Dashboard

/**
 * One set of daily samples behind every trading figure on the dashboard, so the cards, the
 * chart and its totals always agree. Days run oldest first and end on MOCK_NOW; hours are
 * today's, from midnight. `revenueShare` is relative: the service splits total revenue by
 * it. The figures are the ones in the client's admin review.
 */
export const dashboardSeries = {
  days: {
    orders: [1, 1, 3, 2, 3, 2, 1, 2, 1, 3, 3, 1, 3, 2, 2, 1, 3, 4, 2, 4, 2, 1, 3, 4, 2, 2, 3, 4, 1, 6],
    newCustomers: [0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 0, 2, 0, 2, 2, 0, 1, 3, 1, 1, 2, 1, 1, 6],
    revenueShare: [
      1190, 1443, 1472, 1294, 1078, 513, 526, 1136, 1326, 1378,
      1310, 1125, 661, 776, 1471, 1718, 1793, 1713, 1483, 949,
      1027, 1572, 1725, 1724, 1597, 1359, 856, 998, 1629, 1878,
    ],
  },
  hours: {
    orders: [0, 0, 0, 0, 0, 0, 1, 2, 2, 1],
    newCustomers: [0, 0, 0, 0, 0, 0, 1, 1, 3, 1],
    revenueShare: [0, 0, 0, 0, 0, 0, 12, 31, 44, 13],
  },
};
