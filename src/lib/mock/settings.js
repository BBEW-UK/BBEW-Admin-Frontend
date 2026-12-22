import { createSeed } from './seed';

/**
 * Store-wide settings (designs 143–145, 149–152). Sample values until the settings API
 * exists. The company identity matches the document header in `DocumentSheet` and the
 * CMS contact details, so there is one set of business records.
 */
const s = createSeed(20261226);

export const generalSettings = {
  websiteName: 'BBEW',
  displayName: 'BBEW Electrical Wholesale',
  websiteUrl: 'https://www.bbew.co.uk',
  storefrontLanguage: 'en-GB',
  adminLanguage: 'en-GB',
  timeZone: 'Europe/London',
  currency: 'GBP',
  dateFormat: 'DD/MM/YYYY',
  maintenanceMode: false,
  assets: [
    { id: 'logo', label: 'Primary logo', file: null, size: '600 × 200 SVG' },
    { id: 'logo-dark', label: 'Logo on dark backgrounds', file: null, size: '600 × 200 SVG' },
    { id: 'favicon', label: 'Favicon', file: null, size: '48 × 48 PNG' },
    { id: 'email', label: 'Email header logo', file: null, size: '300 × 100 PNG' },
  ],
  updatedAt: s.isoAgo(150),
  updatedBy: 'Eleanor Wright',
};

export const businessSettings = {
  legalName: 'BBEW Electrical Wholesale Ltd',
  tradingName: 'BBEW',
  businessType: 'LIMITED_COMPANY',
  companyNumber: '09412840',
  registeredAddress: 'Unit 14, Meridian Business Park, Birmingham',
  postcode: 'B46 1HT',
  country: 'United Kingdom',
  vatStatus: 'REGISTERED',
  vatNumber: 'GB 842 9104 22',
  accountsEmail: 'accounts@bbew.co.uk',
  documents: [
    { id: 'd1', name: 'Certificate of incorporation.pdf', kind: 'Company registration', verified: true },
    { id: 'd2', name: 'HMRC VAT certificate.pdf', kind: 'VAT registration', verified: true },
  ],
  updatedAt: s.isoAgo(400),
  updatedBy: 'Eleanor Wright',
};

export const productSettings = {
  skuPrefix: 'BBEW',
  skuSeparator: '-',
  skuDigits: 4,
  includeCategoryCode: true,
  variantSuffix: true,
  requireMpn: false,
  lowStockDefault: 10,
  maxImages: 8,
  imageSize: '1200 × 1200px',
};

export const categorySettings = {
  maxDepth: 3,
  imageSize: '800 × 800px',
  bannerSize: '1920 × 480px',
  preventCircular: true,
  blockDeleteWhenUsed: true,
  showEmptyCategories: false,
};

/** VAT treatments. Products carry one of these; nothing is calculated in the browser. */
export const vatRules = [
  { id: 'STANDARD', label: 'Standard rate', rate: '20.0', status: 'DEFAULT' },
  { id: 'REDUCED', label: 'Reduced rate', rate: '5.0', status: 'ACTIVE' },
  { id: 'ZERO', label: 'Zero rate', rate: '0.0', status: 'ACTIVE' },
  { id: 'EXEMPT', label: 'Exempt', rate: '0.0', status: 'ACTIVE' },
];

/** UK-to-UK delivery only. Charges ex VAT; delivery is VAT-able at the standard rate. */
export const deliveryZones = [
  { id: 'z1', name: 'England and Wales mainland', charge: '6.95', freeOver: '150.00', days: '1–2 working days', active: true },
  { id: 'z2', name: 'Scotland mainland', charge: '9.95', freeOver: '200.00', days: '2–3 working days', active: true },
  { id: 'z3', name: 'Scottish Highlands and Islands', charge: '24.95', freeOver: null, days: '3–5 working days', active: true },
  { id: 'z4', name: 'Northern Ireland', charge: '19.95', freeOver: null, days: '3–5 working days', active: true },
  { id: 'z5', name: 'Isle of Man and Channel Islands', charge: '29.95', freeOver: null, days: '4–6 working days', active: false },
];

export const deliveryOptions = {
  collectionEnabled: true,
  collectionPoint: 'Unit 14, Meridian Business Park, Birmingham',
  nextDayCutOff: '15:00',
  internationalEnabled: false,
};

const EVENTS = [
  ['Order placed', 'Orders', true, true, true, false],
  ['Order dispatched', 'Orders', true, false, true, false],
  ['Delivery exception', 'Orders', true, true, true, false],
  ['Payment failed', 'Payments', true, true, true, false],
  ['Refund approved', 'Refunds', true, true, true, false],
  ['Invoice issued', 'Invoices', true, false, false, false],
  ['Invoice overdue', 'Invoices', true, true, true, false],
  ['Quotation sent', 'Quotations', true, false, false, false],
  ['Quotation approval needed', 'Quotations', null, true, true, false],
  ['Trade application received', 'Trade accounts', true, true, true, false],
  ['Trade application decided', 'Trade accounts', true, false, false, false],
  ['Manual revenue entry approval', 'Revenue entries', null, true, true, false],
  ['Low stock alert', 'Inventory', null, true, true, false],
  ['New support ticket', 'Support', true, true, true, false],
  ['Support ticket resolved', 'Support', true, false, false, false],
  ['Abandoned basket reminder', 'Baskets', true, false, false, false],
  ['Policy published', 'Website content', null, true, true, false],
  ['New device sign-in', 'Security', null, true, true, true],
  ['Password changed', 'Security', null, true, true, true],
  ['Access request submitted', 'Roles and access', null, true, true, false],
];

export const notificationEvents = EVENTS.map(([name, module, customer, adminEmail, inApp, mandatory], i) => ({
  id: `ev${i + 1}`,
  name,
  module,
  customerEmail: customer, // null: not sent to customers
  adminEmail,
  inApp,
  mandatory,
  template: customer === null ? null : `${name} email`,
}));

export const notificationStats = { sent30d: 14820, failed30d: 12, pending: 4 };
