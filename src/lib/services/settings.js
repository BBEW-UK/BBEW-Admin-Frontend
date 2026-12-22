import { ApiError } from '@/lib/api/errors';
import { delay } from '@/lib/mock/delay';
import { addMoney, fromPennies, MOCK_NOW, pennies } from '@/lib/mock/seed';
import {
  businessSettings,
  categorySettings,
  deliveryOptions,
  deliveryZones,
  generalSettings,
  notificationEvents,
  notificationStats,
  productSettings,
  vatRules,
} from '@/lib/mock/settings';

import { clone, defineService } from './service';

const ACTOR = 'Eleanor Wright';
const now = () => new Date(MOCK_NOW).toISOString();
const fail = (message) => new ApiError({ code: 'VALIDATION_FAILED', message, status: 422 });

const store = {
  general: clone(generalSettings),
  business: clone(businessSettings),
  products: clone(productSettings),
  categories: clone(categorySettings),
  vat: clone(vatRules),
  zones: clone(deliveryZones),
  delivery: clone(deliveryOptions),
  events: clone(notificationEvents),
};

const MONEY = /^\d+(\.\d{1,2})?$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Builds an example SKU from the rules, e.g. BBEW-LED-0001. */
function skuExample(p, variant) {
  const parts = [p.skuPrefix, p.includeCategoryCode ? 'LED' : null, '1'.padStart(p.skuDigits, '0')].filter(Boolean);
  return parts.join(p.skuSeparator) + (variant && p.variantSuffix ? `${p.skuSeparator}WH` : '');
}

const mock = {
  async overview() {
    await delay(220);
    return {
      general: { updatedAt: store.general.updatedAt },
      business: { vatNumber: store.business.vatNumber },
      vat: { standard: store.vat.find((v) => v.status === 'DEFAULT')?.rate },
      zones: store.zones.filter((z) => z.active).length,
      events: store.events.filter((e) => e.adminEmail || e.inApp || e.customerEmail).length,
    };
  },

  async general() {
    await delay(200);
    return clone(store.general);
  },
  async saveGeneral(next) {
    await delay(320);
    if (!next.websiteName?.trim()) throw fail('Enter the website name.');
    if (!/^https:\/\//.test(next.websiteUrl)) throw fail('The website address must start with https://');
    Object.assign(store.general, next, { updatedAt: now(), updatedBy: ACTOR });
    return clone(store.general);
  },

  async business() {
    await delay(200);
    return clone(store.business);
  },
  /** Applies to documents issued from now on; issued invoices and credit notes keep their details. */
  async saveBusiness(next) {
    await delay(320);
    if (!next.legalName?.trim()) throw fail('Enter the legal company name.');
    if (next.vatStatus === 'REGISTERED' && !/^GB\s?\d{3}\s?\d{4}\s?\d{2}$/.test(next.vatNumber ?? '')) throw fail('Enter a UK VAT number like GB 123 4567 89.');
    if (!EMAIL.test(next.accountsEmail ?? '')) throw fail('Enter a valid accounts email.');
    Object.assign(store.business, next, { updatedAt: now(), updatedBy: ACTOR });
    return clone(store.business);
  },

  async products() {
    await delay(200);
    return { ...clone(store.products), example: skuExample(store.products), variantExample: skuExample(store.products, true) };
  },
  /** Existing SKUs are never regenerated when the rules change. */
  async saveProducts(next) {
    await delay(320);
    if (!/^[A-Z0-9]{2,8}$/.test(next.skuPrefix ?? '')) throw fail('The SKU prefix is 2 to 8 capital letters or digits.');
    Object.assign(store.products, next);
    return mock.products();
  },
  previewSku: async (p) => ({ example: skuExample(p), variantExample: skuExample(p, true) }),

  async categories() {
    await delay(200);
    return clone(store.categories);
  },
  async saveCategories(next) {
    await delay(320);
    Object.assign(store.categories, next);
    return clone(store.categories);
  },

  async vatDelivery() {
    await delay(220);
    return { vat: clone(store.vat), zones: clone(store.zones), delivery: clone(store.delivery) };
  },
  async saveVatDelivery({ zones, delivery }) {
    await delay(340);
    for (const z of zones) {
      if (!z.name.trim()) throw fail('Each delivery zone needs a name.');
      if (!MONEY.test(z.charge)) throw fail(`Enter the charge for ${z.name} in pounds, like 6.95.`);
      if (z.freeOver && !MONEY.test(z.freeOver)) throw fail(`Enter the free delivery threshold for ${z.name} in pounds, or leave it blank.`);
    }
    store.zones = clone(zones);
    Object.assign(store.delivery, delivery);
    return mock.vatDelivery();
  },
  /** Worked example for the VAT preview (design 151). Discount applies before VAT. */
  async vatPreview({ price, discountPercent, rateId }) {
    if (!MONEY.test(price || '')) return null;
    const rule = store.vat.find((v) => v.id === rateId) ?? store.vat[0];
    const p = pennies(price);
    const discount = Math.round((p * Number(discountPercent || 0)) / 100);
    const net = p - discount;
    const vat = Math.round((net * Number(rule.rate)) / 100);
    return { price: fromPennies(p), discount: fromPennies(discount), net: fromPennies(net), vat: fromPennies(vat), rate: rule.rate, total: addMoney(fromPennies(net), fromPennies(vat)) };
  },

  async notifications() {
    await delay(220);
    const e = store.events;
    return {
      events: clone(e),
      stats: { enabled: e.filter((x) => x.adminEmail || x.inApp || x.customerEmail).length, templates: e.filter((x) => x.template).length, ...notificationStats },
    };
  },
  /** Mandatory security alerts cannot be switched off. */
  async saveNotifications(events) {
    await delay(320);
    for (const ev of events) {
      const was = store.events.find((x) => x.id === ev.id);
      if (was.mandatory && (!ev.adminEmail || !ev.inApp)) throw fail(`${was.name} is a mandatory security alert.`);
    }
    store.events = clone(events);
    return mock.notifications();
  },
  async sendTest(email) {
    await delay(400);
    if (!EMAIL.test(email ?? '')) throw fail('Enter a valid email address.');
    return { sentTo: email };
  },
};

export const settingsService = defineService({ module: 'Settings', phase: 'Phase 7', mock });
