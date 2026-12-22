import { createCollection } from '@/lib/mock/collection';
import { banners as bannerSeed, contactInfo, homepageSections, navigation, pages as pageSeed, policies as policySeed } from '@/lib/mock/cms';
import { delay } from '@/lib/mock/delay';
import { MOCK_NOW, mockId } from '@/lib/mock/seed';

import { defineService } from './service';

export { BANNER_PLACEMENTS } from '@/lib/mock/cms';
const ACTOR = 'Eleanor Wright';
const now = () => new Date(MOCK_NOW).toISOString();

const sections = structuredClone(homepageSections);
const contact = structuredClone(contactInfo);
const nav = structuredClone(navigation);
let homepageState = { published: true, publishedAt: new Date(MOCK_NOW - 17 * 3600000).toISOString(), publishedBy: 'James Harrison', unpublished: sections.filter((x) => x.state === 'DRAFT').length };

const banners = createCollection(bannerSeed, {
  tabs: {
    HOMEPAGE_HERO: (b) => b.placement === 'HOMEPAGE_HERO',
    HOMEPAGE_PROMO: (b) => b.placement === 'HOMEPAGE_PROMO',
    CATEGORY_PAGE: (b) => b.placement === 'CATEGORY_PAGE',
    TRADE_ACCOUNT_PAGE: (b) => b.placement === 'TRADE_ACCOUNT_PAGE',
  },
  search: (b) => `${b.title} ${b.link}`,
});
const pages = createCollection(pageSeed, {
  tabs: { PUBLISHED: (p) => p.status === 'PUBLISHED', DRAFT: (p) => p.status !== 'PUBLISHED', MISSING_SEO: (p) => !p.seoTitle || !p.seoDescription },
  search: (p) => `${p.title} ${p.slug}`,
});
const policies = createCollection(policySeed, {
  tabs: { PUBLISHED: (p) => p.status === 'PUBLISHED', PENDING_APPROVAL: (p) => p.status === 'PENDING_APPROVAL', DRAFT: (p) => p.status === 'DRAFT', DUE: (p) => Date.parse(p.nextReviewAt) < MOCK_NOW + 30 * 86400000 },
  search: (p) => `${p.title} ${p.category}`,
});

const mock = {
  async overview() {
    await delay(260);
    const b = banners.items;
    const p = pages.items;
    const pol = policies.items;
    return {
      sections: sections.length,
      visibleSections: sections.filter((x) => x.visible).length,
      banners: b.length,
      publishedBanners: b.filter((x) => x.status === 'PUBLISHED').length,
      pages: p.length,
      draftPages: p.filter((x) => x.status !== 'PUBLISHED').length,
      policies: pol.filter((x) => x.status === 'PUBLISHED').length,
      policiesDue: pol.filter((x) => Date.parse(x.nextReviewAt) < MOCK_NOW + 30 * 86400000).length,
      pendingApproval: pol.filter((x) => x.status === 'PENDING_APPROVAL').length,
      scheduled: b.filter((x) => x.status === 'SCHEDULED').length + p.filter((x) => x.status === 'SCHEDULED').length,
      unpublished: homepageState.unpublished,
      missingMobile: b.filter((x) => !x.hasMobileImage && x.status !== 'EXPIRED').length,
      missingAlt: b.filter((x) => !x.altText).length,
      missingSeo: p.filter((x) => !x.seoTitle || !x.seoDescription).length,
      expiredBanners: b.filter((x) => x.status === 'EXPIRED').length,
      homepage: { ...homepageState },
    };
  },

  async homepage() {
    await delay(220);
    return { sections: structuredClone(sections), ...homepageState };
  },
  /** Save the draft order, visibility and settings of homepage sections. */
  async saveHomepage(next) {
    await delay(350);
    sections.splice(0, sections.length, ...next.map((x) => ({ ...x, state: 'DRAFT' })));
    homepageState = { ...homepageState, unpublished: sections.length };
    return mock.homepage();
  },
  async publishHomepage() {
    await delay(450);
    sections.forEach((x) => (x.state = 'PUBLISHED'));
    homepageState = { published: true, publishedAt: now(), publishedBy: ACTOR, unpublished: 0 };
    return mock.homepage();
  },

  listBanners: (q) => banners.list(q),
  bannerCounts: (q) => banners.counts(q),
  async saveBanner(input) {
    const body = { ...input, updatedAt: now(), updatedBy: ACTOR };
    if (input.id) return banners.update(input.id, body);
    return banners.create({ id: mockId('0402', 900 + banners.items.length), hasDesktopImage: false, hasMobileImage: false, position: 1, ...body });
  },
  removeBanner: (id) => banners.remove(id),

  listPages: (q) => pages.list(q),
  pageCounts: (q) => pages.counts(q),
  async savePage(input) {
    const body = { ...input, updatedAt: now(), updatedBy: ACTOR };
    if (input.id) return pages.update(input.id, body);
    return pages.create({ id: mockId('0403', 900 + pages.items.length), blocks: [], ...body });
  },

  async contact() {
    await delay(200);
    return structuredClone(contact);
  },
  /** Shared with Settings → Contact. Past invoices and orders keep their own snapshot. */
  async saveContact(next) {
    await delay(350);
    Object.assign(contact, next, { updatedAt: now(), updatedBy: ACTOR });
    return structuredClone(contact);
  },

  async navigation() {
    await delay(200);
    return structuredClone(nav);
  },
  async saveNavigation(next, { publish = false } = {}) {
    await delay(350);
    Object.assign(nav, next, { state: publish ? 'PUBLISHED' : 'DRAFT', updatedAt: now() });
    return structuredClone(nav);
  },

  listPolicies: (q) => policies.list(q),
  policyCounts: (q) => policies.counts(q),
  getPolicy: (id) => policies.get(id),
  /** Editing a published policy makes a new version that needs approval. Accepted versions are kept. */
  async revisePolicy(id, { body, note, major }) {
    return policies.update(id, (p) => {
      const [a, b] = p.version.split('.').map(Number);
      const version = major ? `${a + 1}.0` : `${a}.${b + 1}`;
      return { body, version, status: 'PENDING_APPROVAL', history: [{ version, at: now(), by: ACTOR, note }, ...p.history], updatedBy: ACTOR };
    });
  },
  async approvePolicy(id, effectiveAt) {
    return policies.update(id, { status: 'PUBLISHED', effectiveAt: effectiveAt || now() });
  },
};

export const cmsService = defineService({ module: 'Website content', phase: 'Phase 8', mock });
