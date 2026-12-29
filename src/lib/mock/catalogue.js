/**
 * Sample catalogue for mock mode (backend Phase 2: BBEW-Backend docs/api/catalogue.md).
 * Deterministic: fixed ids and dates, so prerendered pages and screenshots never change.
 *
 * Records are stored in the backend's own terms (category tree by parentId, product
 * specification values by attribute id, category ↔ specification rules); the mock
 * service (`lib/services/catalogue.mock.js`) turns them into the API's response shapes.
 */

import { productDrawing } from './productImages';

const BASE = Date.parse('2026-12-11T09:00:00.000Z');
const HOUR = 3600 * 1000;
const isoAgo = (hours) => new Date(BASE - hours * HOUR).toISOString();
const id = (prefix, n) => `0193f5e2-${prefix}-7000-8000-${String(n).padStart(12, '0')}`;

const slug = (text) =>
  text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// ---------------------------------------------------------------------------- Specifications

const ATTRIBUTES = [
  ['cross_section', 'Cross-section', 'NUMBER', 'mm²', 'Conductor size.'],
  ['cores', 'Cores', 'NUMBER', null, 'Number of conductors, earth not counted for Twin & Earth.'],
  ['length', 'Length', 'NUMBER', 'm', null],
  ['lszh', 'Low smoke zero halogen', 'BOOLEAN', null, null],
  ['colour', 'Sheath colour', 'OPTION', null, null, ['Grey', 'White', 'Black', 'Orange']],
  ['standard', 'Standard', 'TEXT', null, 'British or European standard the product meets.'],
  ['current_rating', 'Current rating', 'NUMBER', 'A', null],
  ['poles', 'Poles', 'OPTION', null, null, ['1', '2', '3', '4']],
  ['tripping_curve', 'Tripping curve', 'OPTION', null, null, ['B', 'C', 'D']],
  ['breaking_capacity', 'Breaking capacity', 'NUMBER', 'kA', null],
  ['finish', 'Finish', 'OPTION', null, null, ['White', 'Brushed chrome', 'Black nickel', 'Polished brass']],
  ['wattage', 'Wattage', 'NUMBER', 'W', null],
  ['ip_rating', 'IP rating', 'OPTION', null, 'Protection against dust and water.', ['IP20', 'IP44', 'IP65', 'IP66']],
  ['colour_temperature', 'Colour temperature', 'NUMBER', 'K', null],
  ['fire_rated', 'Fire rated', 'BOOLEAN', null, null],
  ['ways', 'Ways', 'NUMBER', null, 'Usable ways in a consumer unit or distribution board.'],
];

let optionNo = 0;
const attributes = ATTRIBUTES.map(([code, name, dataType, unit, description, options = []], i) => ({
  id: id('0c04', i + 1),
  code,
  name,
  dataType,
  unit,
  description,
  options: options.map((value, sortOrder) => {
    optionNo += 1;
    return { id: id('0c05', optionNo), value, sortOrder };
  }),
  createdAt: isoAgo(24 * 30),
  updatedAt: isoAgo(24 * 30),
}));
const attr = (code) => attributes.find((a) => a.code === code);
const option = (code, value) => attr(code).options.find((o) => o.value === value).id;

// ---------------------------------------------------------------------------- Categories

/** [key, name, parentKey, isActive?] in display order within each parent. */
const CATEGORIES = [
  ['cables', 'Cables & Wiring', null],
  ['twin-earth', 'Twin & Earth', 'cables'],
  ['armoured', 'Armoured Cable', 'cables'],
  ['flex', 'Flexible Cable', 'cables'],
  ['protection', 'Circuit Protection', null],
  ['mcbs', 'MCBs', 'protection'],
  ['rcbos', 'RCBOs', 'protection'],
  ['consumer-units', 'Consumer Units', 'protection'],
  ['metal-cu', 'Metal Consumer Units', 'consumer-units'],
  ['accessories', 'Wiring Accessories', null],
  ['sockets', 'Sockets', 'accessories'],
  ['switches', 'Switches', 'accessories'],
  ['lighting', 'Lighting', null],
  ['indoor', 'Indoor Lighting', 'lighting'],
  ['downlights', 'LED Downlights', 'indoor'],
  ['emergency', 'Emergency Lighting', 'lighting'],
  ['connectors', 'Connectors & Terminations', null],
  ['clearance', 'Clearance', null, false],
];

const categoryIds = {};
const categories = CATEGORIES.map(([key, name, parentKey, isActive = true], i) => {
  categoryIds[key] = id('0c01', i + 1);
  const siblings = CATEGORIES.filter((c) => c[2] === parentKey);
  return {
    id: categoryIds[key],
    parentId: parentKey ? categoryIds[parentKey] : null,
    name,
    slug: slug(name),
    description: null,
    sortOrder: siblings.findIndex((c) => c[0] === key) * 10,
    isActive,
    hiddenReason: null,
    // Sample: the first top-level departments are pinned.
    isFeatured: isActive && !parentKey && i < 12,
    seoTitle: null,
    seoDescription: null,
    createdAt: isoAgo(24 * 28),
    updatedAt: isoAgo(24 * 28),
  };
});
const cat = (key) => categoryIds[key];

/** Category → specification rules: [category, code, required, filterable]. */
const RULES = [
  ['cables', 'cross_section', true, true],
  ['cables', 'cores', true, true],
  ['cables', 'length', false, true],
  ['cables', 'lszh', false, true],
  ['cables', 'standard', false, false],
  ['twin-earth', 'colour', false, true],
  ['protection', 'current_rating', true, true],
  ['protection', 'poles', false, true],
  ['mcbs', 'tripping_curve', true, true],
  ['mcbs', 'breaking_capacity', false, true],
  ['rcbos', 'tripping_curve', true, true],
  ['consumer-units', 'ways', true, true],
  ['accessories', 'finish', false, true],
  ['accessories', 'current_rating', false, true],
  ['lighting', 'wattage', true, true],
  ['lighting', 'ip_rating', false, true],
  ['lighting', 'colour_temperature', false, true],
  ['downlights', 'fire_rated', false, true],
];
const categoryAttributes = RULES.map(([key, code, isRequired, isFilterable]) => ({
  categoryId: cat(key),
  attributeId: attr(code).id,
  isRequired,
  isFilterable,
  sortOrder: RULES.filter((r) => r[0] === key).findIndex((r) => r[1] === code) * 10,
}));

// ---------------------------------------------------------------------------- Brands & tags

const BRANDS = [
  ['Prysmian', 'https://www.prysmian.com'],
  ['Hager', 'https://hager.com/uk'],
  ['Schneider Electric', 'https://www.se.com/uk'],
  ['MK Electric', 'https://www.mkelectric.com'],
  ['Click Scolmore', 'https://www.scolmore.com'],
  ['Aurora', 'https://www.auroralighting.com'],
  ['Ansell', 'https://www.anselluk.com'],
  ['Wago', 'https://www.wago.com/gb'],
  ['Crabtree', null, false],
];
const brands = BRANDS.map(([name, websiteUrl, isActive = true], i) => ({
  id: id('0c02', i + 1),
  name,
  slug: slug(name),
  description: null,
  websiteUrl,
  logoUrl: null,
  isActive,
  seoTitle: null,
  seoDescription: null,
  createdAt: isoAgo(24 * 27),
  updatedAt: isoAgo(24 * 27),
}));
const brand = (name) => brands.find((b) => b.name === name).id;

const TAGS = [['Best seller', '#ffce20'], ['Trade essential', '#375fc1'], ['18th Edition', '#0f766e'], ['Fire rated', '#a42b2b'], ['LSZH', '#10704b'], ['Clearance', '#c2570c']];
const tags = TAGS.map(([name, colour], i) => ({ id: id('0c03', i + 1), name, slug: slug(name), colour }));
const tag = (name) => tags.find((t) => t.name === name).id;

// ---------------------------------------------------------------------------- Restricted ranges

/** Account ids are filled in by the store from the sample Trade accounts. */
const ranges = [
  {
    id: id('0c06', 1),
    name: 'Contractor exclusives',
    description: 'Lines held back for selected contractor accounts.',
    accountIds: [],
    createdAt: isoAgo(24 * 20),
    updatedAt: isoAgo(24 * 20),
  },
  {
    id: id('0c06', 2),
    name: 'Project lighting',
    description: 'Specified fittings for a housing developer’s sites.',
    accountIds: [],
    createdAt: isoAgo(24 * 12),
    updatedAt: isoAgo(24 * 12),
  },
];

// ---------------------------------------------------------------------------- Products

const v = (code, value) => {
  const a = attr(code);
  return [a.id, a.dataType === 'OPTION' ? option(code, value) : value];
};

/**
 * [sku, name, brand, primary, extra categories, status, visibility, unit, quantities,
 *  tags, values, extra]
 */
const PRODUCTS = [
  ['TE-10-100-GY', '6242Y Twin & Earth Cable 1.0mm² 100m Grey', 'Prysmian', 'twin-earth', [], 'PUBLISHED', 'PUBLIC', 'DRUM', [1, 1, null], [],
    [v('cross_section', 1), v('cores', 2), v('length', 100), v('lszh', false), v('colour', 'Grey'), v('standard', 'BS 6004')]],
  ['TE-15-100-GY', '6242Y Twin & Earth Cable 1.5mm² 100m Grey', 'Prysmian', 'twin-earth', [], 'PUBLISHED', 'PUBLIC', 'DRUM', [1, 1, null], ['Trade essential'],
    [v('cross_section', 1.5), v('cores', 2), v('length', 100), v('lszh', false), v('colour', 'Grey'), v('standard', 'BS 6004')]],
  ['TE-25-100-GY', '6242Y Twin & Earth Cable 2.5mm² 100m Grey', 'Prysmian', 'twin-earth', [], 'PUBLISHED', 'PUBLIC', 'DRUM', [1, 1, null], ['Best seller', 'Trade essential'],
    [v('cross_section', 2.5), v('cores', 2), v('length', 100), v('lszh', false), v('colour', 'Grey'), v('standard', 'BS 6004')],
    { keywords: 'T&E twin earth 2.5 ring main', shortDescription: 'The standard cable for ring mains and radial socket circuits.' }],
  ['TE-60-50-GY', '6242Y Twin & Earth Cable 6.0mm² 50m Grey', 'Prysmian', 'twin-earth', [], 'PUBLISHED', 'TRADE_ONLY', 'DRUM', [1, 1, null], [],
    [v('cross_section', 6), v('cores', 2), v('length', 50), v('lszh', false), v('colour', 'Grey')]],
  ['TE-25-100-WH-LSZH', '6242B LSZH Twin & Earth Cable 2.5mm² 100m White', 'Prysmian', 'twin-earth', [], 'DRAFT', 'PUBLIC', 'DRUM', [1, 1, null], ['LSZH'],
    [v('cross_section', 2.5), v('cores', 2), v('lszh', true), v('colour', 'White')]],
  ['SWA-3C-25', 'SWA Armoured Cable 3 Core 2.5mm² (per metre)', 'Prysmian', 'armoured', [], 'PUBLISHED', 'TRADE_ONLY', 'METRE', [5, 1, null], ['Trade essential'],
    [v('cross_section', 2.5), v('cores', 3), v('standard', 'BS 5467')]],
  ['SWA-4C-16', 'SWA Armoured Cable 4 Core 16mm² (per metre)', 'Prysmian', 'armoured', [], 'PUBLISHED', 'TRADE_HIDDEN', 'METRE', [10, 5, 500], [],
    [v('cross_section', 16), v('cores', 4), v('standard', 'BS 5467')]],
  ['FLEX-3183Y-10-50', '3183Y Flexible Cable 1.0mm² 3 Core 50m White', 'Prysmian', 'flex', [], 'DRAFT', 'PUBLIC', 'ROLL', [1, 1, null], [],
    [v('cross_section', 1), v('length', 50)]],
  ['MCB-B32-6KA', 'Hager 32A Type B MCB 6kA Single Pole', 'Hager', 'mcbs', [], 'PUBLISHED', 'PUBLIC', 'EACH', [1, 1, null], ['Best seller', '18th Edition'],
    [v('current_rating', 32), v('poles', '1'), v('tripping_curve', 'B'), v('breaking_capacity', 6)]],
  ['MCB-B06-6KA', 'Hager 6A Type B MCB 6kA Single Pole', 'Hager', 'mcbs', [], 'PUBLISHED', 'PUBLIC', 'EACH', [1, 1, null], [],
    [v('current_rating', 6), v('poles', '1'), v('tripping_curve', 'B'), v('breaking_capacity', 6)]],
  ['A9-C20-1P', 'Schneider Acti9 20A Type C MCB 10kA', 'Schneider Electric', 'mcbs', [], 'PUBLISHED', 'TRADE_ONLY', 'EACH', [1, 1, null], [],
    [v('current_rating', 20), v('poles', '1'), v('tripping_curve', 'C'), v('breaking_capacity', 10)]],
  ['RCBO-B40-30', 'Hager 40A 30mA Type A RCBO', 'Hager', 'rcbos', ['mcbs'], 'PUBLISHED', 'PUBLIC', 'EACH', [1, 1, null], ['18th Edition'],
    [v('current_rating', 40), v('poles', '1'), v('tripping_curve', 'B')]],
  ['CU-10W-DRCD-M', 'Hager 10 Way Dual RCD Metal Consumer Unit with SPD', 'Hager', 'metal-cu', [], 'PUBLISHED', 'PUBLIC', 'EACH', [1, 1, null], ['18th Edition', 'Best seller'],
    [v('current_rating', 100), v('poles', '2'), v('ways', 10)]],
  ['CU-6W-GARAGE', 'Click 6 Way Garage Consumer Unit', 'Click Scolmore', null, [], 'DRAFT', 'PUBLIC', 'EACH', [1, 1, null], [],
    []],
  ['MK-K2747-WHI', 'MK Logic Plus 13A Double Switched Socket White', 'MK Electric', 'sockets', [], 'PUBLISHED', 'PUBLIC', 'EACH', [1, 1, null], ['Best seller'],
    [v('finish', 'White'), v('current_rating', 13)]],
  ['DECO-13A-DBN', 'Click Deco 13A Double Switched Socket Black Nickel', 'Click Scolmore', 'sockets', [], 'PUBLISHED', 'RESTRICTED', 'EACH', [1, 1, null], [],
    [v('finish', 'Black nickel'), v('current_rating', 13)], { restrictedRangeId: ranges[0].id }],
  ['MK-USBC-DBL', 'MK Logic Plus 13A Double Socket with USB-C', 'MK Electric', 'sockets', [], 'ARCHIVED', 'PUBLIC', 'EACH', [1, 1, null], ['Clearance'],
    [v('finish', 'White'), v('current_rating', 13)]],
  ['MK-K4772-WHI', 'MK Logic Plus 2 Gang 2 Way Switch White', 'MK Electric', 'switches', [], 'PUBLISHED', 'PUBLIC', 'EACH', [1, 1, null], [],
    [v('finish', 'White'), v('current_rating', 10)]],
  ['CL-20A-DP-N', 'Click 20A Double Pole Switch with Neon', 'Click Scolmore', 'switches', [], 'DRAFT', 'PUBLIC', 'EACH', [1, 1, null], [],
    [v('finish', 'White')]],
  ['AU-M6-FR-40', 'Aurora m6 Fire Rated LED Downlight 6W 4000K', 'Aurora', 'downlights', [], 'PUBLISHED', 'PUBLIC', 'EACH', [1, 1, null], ['Fire rated', 'Best seller'],
    [v('wattage', 6), v('ip_rating', 'IP65'), v('colour_temperature', 4000), v('fire_rated', true)]],
  ['AU-EN-8W-10PK', 'Aurora Enlite 8W Fire Rated Downlight (pack of 10)', 'Aurora', 'downlights', [], 'PUBLISHED', 'TRADE_ONLY', 'PACK', [1, 1, null], ['Fire rated'],
    [v('wattage', 8), v('ip_rating', 'IP65'), v('colour_temperature', 3000), v('fire_rated', true)]],
  ['AN-EM-BH-3H', 'Ansell 3 Hour Emergency LED Bulkhead IP65', 'Ansell', 'emergency', [], 'PUBLISHED', 'PUBLIC', 'EACH', [1, 1, null], [],
    [v('wattage', 3), v('ip_rating', 'IP65')]],
  ['AN-BAT-5FT-40', 'Ansell LED Batten 5ft 40W IP65', 'Ansell', 'indoor', [], 'PUBLISHED', 'PUBLIC', 'EACH', [1, 1, null], [],
    [v('wattage', 40), v('ip_rating', 'IP65'), v('colour_temperature', 4000)]],
  ['WAGO-221-413', 'Wago 221-413 Lever Connector 3 Way (box of 50)', 'Wago', 'connectors', [], 'PUBLISHED', 'PUBLIC', 'BOX', [1, 1, null], ['Best seller', 'Trade essential'],
    [], { keywords: 'wago lever 3 way 221' }],
  ['WAGO-221-415', 'Wago 221-415 Lever Connector 5 Way (box of 25)', 'Wago', 'connectors', [], 'PUBLISHED', 'PUBLIC', 'BOX', [1, 1, null], [],
    []],
  ['JB-30A-4T', '30A 4 Terminal Junction Box', null, 'connectors', [], 'DRAFT', 'PUBLIC', 'EACH', [10, 10, null], [],
    []],
];

/** The drawing for a sample product, by its category and what its name says. */
function drawingFor(name, primary) {
  if (primary === 'armoured') return productDrawing('armoured');
  if (['twin-earth', 'flex'].includes(primary)) return productDrawing('drum', { sheath: /white/i.test(name) ? '#ffffff' : '#8f9499' });
  if (primary === 'mcbs') return productDrawing('mcb', { accent: /schneider/i.test(name) ? '#2e8b57' : '#2f6fb3' });
  if (primary === 'rcbos') return productDrawing('mcb', { accent: '#c8402f' });
  if (primary === 'metal-cu' || /consumer unit/i.test(name)) return productDrawing('board');
  if (primary === 'sockets') return productDrawing('socket', /nickel/i.test(name) ? { plate: '#5b5d61', insert: '#26282b' } : {});
  if (primary === 'switches') return productDrawing('switch');
  if (primary === 'downlights') return productDrawing('downlight');
  if (primary === 'emergency') return productDrawing('bulkhead');
  if (primary === 'indoor') return productDrawing('batten');
  if (/junction/i.test(name)) return productDrawing('junction');
  return productDrawing('connector', { ways: /5 way/i.test(name) ? 5 : 3 });
}

/** Merchandising the API does not have yet: promoted products, and a percentage off both prices. */
const SPONSORED = ['MCB-B32-6KA', 'AU-M6-FR-40'];
const DISCOUNTS = { 'AU-EN-8W-10PK': 10, 'MK-K4772-WHI': 15, 'AN-BAT-5FT-40': 5 };

const products = PRODUCTS.map(
  ([sku, name, brandName, primary, extra, status, visibility, sellingUnit, [min, step, max], tagNames, values, more = {}], i) => {
    const ageHours = 24 * 26 - i * 17;
    const everPublished = status !== 'DRAFT' || sku === 'TE-25-100-WH-LSZH';
    return {
      id: id('0c07', i + 1),
      sku,
      name,
      slug: slug(`${name} ${sku}`),
      shortDescription: more.shortDescription ?? null,
      description: null,
      manufacturerPartNumber: null,
      brandId: brandName ? brand(brandName) : null,
      primaryCategoryId: primary ? cat(primary) : null,
      additionalCategoryIds: extra.map(cat),
      tagIds: tagNames.map(tag),
      status,
      visibility,
      restrictedRangeId: more.restrictedRangeId ?? null,
      sellingUnit,
      minOrderQuantity: min,
      orderIncrement: step,
      maxOrderQuantity: max,
      vatRate: 'STANDARD',
      sponsored: SPONSORED.includes(sku),
      discountPercent: DISCOUNTS[sku] ?? null,
      keywords: more.keywords ?? null,
      seoTitle: null,
      seoDescription: null,
      metadata: null,
      values: Object.fromEntries(values),
      images: [{ id: id('0c08', i + 1), url: drawingFor(name, primary), altText: name, contentType: 'image/svg+xml', sizeBytes: 1200, sortOrder: 0 }],
      documents: [],
      relations: [],
      version: 1 + (i % 4),
      publishedAt: everPublished ? isoAgo(ageHours - 6) : null,
      createdAt: isoAgo(ageHours),
      updatedAt: isoAgo(Math.max(2, ageHours - 30 - (i % 5) * 11)),
    };
  },
);
const product = (sku) => products.find((p) => p.sku === sku);

product('TE-25-100-GY').relations = [
  { productId: product('WAGO-221-413').id, type: 'ACCESSORY' },
  { productId: product('TE-25-100-WH-LSZH').id, type: 'ALTERNATIVE' },
  // Other sizes of the same cable, chosen on this product's page.
  ...['TE-10-100-GY', 'TE-15-100-GY', 'TE-60-50-GY'].map((sku) => ({ productId: product(sku).id, type: 'SUB_PRODUCT' })),
];
product('MCB-B32-6KA').relations = [{ productId: product('MCB-B06-6KA').id, type: 'SUB_PRODUCT' }];
product('WAGO-221-413').relations = [{ productId: product('WAGO-221-415').id, type: 'SUB_PRODUCT' }];
product('AU-M6-FR-40').relations = [{ productId: product('AU-EN-8W-10PK').id, type: 'RELATED' }];

// ---------------------------------------------------------------------------- Imports

const UPLOADER = {
  id: '0193f5e2-0009-7000-8000-000000000005',
  email: 'tom.gallagher@bbew.co.uk',
  firstName: 'Tom',
  lastName: 'Gallagher',
};

const change = (field, label, before, after) => ({ field, label, before, after });

const imports = [
  {
    id: id('0c0a', 2),
    fileName: 'cable-specs-december.csv',
    sizeBytes: 4812,
    status: 'IN_REVIEW',
    uploadedBy: UPLOADER,
    ignoredColumns: ['Price', 'Stock'],
    createdAt: isoAgo(5),
    completedAt: null,
    rows: [
      {
        sku: 'TE-15-100-GY',
        action: 'UPDATE',
        changes: [change('shortDescription', 'Short description', null, 'Lighting circuits and low-load radials.')],
        apply: { shortDescription: 'Lighting circuits and low-load radials.' },
      },
      {
        sku: 'TE-60-50-GY',
        action: 'UPDATE',
        changes: [
          change('attributes.standard', 'Standard', null, 'BS 6004'),
          change('visibility', 'Visibility', 'TRADE_ONLY', 'PUBLIC'),
        ],
        apply: { visibility: 'PUBLIC', values: { [attr('standard').id]: 'BS 6004' } },
      },
      { sku: 'TE-25-100-GY', action: 'UNCHANGED', changes: [] },
      {
        sku: 'TE-40-100-GY',
        action: 'CREATE',
        changes: [
          change('name', 'Name', null, '6242Y Twin & Earth Cable 4.0mm² 100m Grey'),
          change('brand', 'Brand', null, 'Prysmian'),
          change('primaryCategory', 'Primary category', null, 'Twin & Earth'),
          change('attributes.cross_section', 'Cross-section', null, '4'),
          change('attributes.cores', 'Cores', null, '2'),
        ],
        apply: {
          create: {
            name: '6242Y Twin & Earth Cable 4.0mm² 100m Grey',
            brandId: brand('Prysmian'),
            primaryCategoryId: cat('twin-earth'),
            sellingUnit: 'DRUM',
            values: { [attr('cross_section').id]: 4, [attr('cores').id]: 2 },
          },
        },
      },
      {
        sku: 'SWA-3C-40',
        action: 'CREATE',
        changes: [
          change('name', 'Name', null, 'SWA Armoured Cable 3 Core 4mm² (per metre)'),
          change('primaryCategory', 'Primary category', null, 'Armoured Cable'),
          change('sellingUnit', 'Selling unit', null, 'METRE'),
        ],
        apply: {
          create: {
            name: 'SWA Armoured Cable 3 Core 4mm² (per metre)',
            brandId: brand('Prysmian'),
            primaryCategoryId: cat('armoured'),
            sellingUnit: 'METRE',
            values: { [attr('cross_section').id]: 4, [attr('cores').id]: 3 },
          },
        },
      },
      {
        sku: 'NYY-5C-10',
        action: 'INVALID',
        changes: [],
        errors: [
          { column: 'brand', message: 'No brand called "Lapp" exists. Create it first.' },
          { column: 'spec:cores', message: '"five" is not a number.' },
        ],
      },
      {
        sku: 'TE-25-100-GY',
        action: 'INVALID',
        changes: [],
        errors: [{ column: 'sku', message: 'This SKU appears more than once in the file (rows 4 and 8).' }],
      },
    ],
  },
  {
    id: id('0c0a', 1),
    fileName: 'initial-wiring-accessories.csv',
    sizeBytes: 2210,
    status: 'COMPLETED',
    uploadedBy: UPLOADER,
    ignoredColumns: [],
    createdAt: isoAgo(24 * 9),
    completedAt: isoAgo(24 * 9 - 1),
    rows: [
      { sku: 'MK-K2747-WHI', action: 'CREATE', state: 'APPROVED', changes: [change('name', 'Name', null, 'MK Logic Plus 13A Double Switched Socket White')] },
      { sku: 'MK-K4772-WHI', action: 'CREATE', state: 'APPROVED', changes: [change('name', 'Name', null, 'MK Logic Plus 2 Gang 2 Way Switch White')] },
      { sku: 'CL-20A-DP-N', action: 'CREATE', state: 'REJECTED', changes: [change('name', 'Name', null, 'Click 20A Double Pole Switch with Neon')] },
    ],
  },
].map((job, j) => ({
  ...job,
  rows: job.rows.map((row, i) => ({
    id: id('0c0b', (j + 1) * 1000 + i + 1),
    rowNumber: i + 2,
    sku: row.sku,
    action: row.action,
    state:
      row.state ??
      (row.action === 'UNCHANGED' || row.action === 'INVALID'
        ? 'NOT_APPLICABLE'
        : job.status === 'IN_REVIEW'
          ? 'PENDING'
          : 'APPROVED'),
    productId: row.action === 'UPDATE' || row.action === 'UNCHANGED' ? (product(row.sku)?.id ?? null) : null,
    changes: row.changes,
    errors: row.errors ?? [],
    failureReason: null,
    decidedBy: row.state && row.state !== 'NOT_APPLICABLE' ? { id: '0193f5e2-0000-7000-8000-000000000001', email: 'eleanor.wright@bbew.co.uk' } : null,
    decidedAt: row.state ? job.completedAt : null,
    apply: row.apply ?? null,
  })),
}));

// ---------------------------------------------------------------------------- Failed searches

const failedSearches = [
  ['ev charger 7kw', 23, 24 * 14, 3],
  ['wylex nh', 14, 24 * 20, 26],
  ['cat6 solid', 9, 24 * 11, 50],
  ['lutron dimmer', 6, 24 * 6, 8],
  ['fire rated gu10 pack', 4, 24 * 3, 30],
  ['cable cleats 7mm', 3, 24 * 2, 20],
  ['3 core and earth 1.5', 2, 30, 7],
].map(([query, searchCount, first, last]) => ({
  query,
  searchCount,
  firstSearchedAt: isoAgo(first),
  lastSearchedAt: isoAgo(last),
}));

/**
 * Sample retail price (inc. VAT) and stock by SKU, for the product list and details page. The catalogue API
 * has neither (docs/backend-review.md), so these stay out of the product records.
 */
export const productSamples = {
  'TE-10-100-GY': { priceIncVat: '42.50', available: 86, reserved: 3, lowStockLevel: 20 },
  'TE-15-100-GY': { priceIncVat: '52.95', available: 142, reserved: 6, lowStockLevel: 25 },
  'TE-25-100-GY': { priceIncVat: '68.95', available: 0, reserved: 0, lowStockLevel: 25 },
  'TE-60-50-GY': { priceIncVat: '94.20', available: 37, reserved: 4, lowStockLevel: 10 },
  'TE-25-100-WH-LSZH': { priceIncVat: '81.40', available: 48, reserved: 7, lowStockLevel: 20 },
  'SWA-3C-25': { priceIncVat: '3.85', available: 640, reserved: 2, lowStockLevel: 100 },
  'SWA-4C-16': { priceIncVat: '14.75', available: 9, reserved: 5, lowStockLevel: 50 },
  'FLEX-3183Y-10-50': { priceIncVat: '33.60', available: 72, reserved: 0, lowStockLevel: 20 },
  'MCB-B32-6KA': { priceIncVat: '7.45', available: 215, reserved: 3, lowStockLevel: 50 },
  'MCB-B06-6KA': { priceIncVat: '7.45', available: 188, reserved: 6, lowStockLevel: 50 },
  'A9-C20-1P': { priceIncVat: '12.90', available: 64, reserved: 1, lowStockLevel: 20 },
  'RCBO-B40-30': { priceIncVat: '31.80', available: 12, reserved: 4, lowStockLevel: 20 },
  'CU-10W-DRCD-M': { priceIncVat: '164.00', available: 28, reserved: 7, lowStockLevel: 10 },
  'CU-6W-GARAGE': { priceIncVat: '58.75', available: 33, reserved: 2, lowStockLevel: 10 },
  'MK-K2747-WHI': { priceIncVat: '6.85', available: 128, reserved: 5, lowStockLevel: 50 },
  'DECO-13A-DBN': { priceIncVat: '13.40', available: 76, reserved: 0, lowStockLevel: 20 },
  'MK-USBC-DBL': { priceIncVat: '21.95', available: 41, reserved: 3, lowStockLevel: 10 },
  'MK-K4772-WHI': { priceIncVat: '5.60', available: 254, reserved: 6, lowStockLevel: 50 },
  'CL-20A-DP-N': { priceIncVat: '9.80', available: 95, reserved: 1, lowStockLevel: 20 },
  'AU-M6-FR-40': { priceIncVat: '11.25', available: 310, reserved: 4, lowStockLevel: 50 },
  'AU-EN-8W-10PK': { priceIncVat: '89.99', available: 0, reserved: 0, lowStockLevel: 10, packSize: 10 },
  'AN-EM-BH-3H': { priceIncVat: '46.30', available: 52, reserved: 2, lowStockLevel: 10 },
  'AN-BAT-5FT-40': { priceIncVat: '38.95', available: 67, reserved: 5, lowStockLevel: 10 },
  'WAGO-221-413': { priceIncVat: '21.60', available: 118, reserved: 0, lowStockLevel: 25, packSize: 50 },
  'WAGO-221-415': { priceIncVat: '18.95', available: 8, reserved: 4, lowStockLevel: 10, packSize: 25 },
  'JB-30A-4T': { priceIncVat: '3.49', available: 164, reserved: 6, lowStockLevel: 25 },
};

/** A fresh copy of the sample catalogue. */
export function catalogueSeed() {
  return structuredClone({
    categories,
    categoryAttributes,
    attributes,
    brands,
    tags,
    ranges,
    products,
    imports,
    failedSearches,
  });
}
