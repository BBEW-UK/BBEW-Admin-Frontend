import { staffNames } from './commerce';
import { createSeed, mockId } from './seed';

/** Website content (designs 108–114). Sample content until the CMS API exists. */
const s = createSeed(20261222);
const by = () => s.pick(staffNames);

export const homepageSections = [
  ['ANNOUNCEMENT', 'Announcement bar', 'Free delivery on eligible UK orders over £150 ex VAT'],
  ['HERO', 'Hero banner slider', '18th Edition trade essentials'],
  ['CATEGORIES', 'Shop by category', '6 categories'],
  ['FEATURED', 'Featured products', '8 products'],
  ['BEST_SELLERS', 'Best-selling products', 'Automatic, last 30 days'],
  ['SPONSORED', 'Sponsored products', 'Labelled, every 6 cards'],
  ['TRADE_PROMO', 'Trade account promotion', 'Apply for trade pricing'],
  ['DISCOUNT_CARDS', 'Discount cards', '3 offers'],
  ['BRANDS', 'Shop by brand', '12 brands'],
  ['BLOG', 'Latest blogs and news', '3 latest posts'],
  ['NEWSLETTER', 'Newsletter sign-up', 'Monthly trade bulletin'],
].map(([type, title, summary], i) => ({
  id: mockId('0401', i + 1),
  type,
  title,
  heading: title,
  summary,
  visible: !['TRADE_PROMO', 'NEWSLETTER'].includes(type),
  state: ['HERO', 'TRADE_PROMO'].includes(type) ? 'DRAFT' : 'PUBLISHED',
}));

const PLACEMENTS = ['HOMEPAGE_HERO', 'HOMEPAGE_PROMO', 'CATEGORY_PAGE', 'TRADE_ACCOUNT_PAGE'];
export const BANNER_PLACEMENTS = PLACEMENTS;
export const banners = [
  '18th Edition trade essentials', 'Winter trade lighting promo', 'Cable and conduit bulk offer', 'New LED downlight range', 'Trade account: apply today',
  'Free next-day delivery over £150', 'EV charger installers', 'Smart home switches', 'Fire-rated downlights', 'Consumer unit bundle',
  'Clearance: outdoor lighting', 'Black Friday trade deals',
].map((title, i) => {
  const status = s.weighted([['PUBLISHED', 7], ['SCHEDULED', 2], ['DRAFT', 2], ['EXPIRED', 1]]);
  return {
    id: mockId('0402', i + 1),
    title,
    placement: PLACEMENTS[i % 4],
    position: Math.floor(i / 4) + 1,
    status,
    link: s.pick(['/category/lighting', '/offers', '/trade', '/category/cable']),
    altText: s.chance(0.85) ? `${title} banner` : '',
    hasDesktopImage: true,
    hasMobileImage: s.chance(0.8),
    startsAt: status === 'SCHEDULED' ? s.isoAhead(s.int(24, 400)) : s.isoAgo(s.int(24, 900)),
    endsAt: status === 'EXPIRED' ? s.isoAgo(s.int(2, 200)) : s.chance(0.5) ? s.isoAhead(s.int(100, 900)) : null,
    updatedAt: s.isoAgo(s.int(2, 500)),
    updatedBy: by(),
  };
});

export const pages = [
  ['About us', 'about-us', 'ABOUT_BUILDER'], ['Frequently asked questions', 'faqs', 'FAQ'], ['Help centre', 'help', 'STANDARD'], ['Delivery information', 'delivery', 'STANDARD'],
  ['Returns and refunds', 'returns', 'STANDARD'], ['Trade accounts', 'trade-accounts', 'STANDARD'], ['Contact us', 'contact', 'CONTACT'], ['Careers', 'careers', 'STANDARD'],
  ['Brands we stock', 'brands', 'STANDARD'], ['Installer resources', 'installer-resources', 'STANDARD'], ['Sustainability', 'sustainability', 'STANDARD'], ['Accessibility statement', 'accessibility', 'STANDARD'],
].map(([title, slug, template], i) => {
  const status = s.weighted([['PUBLISHED', 8], ['DRAFT', 2], ['SCHEDULED', 1]]);
  return {
    id: mockId('0403', i + 1),
    title,
    slug,
    template,
    status,
    seoTitle: s.chance(0.7) ? `${title} | BBEW Electrical Wholesale` : '',
    seoDescription: s.chance(0.7) ? `${title} at BBEW, the UK electrical wholesaler for trade and home.` : '',
    body: `${title} content goes here.`,
    blocks: template === 'ABOUT_BUILDER'
      ? ['Hero banner', 'Company introduction', 'Our story and timeline', 'Mission, vision and values', 'Achievements', 'Trade account promotion'].map((b, j) => ({ id: `b${j}`, title: b, visible: j !== 4 }))
      : [],
    updatedAt: s.isoAgo(s.int(2, 900)),
    updatedBy: by(),
  };
});

export const contactInfo = {
  businessName: 'BBEW Electrical Wholesale Ltd',
  companyNumber: '09412840',
  vatNumber: 'GB 842 9104 22',
  supportEmail: 'support@bbew.co.uk',
  supportPhone: '0121 496 0240',
  tradeEmail: 'trade@bbew.co.uk',
  tradePhone: '0121 496 0250',
  hours: [
    { days: 'Monday – Thursday', hours: '07:30 – 17:30' },
    { days: 'Friday', hours: '07:30 – 17:00' },
    { days: 'Saturday', hours: '08:00 – 12:30' },
    { days: 'Sunday and UK bank holidays', hours: 'Closed' },
  ],
  locations: [
    { id: 'l1', name: 'Head office and trade counter', address: 'Unit 14, Meridian Business Park, Birmingham, B46 1HT', primary: true },
    { id: 'l2', name: 'Manchester distribution centre', address: 'Trafford Park, Manchester, M17 1AB', primary: false },
  ],
  social: [
    { id: 's1', network: 'LinkedIn', url: 'https://www.linkedin.com/company/bbew', visible: true },
    { id: 's2', network: 'Instagram', url: 'https://www.instagram.com/bbew', visible: true },
    { id: 's3', network: 'YouTube', url: 'https://www.youtube.com/@bbew', visible: true },
    { id: 's4', network: 'Facebook', url: 'https://www.facebook.com/bbew', visible: false },
  ],
  updatedAt: s.isoAgo(200),
  updatedBy: by(),
};

export const navigation = {
  menu: [
    { id: 'm1', label: 'Shop by category', kind: 'MEGA_MENU', target: 'Category tree', visible: true },
    { id: 'm2', label: 'Offers', kind: 'PAGE', target: '/offers', visible: true },
    { id: 'm3', label: 'Quick order', kind: 'PROTECTED', target: '/quick-order', visible: true },
    { id: 'm4', label: 'Trade accounts', kind: 'PAGE', target: '/trade-accounts', visible: true },
    { id: 'm5', label: 'Brands', kind: 'PAGE', target: '/brands', visible: false },
  ],
  footer: [
    { id: 'f1', title: 'About BBEW', links: ['About us', 'Careers', 'Sustainability'] },
    { id: 'f2', title: 'Shop', links: ['Categories', 'New arrivals', 'Offers'] },
    { id: 'f3', title: 'Customer support', links: ['Contact us', 'FAQs', 'Delivery', 'Returns'] },
    { id: 'f4', title: 'Trade accounts', links: ['Apply', 'Trade login', 'Quick order'] },
    { id: 'f5', title: 'Legal', links: ['Terms', 'Privacy', 'Cookie policy', 'Accessibility'] },
  ],
  state: 'PUBLISHED',
  updatedAt: s.isoAgo(90),
};

export const policies = [
  ['Terms and conditions of sale', 'TERMS'], ['Trade account terms', 'TERMS'], ['Privacy policy', 'PRIVACY'], ['Cookie policy', 'PRIVACY'],
  ['Delivery policy', 'DELIVERY'], ['Returns policy', 'RETURNS'], ['Warranty policy', 'RETURNS'], ['Acceptable use', 'TERMS'],
  ['Modern slavery statement', 'COMPLIANCE'], ['WEEE recycling', 'COMPLIANCE'], ['Complaints procedure', 'COMPLIANCE'],
].map(([title, category], i) => {
  const status = s.weighted([['PUBLISHED', 7], ['PENDING_APPROVAL', 2], ['DRAFT', 1]]);
  const major = s.int(1, 3);
  const minor = s.int(0, 5);
  return {
    id: mockId('0404', i + 1),
    title,
    category,
    version: `${major}.${minor}`,
    status,
    effectiveAt: s.isoAgo(s.int(100, 4000)),
    nextReviewAt: s.isoAhead(s.int(-200, 4000)),
    requiresAcceptance: ['TERMS', 'PRIVACY'].includes(category),
    body: `${title}. Version ${major}.${minor}.`,
    history: Array.from({ length: Math.min(3, major + minor) }, (_, v) => ({ version: `${major}.${Math.max(0, minor - v)}`, at: s.isoAgo(s.int(200, 4000)), by: by(), note: v === 0 ? 'Current wording' : 'Earlier wording' })),
    updatedBy: by(),
  };
});
