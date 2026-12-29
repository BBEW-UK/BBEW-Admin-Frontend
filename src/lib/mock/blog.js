import { commerceProducts, staffNames } from './commerce';
import { createSeed, mockId } from './seed';

/** Blogs and news (designs 115–119). Sample content until the blog API exists. */
const s = createSeed(20261223);

/** Blogs and news are separate sections: news has the one type and no categories. */
export const BLOG_TYPES = ['BLOG', 'GUIDE', 'ANNOUNCEMENT'];
export const isNews = (article) => article.type === 'NEWS';
export const BLOG_STATUSES = ['DRAFT', 'PENDING_APPROVAL', 'CHANGES_REQUESTED', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'];

const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

/** [name, parent name or null, archived] */
export const blogCategories = [
  ['Regulations and standards', null],
  ['BS 7671 updates', 'Regulations and standards'],
  ['Part P and building control', 'Regulations and standards'],
  ['Commercial lighting', null],
  ['Emergency and exit lighting', 'Commercial lighting'],
  ['Architectural downlights', 'Commercial lighting'],
  ['Switchgear and distribution', null],
  ['Consumer units', 'Switchgear and distribution'],
  ['Trade updates', null],
  ['Supply chain', 'Trade updates'],
  ['Legacy events 2024', 'Trade updates', true],
  ['EV charging', null],
  ['Renewables and storage', null],
  ['Company news', null, true],
].map(([name, parent, archived], i) => ({
  id: mockId('0501', i + 1),
  name,
  slug: slugify(name),
  parentName: parent,
  status: archived ? 'ARCHIVED' : 'ACTIVE',
}));
blogCategories.forEach((c) => {
  c.parentId = blogCategories.find((p) => p.name === c.parentName)?.id ?? null;
  delete c.parentName;
});

export const blogTags = [
  'BS 7671', 'BS7671', 'Trade spec', 'Supply chain', 'LED', 'IP65', 'SPD', 'RCBO', 'EV', 'Solar PV', 'Battery storage', 'Part P',
  'Emergency lighting', 'Dimming', 'USB-C', 'Cable', 'Armoured cable', 'Fire safety', 'Smart home', 'Hospitality', 'Retail fit-out', 'Education', 'Healthcare', 'Data centres',
].map((name, i) => ({ id: mockId('0502', i + 1), name, slug: slugify(name) }));

const TITLES = [
  ['BS 7671 Amendment 3: commercial consumer unit compliance', 'GUIDE'],
  ['UK armoured cable supply and lead-time outlook Q1 2027', 'NEWS'],
  ['Winter trade range: architectural IP65 LED downlights', 'ANNOUNCEMENT'],
  ['Specifying trailing-edge LED dimmers for hospitality projects', 'GUIDE'],
  ['Part P compliance checklist for domestic installers', 'GUIDE'],
  ['45W USB-C PD sockets for office fit-outs', 'BLOG'],
  ['Commercial surge protection: SPD selection for UK installations', 'GUIDE'],
  ['Emergency lighting testing: monthly and annual duties', 'GUIDE'],
  ['EV charger installation under the 2026 smart charge rules', 'NEWS'],
  ['What the copper price means for cable buyers', 'NEWS'],
  ['Choosing RCBOs for split-load boards', 'BLOG'],
  ['New Manchester trade counter opening hours', 'ANNOUNCEMENT'],
  ['Battery storage and bidirectional protective devices', 'GUIDE'],
  ['Lighting controls for schools: a specifier guide', 'BLOG'],
  ['Fire-rated downlights: what the tests actually cover', 'BLOG'],
  ['Data centre cable management on a budget', 'BLOG'],
  ['Healthcare lighting: colour rendering and glare', 'GUIDE'],
  ['Retail fit-out lighting trends for 2027', 'BLOG'],
  ['Trade account price review for January', 'ANNOUNCEMENT'],
  ['Smart home wiring for new-build developers', 'BLOG'],
  ['Solar PV isolators: AC and DC side requirements', 'GUIDE'],
  ['Cable sizing quick reference for contractors', 'GUIDE'],
  ['BBEW at ElexShow 2026: what we saw', 'NEWS'],
  ['Christmas and New Year delivery cut-off dates', 'ANNOUNCEMENT'],
  ['How we test emergency exit signs before dispatch', 'BLOG'],
  ['Metal-clad consumer units: when they are required', 'GUIDE'],
  ['Supply update: MCB availability improving', 'NEWS'],
  ['Outdoor lighting and IP ratings explained', 'BLOG'],
  ['Hospitality refurbishments: phased electrical works', 'BLOG'],
  ['Changes to WEEE take-back for trade customers', 'NEWS'],
  ['Dimming compatibility charts now in product pages', 'ANNOUNCEMENT'],
  ['Selecting cable glands for armoured cable', 'GUIDE'],
  ['A guide to Type A vs Type B RCDs for EV circuits', 'GUIDE'],
  ['Q4 trade survey results', 'NEWS'],
  ['Building control notifications: what changed', 'NEWS'],
  ['Spec sheet library: now with BIM objects', 'ANNOUNCEMENT'],
];

const CATEGORY_FOR = { GUIDE: [1, 2, 4, 7, 12], NEWS: [8, 9], ANNOUNCEMENT: [8, 13], BLOG: [3, 5, 6, 11] };
const authors = staffNames.slice(0, 5);

export const articles = TITLES.map(([title, type], i) => {
  const status =
    i === 0 ? 'PUBLISHED' : i === 1 ? 'PENDING_APPROVAL' : i === 2 ? 'SCHEDULED' : i === 3 ? 'CHANGES_REQUESTED' : i === 4 ? 'SCHEDULED' :
    s.weighted([['PUBLISHED', 12], ['DRAFT', 3], ['PENDING_APPROVAL', 1], ['APPROVED', 1], ['SCHEDULED', 1], ['ARCHIVED', 1]]);
  const author = s.pick(authors);
  const category = blogCategories[s.pick(CATEGORY_FOR[type])];
  const published = ['PUBLISHED', 'ARCHIVED'].includes(status);
  const version = published ? s.int(1, 4) : s.int(1, 2);
  const createdHours = s.int(48, 4300);
  const publishedAt = published ? s.isoAgo(createdHours - s.int(4, 40)) : null;
  const products = s.some(commerceProducts, s.int(0, 3)).map((p) => p.id);
  return {
    id: mockId('0503', i + 1),
    title,
    slug: slugify(title),
    type,
    categoryId: type === 'NEWS' ? null : category.id, // news has no categories
    tagIds: s.some(blogTags, s.int(1, 4)).map((t) => t.id),
    author,
    status,
    version,
    liveVersion: published ? version : null,
    excerpt: `${title}. A practical summary for UK electrical contractors and trade buyers.`,
    body: `${title}\n\nThis article covers what installers need to know, with references to BS 7671 where relevant. Live trade prices for linked products are resolved by the storefront for each signed-in customer.`,
    imageAlt: s.chance(0.85) ? `${title} cover image` : '',
    hasImage: s.chance(0.9),
    productIds: products,
    seoTitle: s.chance(0.8) ? `${title} | BBEW` : '',
    seoDescription: s.chance(0.75) ? `${title}: guidance from BBEW Electrical Wholesale.` : '',
    featured: false,
    createdAt: s.isoAgo(createdHours),
    updatedAt: s.isoAgo(s.int(1, 600)),
    scheduledAt: status === 'SCHEDULED' ? s.isoAhead(s.int(12, 240)) : null,
    publishedAt,
    reviewNote: status === 'CHANGES_REQUESTED' ? 'Please add the product block and check the dimmer compatibility table.' : '',
    history: Array.from({ length: version }, (_, v) => ({
      version: version - v,
      at: s.isoAgo(createdHours - (version - v) * 10),
      by: v === version - 1 ? author : s.pick(authors),
      note: v === version - 1 ? 'Initial draft created' : v === 0 && published ? 'Published to storefront' : 'Revision',
    })),
  };
});
// Homepage featured slots (3 at most): two are filled.
articles
  .filter((a) => a.status === 'PUBLISHED')
  .slice(0, 2)
  .forEach((a) => (a.featured = true));

/** One sample publication failure for the retry panel (design 119). */
export const publicationFailures = [
  { id: mockId('0504', 1), articleId: articles[4].id, reason: 'CDN cache invalidation timeout', at: s.isoAgo(26) },
];
