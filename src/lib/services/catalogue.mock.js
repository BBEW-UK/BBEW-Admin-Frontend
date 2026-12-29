import { ApiError } from '@/lib/api/errors';
import {
  ATTRIBUTE_CODE_PATTERN,
  MAX_ADDITIONAL_CATEGORIES,
  MAX_CATEGORY_DEPTH,
  MAX_DOCUMENTS,
  MAX_IMAGES,
  PRODUCT_STATUSES,
  SELLING_UNITS,
  SKU_PATTERN,
  VAT_RATES,
  VISIBILITIES,
  slugify,
} from '@/lib/catalogue';
import { productSamples } from '@/lib/mock/catalogue';
import { delay } from '@/lib/mock/delay';
import { TAG_COLOUR_PATTERN } from '@/lib/tagColours';
import { stockOf, stockTotals } from '@/lib/mock/inventory';
import { fromPennies, pennies } from '@/lib/mock/seed';
import { MOCK_STAFF_USER, mockStore } from '@/lib/mock/store';

import { clone, paginate } from './service';

/**
 * Mock catalogue API: same methods and response shapes as the live services in
 * catalogue.js, and the backend's rules (ADR 0006) where the screens depend on them:
 * unique SKUs and slugs, quantity and restriction rules, what blocks publishing, version
 * conflicts, three category levels, "in use" deletes and staged CSV imports.
 *
 * Uploaded files stay in the browser (blob: URLs) and disappear on reload.
 */

const db = () => mockStore.catalogue;
const fail = (code, message, status = 400, details) => new ApiError({ code, message, status, details });
const notFound = (what) => fail('NOT_FOUND', `${what} not found.`, 404);
const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();
const key = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const text = (value) => {
  const trimmed = typeof value === 'string' ? value.trim() : value;
  return trimmed ? trimmed : null;
};

function find(list, id, what) {
  const item = list.find((x) => x.id === id);
  if (!item) throw notFound(what);
  return item;
}

// ---------------------------------------------------------------------------- Categories

const categoryById = (id) => db().categories.find((c) => c.id === id);

function ancestors(id) {
  const out = [];
  let current = categoryById(id);
  while (current?.parentId) {
    out.push(current.parentId);
    current = categoryById(current.parentId);
  }
  return out;
}

const depthOf = (category) => ancestors(category.id).length + 1;
const childrenOf = (id) => db().categories.filter((c) => c.parentId === id);

function subtreeHeight(id) {
  const children = childrenOf(id);
  return children.length ? 1 + Math.max(...children.map((c) => subtreeHeight(c.id))) : 1;
}

function descendants(id) {
  return childrenOf(id).flatMap((c) => [c.id, ...descendants(c.id)]);
}

const productCategoryIds = (p) => [p.primaryCategoryId, ...p.additionalCategoryIds].filter(Boolean);

function categoryDto(c) {
  return {
    id: c.id,
    parentId: c.parentId,
    name: c.name,
    slug: c.slug,
    description: c.description,
    depth: depthOf(c),
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    hiddenReason: c.hiddenReason ?? null,
    isFeatured: Boolean(c.isFeatured),
    seoTitle: c.seoTitle,
    seoDescription: c.seoDescription,
    productCount: db().products.filter((p) => productCategoryIds(p).includes(c.id)).length,
    childCount: childrenOf(c.id).length,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

const bySortThenName = (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

function tree(parentId = null) {
  return db()
    .categories.filter((c) => c.parentId === parentId)
    .sort(bySortThenName)
    .map((c) => ({ ...categoryDto(c), children: tree(c.id) }));
}

function assignment(rule) {
  const a = db().attributes.find((x) => x.id === rule.attributeId);
  return {
    attributeId: a.id,
    code: a.code,
    name: a.name,
    dataType: a.dataType,
    unit: a.unit,
    isRequired: rule.isRequired,
    isFilterable: rule.isFilterable,
    sortOrder: rule.sortOrder,
  };
}

function categoryDetail(c) {
  const rules = (id) => db().categoryAttributes.filter((r) => r.categoryId === id).sort((a, b) => a.sortOrder - b.sortOrder);
  const chain = [...ancestors(c.id)].reverse();
  return {
    ...categoryDto(c),
    breadcrumb: [...chain, c.id].map((id) => categoryById(id)).map((x) => ({ name: x.name, slug: x.slug })),
    attributes: rules(c.id).map(assignment),
    inheritedAttributes: chain.flatMap((id) =>
      rules(id).map((rule) => ({ ...assignment(rule), fromCategory: { id, name: categoryById(id).name } })),
    ),
  };
}

function assertUniqueSlug(list, slug, exceptId, what = 'URL slug') {
  if (list.some((x) => x.slug === slug && x.id !== exceptId)) {
    throw fail('SLUG_TAKEN', `The ${what} "${slug}" is already used. Choose another.`, 409, [{ slug }]);
  }
}

function assertUniqueName(list, name, exceptId, what, sameScope = () => true) {
  if (list.some((x) => key(x.name) === key(name) && x.id !== exceptId && sameScope(x))) {
    throw fail('NAME_TAKEN', `A ${what} called "${name.trim()}" already exists.`, 409, [{ name }]);
  }
}

function slugFor(value, name) {
  const slug = value ? String(value).trim().toLowerCase() : slugify(name);
  if (!slug) throw fail('SLUG_REQUIRED', 'A URL slug could not be made from the name. Give a slug.');
  return slug;
}

function placeCategory(category, parentId) {
  if (parentId) {
    if (parentId === category.id || descendants(category.id).includes(parentId)) {
      throw fail('CATEGORY_CYCLE', 'A category cannot be moved under itself or its subcategories.', 409);
    }
    const parent = categoryById(parentId);
    if (!parent) throw fail('UNKNOWN_REFERENCE', 'The parent category does not exist.', 400, [{ field: 'parentId' }]);
    const height = category.id && categoryById(category.id) ? subtreeHeight(category.id) : 1;
    if (depthOf(parent) + height > MAX_CATEGORY_DEPTH) {
      throw fail('CATEGORY_DEPTH_EXCEEDED', `Categories can be at most ${MAX_CATEGORY_DEPTH} levels deep.`, 409);
    }
  }
  category.parentId = parentId ?? null;
}

// ---------------------------------------------------------------------------- Specifications

const attributeById = (id) => db().attributes.find((a) => a.id === id);

/** Specifications that apply to a set of categories (with their ancestors). */
function applicable(categoryIds) {
  const scope = new Set(categoryIds.flatMap((id) => [id, ...ancestors(id)]));
  const result = new Map();
  for (const rule of db().categoryAttributes) {
    if (!scope.has(rule.categoryId)) continue;
    const current = result.get(rule.attributeId);
    result.set(rule.attributeId, {
      isRequired: (current?.isRequired ?? false) || rule.isRequired,
      sortOrder: Math.min(current?.sortOrder ?? Infinity, rule.sortOrder),
    });
  }
  return result;
}

function displayValue(attribute, raw) {
  if (raw === null || raw === undefined) return null;
  if (attribute.dataType === 'OPTION') return attribute.options.find((o) => o.id === raw)?.value ?? null;
  return raw;
}

/** A value from the API body or a CSV cell → stored form, or an error. */
function storedValue(attribute, value) {
  const invalid = (message) => fail('INVALID_ATTRIBUTE_VALUE', message, 400, [{ attribute: attribute.code }]);
  switch (attribute.dataType) {
    case 'NUMBER': {
      const n = typeof value === 'number' ? value : Number(String(value).trim());
      if (String(value).trim() === '' || !Number.isFinite(n)) throw invalid(`"${value}" is not a number for ${attribute.name}.`);
      return n;
    }
    case 'BOOLEAN': {
      if (typeof value === 'boolean') return value;
      const word = key(value);
      if (['yes', 'true', 'y', '1'].includes(word)) return true;
      if (['no', 'false', 'n', '0'].includes(word)) return false;
      throw invalid(`${attribute.name} must be yes or no.`);
    }
    case 'OPTION': {
      const match = attribute.options.find((o) => o.id === value || key(o.value) === key(value));
      if (!match) throw invalid(`"${value}" is not one of the options for ${attribute.name}.`);
      return match.id;
    }
    default: {
      const t = String(value).trim();
      if (!t || t.length > 500) throw invalid(`${attribute.name} must be 1–500 characters.`);
      return t;
    }
  }
}

function attributeDto(a) {
  return {
    id: a.id,
    code: a.code,
    name: a.name,
    dataType: a.dataType,
    unit: a.unit,
    description: a.description,
    options: [...a.options].sort((x, y) => x.sortOrder - y.sortOrder),
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

function assertOptions(options) {
  const seen = new Set();
  for (const o of options) {
    if (!text(o.value)) throw fail('INVALID_ATTRIBUTE_OPTIONS', 'Options cannot be empty.');
    if (seen.has(key(o.value))) throw fail('INVALID_ATTRIBUTE_OPTIONS', `The option "${o.value}" is listed twice.`);
    seen.add(key(o.value));
  }
}

// ---------------------------------------------------------------------------- Products

const productById = (id) => db().products.find((p) => p.id === id);

function publishProblems(p) {
  const problems = [];
  if (!p.primaryCategoryId) problems.push({ field: 'primaryCategoryId', message: 'Choose a primary category.' });
  for (const [attributeId, rule] of applicable(productCategoryIds(p))) {
    if (!rule.isRequired || p.values[attributeId] !== undefined) continue;
    const a = attributeById(attributeId);
    problems.push({ field: `attributes.${a.code}`, message: `Give a value for the required specification "${a.name}".` });
  }
  return problems;
}

const ref = (x) => (x ? { id: x.id, name: x.name } : null);
const sluggedRef = (x) => (x ? { id: x.id, name: x.name, slug: x.slug } : null);
const sortedImages = (p) => [...p.images].sort((a, b) => a.sortOrder - b.sortOrder);

const VAT_MULTIPLIER = { STANDARD: 1.2, REDUCED: 1.05, ZERO: 1, EXEMPT: 1 };

/** A price in pennies with VAT, and the same price after the product's own discount. */
function priced(netPennies, p) {
  const rate = VAT_MULTIPLIER[p.vatRate];
  const price = (net) => ({ net: fromPennies(Math.round(net)), gross: fromPennies(Math.round(net * rate)) });
  return { ...price(netPennies), sale: p.discountPercent ? price(netPennies * (1 - p.discountPercent / 100)) : null };
}

/** Sample prices are kept with 20% VAT; the price without VAT is what stays fixed. */
const retailNet = (p) => (productSamples[p.sku] ? pennies(productSamples[p.sku].priceIncVat) / 1.2 : null);

/** Sample price, and the stock Inventory shows; a product added in this session has neither. */
function commercial(p) {
  const net = retailNet(p);
  const price = net === null ? null : priced(net, p);
  return { priceIncVat: price?.gross ?? null, salePriceIncVat: price?.sale?.gross ?? null, stock: stockTotals(stockOf(p)) };
}

function summary(p) {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    slug: p.slug,
    status: p.status,
    visibility: p.visibility,
    brand: ref(db().brands.find((b) => b.id === p.brandId)),
    primaryCategory: sluggedRef(categoryById(p.primaryCategoryId)),
    mainImageUrl: sortedImages(p)[0]?.url ?? null,
    sponsored: Boolean(p.sponsored),
    discountPercent: p.discountPercent ?? null,
    vatRate: p.vatRate,
    version: p.version,
    updatedAt: p.updatedAt,
    ...commercial(p),
  };
}

/** A linked product: enough to show it as a card with its own price. */
const linkedDto = (p) => {
  const { id, sku, name, slug, status, visibility, primaryCategory, mainImageUrl, priceIncVat, salePriceIncVat } = summary(p);
  return { id, sku, name, slug, status, visibility, primaryCategory, mainImageUrl, priceIncVat, salePriceIncVat };
};

const subProductIds = (p) => p.relations.filter((r) => r.type === 'SUB_PRODUCT').map((r) => r.productId);

/** Sub-products are shown on their parent's page, so all of them share its category. */
function assertSubProductCategory(p) {
  const stranger = subProductIds(p).map(productById).find((x) => x && x.primaryCategoryId !== p.primaryCategoryId);
  if (stranger) {
    throw fail('SUB_PRODUCT_CATEGORY', `“${stranger.name}” is in another category, so it can’t be a sub-product of “${p.name}”.`, 409);
  }
  const parent = db().products.find((x) => x.id !== p.id && subProductIds(x).includes(p.id));
  if (parent && parent.primaryCategoryId !== p.primaryCategoryId) {
    throw fail('SUB_PRODUCT_CATEGORY', `This is a sub-product of “${parent.name}”, so it must stay in the same category. Take it off that product first.`, 409);
  }
}

function detail(p) {
  const rules = applicable(productCategoryIds(p));
  const ids = new Set([...rules.keys(), ...Object.keys(p.values)]);
  const specifications = [...ids]
    .map((id) => {
      const a = attributeById(id);
      const rule = rules.get(id);
      return {
        attributeId: id,
        code: a.code,
        name: a.name,
        dataType: a.dataType,
        unit: a.unit,
        value: displayValue(a, p.values[id]),
        isRequired: rule?.isRequired ?? false,
        applies: Boolean(rule),
        order: rule?.sortOrder ?? Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
    .map(({ order: _order, ...spec }) => spec);

  return clone({
    id: p.id,
    sku: p.sku,
    name: p.name,
    slug: p.slug,
    shortDescription: p.shortDescription,
    description: p.description,
    manufacturerPartNumber: p.manufacturerPartNumber,
    brand: sluggedRef(db().brands.find((b) => b.id === p.brandId)),
    primaryCategory: sluggedRef(categoryById(p.primaryCategoryId)),
    additionalCategories: p.additionalCategoryIds
      .map(categoryById)
      .filter(Boolean)
      .map(sluggedRef)
      .sort((a, b) => a.name.localeCompare(b.name)),
    status: p.status,
    visibility: p.visibility,
    restrictedRange: ref(db().ranges.find((r) => r.id === p.restrictedRangeId)),
    sellingUnit: p.sellingUnit,
    minOrderQuantity: p.minOrderQuantity,
    orderIncrement: p.orderIncrement,
    maxOrderQuantity: p.maxOrderQuantity,
    vatRate: p.vatRate,
    sponsored: Boolean(p.sponsored),
    discountPercent: p.discountPercent ?? null,
    keywords: p.keywords,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    metadata: p.metadata,
    tags: p.tagIds
      .map((id) => db().tags.find((t) => t.id === id))
      .filter(Boolean)
      .map((t) => ({ ...sluggedRef(t), colour: t.colour }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    specifications,
    images: sortedImages(p),
    documents: [...p.documents].sort((a, b) => a.sortOrder - b.sortOrder),
    relations: p.relations
      .map((r) => ({ type: r.type, product: productById(r.productId) }))
      .filter((r) => r.product)
      .map((r) => ({
        type: r.type,
        product: linkedDto(r.product),
      })),
    publishProblems: publishProblems(p),
    version: p.version,
    publishedAt: p.publishedAt,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  });
}

function assertQuantities({ minOrderQuantity: min, orderIncrement: step, maxOrderQuantity: max }) {
  const bad = (message) => fail('INVALID_QUANTITY_RULES', message);
  if (!Number.isInteger(step) || step < 1) throw bad('The order increment must be a whole number of at least 1.');
  if (!Number.isInteger(min) || min < 1) throw bad('The minimum order quantity must be at least 1.');
  if (min % step !== 0) throw bad(`The minimum order quantity (${min}) must be a multiple of the order increment (${step}).`);
  if (max !== null) {
    if (!Number.isInteger(max) || max < min) throw bad('The maximum order quantity must be at least the minimum order quantity.');
    if (max % step !== 0) throw bad(`The maximum order quantity (${max}) must be a multiple of the order increment (${step}).`);
  }
}

const unknown = (field, what) => fail('UNKNOWN_REFERENCE', `The ${what} does not exist.`, 400, [{ field }]);

/**
 * Applies a create/update body to a product record (a copy), checking the rules.
 * `values` (CSV imports) are already in stored form; `attributes` come from the API body.
 */
function applyFields(p, body) {
  const next = { ...p, values: { ...p.values } };
  const set = (field, transform = (x) => x) => {
    if (body[field] !== undefined) next[field] = transform(body[field]);
  };

  set('name', (v) => String(v).trim());
  set('shortDescription', text);
  set('description', text);
  set('manufacturerPartNumber', text);
  set('keywords', text);
  set('seoTitle', text);
  set('seoDescription', text);
  set('metadata');
  set('sellingUnit');
  set('vatRate');
  set('sponsored', Boolean);
  set('discountPercent');
  set('visibility');
  set('restrictedRangeId');
  set('minOrderQuantity');
  set('orderIncrement');
  set('maxOrderQuantity');
  set('status');
  if (body.slug !== undefined) next.slug = slugFor(body.slug, `${next.name} ${next.sku}`);

  if (body.brandId !== undefined) {
    if (body.brandId && !db().brands.some((b) => b.id === body.brandId)) throw unknown('brandId', 'brand');
    next.brandId = body.brandId;
  }
  if (body.primaryCategoryId !== undefined) {
    if (body.primaryCategoryId && !categoryById(body.primaryCategoryId)) throw unknown('primaryCategoryId', 'category');
    next.primaryCategoryId = body.primaryCategoryId;
  }
  if (body.additionalCategoryIds !== undefined) {
    if (body.additionalCategoryIds.length > MAX_ADDITIONAL_CATEGORIES) {
      throw fail('VALIDATION_ERROR', `At most ${MAX_ADDITIONAL_CATEGORIES} other categories.`);
    }
    if (body.additionalCategoryIds.some((id) => !categoryById(id))) throw unknown('additionalCategoryIds', 'category');
    next.additionalCategoryIds = [...new Set(body.additionalCategoryIds)];
  }
  next.additionalCategoryIds = next.additionalCategoryIds.filter((id) => id !== next.primaryCategoryId);
  if (body.tagIds !== undefined) {
    if (body.tagIds.some((id) => !db().tags.some((t) => t.id === id))) throw unknown('tagIds', 'tag');
    next.tagIds = [...new Set(body.tagIds)];
  }
  if (body.restrictedRangeId && !db().ranges.some((r) => r.id === body.restrictedRangeId)) {
    throw unknown('restrictedRangeId', 'restricted range');
  }

  if (!SELLING_UNITS.includes(next.sellingUnit) || !VAT_RATES.includes(next.vatRate) || !VISIBILITIES.includes(next.visibility)) {
    throw fail('VALIDATION_ERROR', 'Choose a valid selling unit, VAT rate and visibility.');
  }
  if (next.discountPercent && !(next.discountPercent > 0 && next.discountPercent < 100)) {
    throw fail('INVALID_DISCOUNT', 'The discount must be more than 0% and less than 100%.');
  }
  if (body.primaryCategoryId !== undefined) assertSubProductCategory(next);
  assertQuantities(next);
  if ((next.visibility === 'RESTRICTED') !== Boolean(next.restrictedRangeId)) {
    throw fail(
      'RESTRICTED_RANGE_REQUIRED',
      'Products with visibility RESTRICTED need a restricted range, and only they may have one.',
    );
  }

  const rules = applicable(productCategoryIds(next));
  for (const { attributeId, value } of body.attributes ?? []) {
    const a = attributeById(attributeId);
    if (!a) throw unknown('attributes', 'specification');
    if (value === null) {
      delete next.values[attributeId];
      continue;
    }
    if (!rules.has(attributeId)) {
      throw fail('ATTRIBUTE_NOT_APPLICABLE', `The specification "${a.name}" does not apply to this product's categories.`, 400, [{ attribute: a.code }]);
    }
    next.values[attributeId] = storedValue(a, value);
  }
  for (const [attributeId, value] of Object.entries(body.values ?? {})) {
    if (value === null) delete next.values[attributeId];
    else next.values[attributeId] = value;
  }

  for (const other of db().products) {
    if (other.id === next.id) continue;
    if (other.slug === next.slug) {
      throw fail('SLUG_TAKEN', `The URL slug "${next.slug}" is already used. Choose another.`, 409, [{ slug: next.slug }]);
    }
  }
  return next;
}

function assertVersion(p, expectedVersion) {
  if (expectedVersion !== undefined && expectedVersion !== p.version) {
    throw fail('PRODUCT_VERSION_CONFLICT', 'The product changed since you loaded it. Reload it and try again.', 409, [
      { expectedVersion, currentVersion: p.version },
    ]);
  }
}

function assertPublishable(p) {
  const problems = publishProblems(p);
  if (problems.length) {
    throw fail('PRODUCT_NOT_PUBLISHABLE', `The product cannot be published yet: ${problems.map((x) => x.message).join(' ')}`, 409, problems);
  }
}

/** Saves a changed copy: bumps the version, keeps publishing rules. */
function commit(before, next) {
  if (next.status === 'PUBLISHED') assertPublishable(next);
  if (next.status === 'PUBLISHED' && !next.publishedAt) next.publishedAt = now();
  next.version = before.version + 1;
  next.updatedAt = now();
  const list = db().products;
  list[list.indexOf(before)] = next;
  return next;
}

function createProduct(body) {
  const sku = String(body.sku ?? '').trim();
  if (!SKU_PATTERN.test(sku)) {
    throw fail('INVALID_SKU', 'SKUs start with a letter or digit and use only letters, digits and . _ / + - (64 at most).');
  }
  if (db().products.some((p) => p.sku.toUpperCase() === sku.toUpperCase())) {
    throw fail('SKU_TAKEN', `Another product already has SKU "${sku}".`, 409, [{ sku }]);
  }
  const blank = {
    id: newId(),
    sku,
    name: '',
    slug: '',
    shortDescription: null,
    description: null,
    manufacturerPartNumber: null,
    brandId: null,
    primaryCategoryId: null,
    additionalCategoryIds: [],
    tagIds: [],
    status: 'DRAFT',
    visibility: 'PUBLIC',
    restrictedRangeId: null,
    sellingUnit: 'EACH',
    minOrderQuantity: 1,
    orderIncrement: 1,
    maxOrderQuantity: null,
    vatRate: 'STANDARD',
    sponsored: false,
    discountPercent: null,
    keywords: null,
    seoTitle: null,
    seoDescription: null,
    metadata: null,
    values: {},
    images: [],
    documents: [],
    relations: [],
    version: 1,
    publishedAt: null,
    createdAt: now(),
    updatedAt: now(),
  };
  if (!text(body.name)) throw fail('VALIDATION_ERROR', 'Give the product a name.', 400, [{ path: 'name', message: 'Required.' }]);
  const product = applyFields(blank, { ...body, slug: body.slug ?? null, status: 'DRAFT' });
  db().products.unshift(product);
  return product;
}

function updateProduct(id, { expectedVersion, ...body }) {
  const before = find(db().products, id, 'Product');
  assertVersion(before, expectedVersion);
  return commit(before, applyFields(before, body));
}

function changeStatus(id, status, expectedVersion) {
  const before = find(db().products, id, 'Product');
  assertVersion(before, expectedVersion);
  if (!PRODUCT_STATUSES.includes(status)) throw fail('VALIDATION_ERROR', 'Unknown status.');
  return commit(before, { ...before, status });
}

/** Files stay in the browser: a blob: URL stands in for the media server. */
function storeFile(file, { types, maxBytes, count, limit, what }) {
  if (!file) throw fail('FILE_REQUIRED', 'Choose a file to upload.');
  if (!types.includes(file.type)) throw fail('UNSUPPORTED_FILE_TYPE', `Upload one of: ${types.join(', ')}.`, 415);
  if (file.size > maxBytes) throw fail('FILE_TOO_LARGE', `The file is larger than ${maxBytes / 1048576} MB.`, 413);
  if (count >= limit) throw fail('MEDIA_LIMIT_REACHED', `A product can have at most ${limit} ${what}.`, 409);
  return URL.createObjectURL(file);
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function touchMedia(p) {
  p.version += 1;
  p.updatedAt = now();
}

/** Sample prices: Trade is 12% under retail; the product's own discount comes off both. */
function pricesOf(p) {
  const { packSize = null } = productSamples[p.sku] ?? {};
  const net = retailNet(p);
  if (net === null) return { retail: null, trade: null, packSize, retailPerItem: null };
  const retail = priced(net, p);
  return { retail, trade: priced(net * 0.88, p), packSize, retailPerItem: packSize ? fromPennies(Math.round(pennies((retail.sale ?? retail).gross) / packSize)) : null };
}

const products = {
  async list({ q, status, visibility, brandId, categoryId, tagId, rangeId, limit = 25, cursor } = {}) {
    await delay();
    const term = key(q);
    const inCategory = categoryId ? new Set([categoryId, ...descendants(categoryId)]) : null;
    const matches = [...db().products]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter(
        (p) =>
          (!term || [p.name, p.sku, p.manufacturerPartNumber].some((v) => key(v).includes(term))) &&
          (!status || status === 'ALL' || p.status === status) &&
          (!visibility || visibility === 'ALL' || p.visibility === visibility) &&
          (!brandId || p.brandId === brandId) &&
          (!inCategory || productCategoryIds(p).some((id) => inCategory.has(id))) &&
          (!tagId || p.tagIds.includes(tagId)) &&
          (!rangeId || p.restrictedRangeId === rangeId),
      );
    const page = paginate(matches, { limit, cursor });
    return { items: clone(page.items.map(summary)), nextCursor: page.nextCursor };
  },

  async get(id) {
    await delay(300);
    return detail(find(db().products, id, 'Product'));
  },

  async pricing(id) {
    await delay(250);
    const p = find(db().products, id, 'Product');
    return pricesOf(p);
  },
  /**
   * What the storefront's product page shows (admin preview): the product, its prices and
   * stock, and its family — the parent and its sub-products, each with its own price.
   */
  async preview(id) {
    await delay(300);
    const p = find(db().products, id, 'Product');
    const parent = subProductIds(p).length ? p : db().products.find((x) => subProductIds(x).includes(p.id));
    const family = parent ? [parent, ...subProductIds(parent).map(productById).filter(Boolean)] : [];
    const card = (x) => ({ ...linkedDto(x), pricing: pricesOf(x), stock: commercial(x).stock });
    const shown = (x) => x.status === 'PUBLISHED' || x.id === p.id;
    return {
      product: detail(p),
      pricing: pricesOf(p),
      stock: commercial(p).stock,
      family: clone(family.filter(shown).map(card)),
      related: clone(p.relations.filter((r) => r.type !== 'SUB_PRODUCT').map((r) => productById(r.productId)).filter((x) => x && shown(x)).map(card)),
    };
  },
  async stock(id) {
    await delay(250);
    return commercial(find(db().products, id, 'Product')).stock;
  },

  /**
   * KPI figures. Status, visibility and category counts follow the data; stock
   * counts follow the list's sample stock. The 10,000-listing capacity is a sample figure.
   */
  async summary() {
    await delay(300);
    const list = db().products;
    const count = (test) => list.filter(test).length;
    return {
      total: list.length,
      published: count((p) => p.status === 'PUBLISHED'),
      publishedPublic: count((p) => p.status === 'PUBLISHED' && p.visibility === 'PUBLIC'),
      draft: count((p) => p.status === 'DRAFT'),
      archived: count((p) => p.status === 'ARCHIVED'),
      tradeEnabled: count((p) => p.visibility === 'TRADE_ONLY' || p.visibility === 'TRADE_HIDDEN'),
      uncategorised: count((p) => !p.primaryCategoryId),
      lowStock: count((p) => commercial(p).stock.status === 'LOW_STOCK'),
      outOfStock: count((p) => commercial(p).stock.status === 'OUT_OF_STOCK'),
      withSubProducts: count((p) => subProductIds(p).length > 0),
      subProducts: new Set(list.flatMap(subProductIds)).size,
      onOffer: count((p) => Boolean(p.discountPercent)),
      sponsored: count((p) => p.sponsored),
      capacity: 10000,
    };
  },

  async create(body) {
    await delay(500);
    return detail(createProduct(body));
  },

  async update(id, body) {
    await delay(500);
    return detail(updateProduct(id, body));
  },

  async changeStatus(id, { status, expectedVersion }) {
    await delay(450);
    return detail(changeStatus(id, status, expectedVersion));
  },

  async remove(id) {
    await delay(300);
    const p = find(db().products, id, 'Product');
    if (p.status !== 'DRAFT' || p.publishedAt) {
      throw fail('PRODUCT_NOT_DELETABLE', 'Only draft products that were never published can be deleted. Archive it instead.', 409);
    }
    db().products = db().products.filter((x) => x.id !== id);
    for (const other of db().products) other.relations = other.relations.filter((r) => r.productId !== id);
    return null;
  },

  async setRelations(id, relations) {
    await delay(350);
    const p = find(db().products, id, 'Product');
    for (const r of relations) {
      if (r.productId === id) throw fail('INVALID_RELATION', 'A product cannot be linked to itself.');
      if (!productById(r.productId)) throw unknown('relations', 'linked product');
    }
    const next = { ...p, relations: relations.map(({ productId, type }) => ({ productId, type })) };
    assertSubProductCategory(next);
    p.relations = next.relations;
    touchMedia(p);
    return detail(p);
  },

  async uploadImage(id, file) {
    await delay(700);
    const p = find(db().products, id, 'Product');
    const url = storeFile(file, { types: IMAGE_TYPES, maxBytes: 5 * 1048576, count: p.images.length, limit: MAX_IMAGES, what: 'images' });
    const image = {
      id: newId(),
      url,
      altText: null,
      contentType: file.type,
      sizeBytes: file.size,
      sortOrder: Math.max(-1, ...p.images.map((i) => i.sortOrder)) + 1,
    };
    p.images.push(image);
    touchMedia(p);
    return clone(image);
  },

  async updateImage(id, imageId, body) {
    await delay(250);
    const p = find(db().products, id, 'Product');
    const image = find(p.images, imageId, 'Image');
    if (body.altText !== undefined) image.altText = text(body.altText);
    if (body.sortOrder !== undefined) image.sortOrder = body.sortOrder;
    touchMedia(p);
    return clone(image);
  },

  async deleteImage(id, imageId) {
    await delay(250);
    const p = find(db().products, id, 'Product');
    find(p.images, imageId, 'Image');
    p.images = p.images.filter((i) => i.id !== imageId);
    touchMedia(p);
    return null;
  },

  async uploadDocument(id, file) {
    await delay(800);
    const p = find(db().products, id, 'Product');
    const url = storeFile(file, {
      types: ['application/pdf'],
      maxBytes: 20 * 1048576,
      count: p.documents.length,
      limit: MAX_DOCUMENTS,
      what: 'documents',
    });
    const document = {
      id: newId(),
      kind: 'OTHER',
      title: file.name.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/_+/g, ' ').trim() || 'Document',
      fileName: file.name,
      url,
      contentType: file.type,
      sizeBytes: file.size,
      sortOrder: Math.max(-1, ...p.documents.map((d) => d.sortOrder)) + 1,
    };
    p.documents.push(document);
    touchMedia(p);
    return clone(document);
  },

  async updateDocument(id, documentId, body) {
    await delay(250);
    const p = find(db().products, id, 'Product');
    const document = find(p.documents, documentId, 'Document');
    if (body.title !== undefined) {
      if (!text(body.title)) throw fail('VALIDATION_ERROR', 'Give the document a title.', 400, [{ path: 'title', message: 'Required.' }]);
      document.title = text(body.title);
    }
    if (body.kind !== undefined) document.kind = body.kind;
    if (body.sortOrder !== undefined) document.sortOrder = body.sortOrder;
    touchMedia(p);
    return clone(document);
  },

  async deleteDocument(id, documentId) {
    await delay(250);
    const p = find(db().products, id, 'Product');
    find(p.documents, documentId, 'Document');
    p.documents = p.documents.filter((d) => d.id !== documentId);
    touchMedia(p);
    return null;
  },

  async bulkEdit({ productIds, action }) {
    await delay(700);
    return bulk(productIds, (p) => {
      switch (action.type) {
        case 'SET_VISIBILITY':
          return updateProduct(p.id, { visibility: action.visibility, restrictedRangeId: action.restrictedRangeId ?? null });
        case 'SET_BRAND':
          return updateProduct(p.id, { brandId: action.brandId });
        case 'SET_SPONSORED':
          return updateProduct(p.id, { sponsored: action.sponsored });
        case 'SET_DISCOUNT':
          return updateProduct(p.id, { discountPercent: action.discountPercent });
        case 'SET_VAT':
          return updateProduct(p.id, { vatRate: action.vatRate });
        case 'ADD_TAGS':
          return updateProduct(p.id, { tagIds: [...p.tagIds, ...action.tagIds] });
        case 'REMOVE_TAGS':
          return updateProduct(p.id, { tagIds: p.tagIds.filter((t) => !action.tagIds.includes(t)) });
        case 'ADD_CATEGORIES': {
          const extra = action.categoryIds.filter((id) => id !== p.primaryCategoryId);
          return updateProduct(p.id, { additionalCategoryIds: [...p.additionalCategoryIds, ...extra] });
        }
        case 'REMOVE_CATEGORIES':
          if (action.categoryIds.includes(p.primaryCategoryId)) {
            throw fail('INVALID_RELATION', "The primary category can't be removed this way. Change it on the product first.");
          }
          return updateProduct(p.id, { additionalCategoryIds: p.additionalCategoryIds.filter((id) => !action.categoryIds.includes(id)) });
        default:
          throw fail('VALIDATION_ERROR', 'Unknown bulk action.');
      }
    });
  },

  async bulkStatus({ productIds, status }) {
    await delay(700);
    return bulk(productIds, (p) => changeStatus(p.id, status));
  },

  async exportCsv({ status } = {}) {
    await delay(600);
    const list = db().products.filter((p) => !status || status === 'ALL' || p.status === status);
    return new Blob([toCsv(exportHeader(), list.map(exportRow))], { type: 'text/csv;charset=utf-8' });
  },
};

function bulk(productIds, change) {
  const updated = [];
  const failed = [];
  for (const productId of productIds) {
    try {
      const p = productById(productId);
      if (!p) throw notFound('Product');
      change(p);
      updated.push(productId);
    } catch (error) {
      failed.push({ productId, code: error.code ?? 'ERROR', message: error.message });
    }
  }
  return { updated, failed };
}

// ---------------------------------------------------------------------------- CSV

const csvCell = (value) => {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (header, rows) => [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

const BASE_COLUMNS = [
  'sku', 'name', 'slug', 'short_description', 'description', 'manufacturer_part_number', 'brand',
  'primary_category', 'categories', 'status', 'visibility', 'restricted_range', 'selling_unit',
  'min_order_quantity', 'order_increment', 'max_order_quantity', 'vat_rate', 'keywords', 'tags',
  'seo_title', 'seo_description',
];
const specColumns = () => [...db().attributes].sort((a, b) => a.code.localeCompare(b.code)).map((a) => `spec:${a.code}`);
const exportHeader = () => [...BASE_COLUMNS, ...specColumns()];

function exportRow(p) {
  const name = (list, id) => list.find((x) => x.id === id)?.name ?? '';
  const values = [...db().attributes]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((a) => {
      const v = displayValue(a, p.values[a.id]);
      return typeof v === 'boolean' ? (v ? 'yes' : 'no') : v;
    });
  return [
    p.sku, p.name, p.slug, p.shortDescription, p.description, p.manufacturerPartNumber,
    name(db().brands, p.brandId), categoryById(p.primaryCategoryId)?.slug ?? '',
    p.additionalCategoryIds.map((id) => categoryById(id)?.slug).filter(Boolean).join('|'),
    p.status, p.visibility, name(db().ranges, p.restrictedRangeId), p.sellingUnit,
    p.minOrderQuantity, p.orderIncrement, p.maxOrderQuantity, p.vatRate, p.keywords,
    p.tagIds.map((id) => name(db().tags, id)).join('|'), p.seoTitle, p.seoDescription, ...values,
  ];
}

/** RFC 4180-ish parser: quoted cells, doubled quotes, CRLF or LF. */
function parseCsv(input) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = input.replace(/^﻿/, '');
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const ALIASES = {
  productcode: 'sku',
  productname: 'name',
  title: 'name',
  mpn: 'manufacturer_part_number',
  partnumber: 'manufacturer_part_number',
  manufacturerpartno: 'manufacturer_part_number',
  brandname: 'brand',
  manufacturer: 'brand',
  category: 'primary_category',
  additionalcategories: 'categories',
  unit: 'selling_unit',
  minqty: 'min_order_quantity',
  packincrement: 'order_increment',
  maxqty: 'max_order_quantity',
  vat: 'vat_rate',
};
const normaliseHeader = (h) => {
  const raw = h.trim();
  if (/^spec:/i.test(raw)) return `spec:${raw.slice(5).trim().toLowerCase()}`;
  const compact = raw.toLowerCase().replace(/[\s_-]+/g, '');
  const canonical = BASE_COLUMNS.find((c) => c.replace(/_/g, '') === compact);
  return canonical ?? ALIASES[compact] ?? null;
};

/** Field label and how a cell becomes a product value, for the columns the mock applies. */
const COLUMN_RULES = {
  name: { field: 'name', label: 'Name' },
  short_description: { field: 'shortDescription', label: 'Short description', clearable: true },
  description: { field: 'description', label: 'Description', clearable: true },
  manufacturer_part_number: { field: 'manufacturerPartNumber', label: 'Manufacturer part number', clearable: true },
  keywords: { field: 'keywords', label: 'Keywords', clearable: true },
  status: { field: 'status', label: 'Status', values: PRODUCT_STATUSES },
  visibility: { field: 'visibility', label: 'Visibility', values: VISIBILITIES },
  selling_unit: { field: 'sellingUnit', label: 'Selling unit', values: SELLING_UNITS },
  vat_rate: { field: 'vatRate', label: 'VAT rate', values: VAT_RATES },
};

/** Compares one CSV row with the catalogue: CREATE, UPDATE, UNCHANGED or INVALID. */
function stageRow(cells, header, seenSkus) {
  const errors = [];
  const changes = [];
  const apply = {};
  const cell = (column) => {
    const index = header.indexOf(column);
    return index === -1 ? '' : (cells[index] ?? '').trim();
  };
  const sku = cell('sku');
  if (!sku) errors.push({ column: 'sku', message: 'Required.' });
  else if (seenSkus.has(sku.toUpperCase())) errors.push({ column: 'sku', message: 'This SKU appears more than once in the file.' });
  seenSkus.add(sku.toUpperCase());
  const existing = db().products.find((p) => p.sku.toUpperCase() === sku.toUpperCase());

  for (const [column, rule] of Object.entries(COLUMN_RULES)) {
    const raw = cell(column);
    if (!raw) continue;
    let value = raw;
    if (raw.toLowerCase() === '[clear]') {
      if (!rule.clearable) {
        errors.push({ column, message: 'This value cannot be cleared.' });
        continue;
      }
      value = null;
    } else if (rule.values) {
      value = raw.toUpperCase();
      if (!rule.values.includes(value)) {
        errors.push({ column, message: `Use one of: ${rule.values.join(', ')}.` });
        continue;
      }
    }
    const before = existing ? existing[rule.field] : null;
    if (before !== value) {
      changes.push({ field: rule.field, label: rule.label, before: before ?? null, after: value });
      apply[rule.field] = value;
    }
  }

  const brandCell = cell('brand');
  if (brandCell) {
    const b = brandCell.toLowerCase() === '[clear]' ? null : db().brands.find((x) => key(x.name) === key(brandCell) || x.slug === key(brandCell));
    if (b === undefined) errors.push({ column: 'brand', message: `No brand called "${brandCell}" exists. Create it first.` });
    else if ((existing?.brandId ?? null) !== (b?.id ?? null)) {
      const before = db().brands.find((x) => x.id === existing?.brandId)?.name ?? null;
      changes.push({ field: 'brand', label: 'Brand', before, after: b?.name ?? null });
      apply.brandId = b?.id ?? null;
    }
  }

  const categoryCell = cell('primary_category');
  let primaryId = existing?.primaryCategoryId ?? null;
  if (categoryCell) {
    const c = db().categories.find((x) => x.slug === key(categoryCell));
    if (!c) errors.push({ column: 'primary_category', message: `No category with the slug "${categoryCell}".` });
    else if (primaryId !== c.id) {
      changes.push({ field: 'primaryCategory', label: 'Primary category', before: categoryById(primaryId)?.name ?? null, after: c.name });
      apply.primaryCategoryId = c.id;
      primaryId = c.id;
    }
  }

  const rules = applicable([primaryId, ...(existing?.additionalCategoryIds ?? [])].filter(Boolean));
  for (const column of header.filter((h) => h?.startsWith('spec:'))) {
    const raw = cell(column);
    if (!raw) continue;
    const a = db().attributes.find((x) => x.code === column.slice(5));
    if (!a) continue;
    const label = a.name;
    if (raw.toLowerCase() === '[clear]') {
      if (existing?.values[a.id] !== undefined) {
        changes.push({ field: `attributes.${a.code}`, label, before: String(displayValue(a, existing.values[a.id])), after: null });
        apply.values = { ...apply.values, [a.id]: null };
      }
      continue;
    }
    if (!rules.has(a.id)) {
      errors.push({ column, message: `${a.name} does not apply to the product's categories.` });
      continue;
    }
    try {
      const stored = storedValue(a, raw);
      if (existing?.values[a.id] !== stored) {
        const shown = (v) => (v === undefined || v === null ? null : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(displayValue(a, v)));
        changes.push({ field: `attributes.${a.code}`, label, before: shown(existing?.values[a.id]), after: shown(stored) });
        apply.values = { ...apply.values, [a.id]: stored };
      }
    } catch (error) {
      errors.push({ column, message: error.message });
    }
  }

  if (!existing && sku && !cell('name')) errors.push({ column: 'name', message: 'New products need a name.' });

  if (errors.length) return { sku: sku || null, action: 'INVALID', changes: [], errors, apply: null, productId: existing?.id ?? null };
  if (!existing) return { sku, action: 'CREATE', changes, errors: [], apply: { create: apply }, productId: null };
  if (!changes.length) return { sku, action: 'UNCHANGED', changes: [], errors: [], apply: null, productId: existing.id };
  return { sku, action: 'UPDATE', changes, errors: [], apply, productId: existing.id, productVersion: existing.version };
}

// ---------------------------------------------------------------------------- Imports

function importSummary(job) {
  const count = (action) => job.rows.filter((r) => r.action === action).length;
  return {
    id: job.id,
    fileName: job.fileName,
    sizeBytes: job.sizeBytes,
    status: job.status,
    uploadedBy: job.uploadedBy,
    rowCount: job.rows.length,
    createCount: count('CREATE'),
    updateCount: count('UPDATE'),
    unchangedCount: count('UNCHANGED'),
    invalidCount: count('INVALID'),
    ignoredColumns: job.ignoredColumns,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
  };
}

function importJob(job) {
  const rows = (state, action) => job.rows.filter((r) => r.state === state && (!action || r.action === action)).length;
  return clone({
    ...importSummary(job),
    progress: {
      pending: rows('PENDING'),
      pendingCreates: rows('PENDING', 'CREATE'),
      pendingUpdates: rows('PENDING', 'UPDATE'),
      approved: rows('APPROVED'),
      rejected: rows('REJECTED'),
      failed: rows('FAILED'),
    },
  });
}

const rowDto = ({ apply: _apply, productVersion: _version, ...row }) => clone(row);

function applyRow(row) {
  if (row.action === 'CREATE') {
    const { values, ...fields } = row.apply.create;
    const created = createProduct({ ...fields, sku: row.sku });
    if (values) commit(created, applyFields(created, { values }));
    if (fields.status === 'PUBLISHED') changeStatus(created.id, 'PUBLISHED');
    return created.id;
  }
  const p = productById(row.productId);
  if (!p) throw new Error('The product no longer exists.');
  if (row.productVersion !== undefined && p.version !== row.productVersion) {
    throw new Error('The product changed after the file was uploaded. Upload the file again to compare with the latest version.');
  }
  commit(p, applyFields(p, row.apply));
  return p.id;
}

const STAFF = { id: MOCK_STAFF_USER.userId, email: MOCK_STAFF_USER.email };

const imports = {
  async template() {
    await delay(300);
    return new Blob([toCsv(exportHeader(), [])], { type: 'text/csv;charset=utf-8' });
  },

  async upload(file) {
    await delay(900);
    if (!file) throw fail('FILE_REQUIRED', 'Choose a file to upload.');
    if (file.size > 10 * 1048576) throw fail('FILE_TOO_LARGE', 'The file is larger than 10 MB.', 413);
    const table = parseCsv(await file.text());
    if (table.length < 1) throw fail('IMPORT_FILE_INVALID', 'The file is empty.');
    const [rawHeader, ...body] = table;
    const header = rawHeader.map(normaliseHeader);
    if (!header.includes('sku')) throw fail('IMPORT_FILE_INVALID', 'The file needs a "sku" column.');
    if (body.length > 20000) throw fail('IMPORT_FILE_INVALID', 'The file has more than 20,000 rows.');
    const repeated = header.filter((h, i) => h && header.indexOf(h) !== i);
    if (repeated.length) throw fail('IMPORT_FILE_INVALID', `The column "${repeated[0]}" appears twice.`);

    const seen = new Set();
    const createdAt = now();
    const job = {
      id: newId(),
      fileName: file.name,
      sizeBytes: file.size,
      status: 'IN_REVIEW',
      uploadedBy: { id: MOCK_STAFF_USER.userId, email: MOCK_STAFF_USER.email, firstName: MOCK_STAFF_USER.firstName, lastName: MOCK_STAFF_USER.lastName },
      ignoredColumns: rawHeader.filter((_, i) => header[i] === null).map((h) => h.trim()),
      createdAt,
      completedAt: null,
      rows: body.map((cells, i) => {
        const staged = stageRow(cells, header, seen);
        return {
          id: newId(),
          rowNumber: i + 2,
          state: staged.action === 'CREATE' || staged.action === 'UPDATE' ? 'PENDING' : 'NOT_APPLICABLE',
          failureReason: null,
          decidedBy: null,
          decidedAt: null,
          ...staged,
        };
      }),
    };
    if (!job.rows.some((r) => r.state === 'PENDING')) {
      job.status = 'COMPLETED';
      job.completedAt = createdAt;
    }
    db().imports.unshift(job);
    return importJob(job);
  },

  async list({ status, cursor } = {}) {
    await delay();
    const matches = db().imports.filter((j) => !status || status === 'ALL' || j.status === status);
    const page = paginate(matches, { cursor });
    return { items: clone(page.items.map(importSummary)), nextCursor: page.nextCursor };
  },

  async summary() {
    await delay(300);
    const jobs = db().imports;
    const rows = (test) => jobs.reduce((sum, job) => sum + job.rows.filter(test).length, 0);
    return {
      jobs: jobs.length,
      created: rows((r) => r.action === 'CREATE' && r.state === 'APPROVED'),
      updated: rows((r) => r.action === 'UPDATE' && r.state === 'APPROVED'),
      failedRows: rows((r) => r.action === 'INVALID' || r.state === 'FAILED'),
      inReview: jobs.filter((j) => j.status === 'IN_REVIEW').length,
      lastImportAt: jobs.reduce((latest, j) => (!latest || j.createdAt > latest ? j.createdAt : latest), null),
    };
  },

  async get(id) {
    await delay(300);
    return importJob(find(db().imports, id, 'Import'));
  },

  async rows(id, { action, state, cursor, limit = 50 } = {}) {
    await delay(350);
    const job = find(db().imports, id, 'Import');
    const after = Number(cursor ?? 0);
    const matches = job.rows.filter(
      (r) => r.rowNumber > after && (!action || action === 'ALL' || r.action === action) && (!state || r.state === state),
    );
    const items = matches.slice(0, limit);
    return { items: items.map(rowDto), nextCursor: matches.length > limit ? items.at(-1).rowNumber : null };
  },

  async decide(id, { decision, rowIds, action }) {
    await delay(700);
    const job = find(db().imports, id, 'Import');
    if (job.status !== 'IN_REVIEW') throw fail('IMPORT_NOT_IN_REVIEW', 'This import is closed: its rows can no longer change.', 409);
    const targets = rowIds
      ? job.rows.filter((r) => rowIds.includes(r.id))
      : job.rows.filter((r) => r.state === 'PENDING' && (!action || r.action === action)).slice(0, 500);
    const result = { approved: 0, rejected: 0, skipped: 0, failed: [] };
    for (const row of targets) {
      if (row.state !== 'PENDING') {
        result.skipped += 1;
        continue;
      }
      row.decidedBy = STAFF;
      row.decidedAt = now();
      if (decision === 'REJECT') {
        row.state = 'REJECTED';
        result.rejected += 1;
        continue;
      }
      try {
        row.productId = applyRow(row);
        row.state = 'APPROVED';
        result.approved += 1;
      } catch (error) {
        row.state = 'FAILED';
        row.failureReason = error.message;
        result.failed.push({ rowId: row.id, rowNumber: row.rowNumber, sku: row.sku, reason: error.message });
      }
    }
    const remainingPending = job.rows.filter((r) => r.state === 'PENDING').length;
    if (remainingPending === 0) {
      job.status = 'COMPLETED';
      job.completedAt = now();
    }
    return { ...result, remainingPending };
  },

  async cancel(id) {
    await delay(500);
    const job = find(db().imports, id, 'Import');
    if (job.status !== 'IN_REVIEW') throw fail('IMPORT_NOT_IN_REVIEW', 'This import is closed: its rows can no longer change.', 409);
    for (const row of job.rows) {
      if (row.state !== 'PENDING') continue;
      row.state = 'REJECTED';
      row.decidedBy = STAFF;
      row.decidedAt = now();
    }
    job.status = 'CANCELLED';
    job.completedAt = now();
    return importJob(job);
  },

  async failedSearches({ sort = 'count', days, limit = 50 } = {}) {
    await delay(350);
    const since = days ? Date.now() - days * 24 * 3600 * 1000 : 0;
    return clone(
      db()
        .failedSearches.filter((s) => Date.parse(s.lastSearchedAt) >= since)
        .sort((a, b) =>
          sort === 'recent'
            ? b.lastSearchedAt.localeCompare(a.lastSearchedAt)
            : b.searchCount - a.searchCount || b.lastSearchedAt.localeCompare(a.lastSearchedAt),
        )
        .slice(0, limit),
    );
  },
};

// ---------------------------------------------------------------------------- Taxonomy

function inUse(what, message, counts) {
  return fail('IN_USE', message, 409, [{ entity: what, ...counts }]);
}

const brandDto = (b) => clone({ ...b, productCount: db().products.filter((p) => p.brandId === b.id).length });
const tagDto = (t) => clone({ ...t, productCount: db().products.filter((p) => p.tagIds.includes(t.id)).length });

function tagColour(value) {
  if (!value) return null;
  if (!TAG_COLOUR_PATTERN.test(value)) throw fail('VALIDATION_ERROR', 'Choose a colour for the tag.', 400, [{ path: 'colour', message: 'Use a colour like #375fc1.' }]);
  return value.toLowerCase();
}

function rangeDto(r) {
  const { accountIds, ...rest } = r;
  return clone({
    ...rest,
    accountCount: accountIds.length,
    productCount: db().products.filter((p) => p.restrictedRangeId === r.id).length,
  });
}

function rangeDetail(r) {
  return clone({
    ...rangeDto(r),
    accounts: r.accountIds
      .map((id) => mockStore.customers.find((a) => a.id === id))
      .filter(Boolean)
      .map((a) => ({ id: a.id, name: a.name, accountType: a.accountType, accountStatus: a.accountStatus })),
  });
}

function stamp(record) {
  record.updatedAt = now();
  return record;
}

const taxonomy = {
  // ---- KPI figures the API has no data for (sample figures; nulls in live mode)
  async categoryExtras() {
    await delay(250);
    const { products: list } = db();
    const categorised = list.filter((p) => p.primaryCategoryId).length;
    return {
      categorisedProducts: categorised,
      uncategorisedProducts: list.length - categorised,
    };
  },

  async tagExtras() {
    await delay(250);
    const { tags, products: list } = db();
    const tagged = list.filter((p) => p.tagIds.length > 0).length;
    return { active: tags.length, taggedProducts: tagged, untaggedProducts: list.length - tagged };
  },

  // ---- Categories
  async listCategories() {
    await delay(350);
    return clone(tree());
  },

  async getCategory(id) {
    await delay(300);
    return clone(categoryDetail(find(db().categories, id, 'Category')));
  },

  async createCategory(body) {
    await delay(450);
    const category = {
      id: newId(),
      parentId: null,
      name: String(body.name ?? '').trim(),
      slug: slugFor(body.slug, body.name),
      description: text(body.description),
      sortOrder: body.sortOrder ?? 0,
      isActive: body.isActive ?? true,
      hiddenReason: body.hiddenReason ?? null,
      isFeatured: body.isFeatured ?? false,
      seoTitle: text(body.seoTitle),
      seoDescription: text(body.seoDescription),
      createdAt: now(),
      updatedAt: now(),
    };
    placeCategory(category, body.parentId ?? null);
    assertUniqueName(db().categories, category.name, null, 'category here', (c) => c.parentId === category.parentId);
    assertUniqueSlug(db().categories, category.slug);
    db().categories.push(category);
    return clone(categoryDto(category));
  },

  async updateCategory(id, body) {
    await delay(450);
    const current = find(db().categories, id, 'Category');
    const next = { ...current };
    if (body.parentId !== undefined) placeCategory(next, body.parentId);
    for (const field of ['name', 'sortOrder', 'isActive', 'hiddenReason', 'isFeatured']) if (body[field] !== undefined) next[field] = body[field];
    if (next.isActive) next.hiddenReason = null;
    for (const field of ['description', 'seoTitle', 'seoDescription']) if (body[field] !== undefined) next[field] = text(body[field]);
    if (body.slug !== undefined) next.slug = slugFor(body.slug, next.name);
    next.name = next.name.trim();
    assertUniqueName(db().categories, next.name, id, 'category here', (c) => c.parentId === next.parentId);
    assertUniqueSlug(db().categories, next.slug, id);
    Object.assign(current, stamp(next));
    return clone(categoryDto(current));
  },

  async deleteCategory(id) {
    await delay(350);
    const c = find(db().categories, id, 'Category');
    const children = childrenOf(id).length;
    const productCount = db().products.filter((p) => productCategoryIds(p).includes(id)).length;
    if (children || productCount) {
      throw inUse('category', `"${c.name}" still has ${children} subcategories and ${productCount} products.`, { subcategories: children, products: productCount });
    }
    db().categories = db().categories.filter((x) => x.id !== id);
    db().categoryAttributes = db().categoryAttributes.filter((r) => r.categoryId !== id);
    return null;
  },

  async setCategoryAttributes(id, attributes) {
    await delay(450);
    const c = find(db().categories, id, 'Category');
    for (const rule of attributes) {
      const a = attributeById(rule.attributeId);
      if (!a) throw unknown('attributes', 'specification');
      if (rule.isFilterable && a.dataType === 'TEXT') {
        throw fail('ATTRIBUTE_NOT_FILTERABLE', `"${a.name}" is a text specification, so it cannot be a filter.`);
      }
    }
    db().categoryAttributes = [
      ...db().categoryAttributes.filter((r) => r.categoryId !== id),
      ...attributes.map((rule, i) => ({
        categoryId: id,
        attributeId: rule.attributeId,
        isRequired: Boolean(rule.isRequired),
        isFilterable: Boolean(rule.isFilterable),
        sortOrder: i * 10,
      })),
    ];
    stamp(c);
    return clone(categoryDetail(c));
  },

  // ---- Brands
  async listBrands({ q, isActive } = {}) {
    await delay(350);
    const term = key(q);
    return db()
      .brands.filter((b) => (!term || key(b.name).includes(term)) && (isActive === undefined || String(b.isActive) === String(isActive)))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(brandDto);
  },

  async createBrand(body) {
    await delay(450);
    const brand = {
      id: newId(),
      name: String(body.name ?? '').trim(),
      slug: slugFor(body.slug, body.name),
      description: text(body.description),
      websiteUrl: text(body.websiteUrl),
      logoUrl: null,
      isActive: body.isActive ?? true,
      seoTitle: text(body.seoTitle),
      seoDescription: text(body.seoDescription),
      createdAt: now(),
      updatedAt: now(),
    };
    assertUniqueName(db().brands, brand.name, null, 'brand');
    assertUniqueSlug(db().brands, brand.slug);
    db().brands.push(brand);
    return brandDto(brand);
  },

  async updateBrand(id, body) {
    await delay(450);
    const current = find(db().brands, id, 'Brand');
    const next = { ...current };
    for (const field of ['name', 'isActive']) if (body[field] !== undefined) next[field] = body[field];
    for (const field of ['description', 'websiteUrl', 'seoTitle', 'seoDescription']) if (body[field] !== undefined) next[field] = text(body[field]);
    if (body.slug !== undefined) next.slug = slugFor(body.slug, next.name);
    next.name = next.name.trim();
    assertUniqueName(db().brands, next.name, id, 'brand');
    assertUniqueSlug(db().brands, next.slug, id);
    Object.assign(current, stamp(next));
    return brandDto(current);
  },

  async deleteBrand(id) {
    await delay(350);
    const b = find(db().brands, id, 'Brand');
    const count = db().products.filter((p) => p.brandId === id).length;
    if (count) throw inUse('brand', `${count} products use the brand "${b.name}".`, { products: count });
    db().brands = db().brands.filter((x) => x.id !== id);
    return null;
  },

  async uploadBrandLogo(id, file) {
    await delay(700);
    const b = find(db().brands, id, 'Brand');
    if (!file) throw fail('FILE_REQUIRED', 'Choose a file to upload.');
    if (!IMAGE_TYPES.includes(file.type)) throw fail('UNSUPPORTED_FILE_TYPE', `Upload one of: ${IMAGE_TYPES.join(', ')}.`, 415);
    if (file.size > 5 * 1048576) throw fail('FILE_TOO_LARGE', 'The file is larger than 5 MB.', 413);
    b.logoUrl = URL.createObjectURL(file);
    return brandDto(stamp(b));
  },

  async deleteBrandLogo(id) {
    await delay(300);
    const b = find(db().brands, id, 'Brand');
    b.logoUrl = null;
    return brandDto(stamp(b));
  },

  // ---- Tags
  async listTags({ q } = {}) {
    await delay(300);
    const term = key(q);
    return db()
      .tags.filter((t) => !term || key(t.name).includes(term))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(tagDto);
  },

  async createTag(body) {
    await delay(400);
    const tag = { id: newId(), name: String(body.name ?? '').trim(), slug: slugFor(body.slug, body.name), colour: tagColour(body.colour) };
    assertUniqueName(db().tags, tag.name, null, 'tag');
    assertUniqueSlug(db().tags, tag.slug);
    db().tags.push(tag);
    return tagDto(tag);
  },

  async updateTag(id, body) {
    await delay(400);
    const current = find(db().tags, id, 'Tag');
    const next = { ...current };
    if (body.name !== undefined) next.name = body.name.trim();
    if (body.slug !== undefined) next.slug = slugFor(body.slug, next.name);
    if (body.colour !== undefined) next.colour = tagColour(body.colour);
    assertUniqueName(db().tags, next.name, id, 'tag');
    assertUniqueSlug(db().tags, next.slug, id);
    Object.assign(current, next);
    return tagDto(current);
  },

  async deleteTag(id) {
    await delay(300);
    find(db().tags, id, 'Tag');
    db().tags = db().tags.filter((t) => t.id !== id);
    for (const p of db().products) p.tagIds = p.tagIds.filter((t) => t !== id);
    return null;
  },

  // ---- Specifications
  async listAttributes() {
    await delay(300);
    return clone([...db().attributes].sort((a, b) => a.name.localeCompare(b.name)).map(attributeDto));
  },

  async getAttribute(id) {
    await delay(300);
    const a = find(db().attributes, id, 'Specification');
    return clone({
      ...attributeDto(a),
      productCount: db().products.filter((p) => p.values[id] !== undefined).length,
      categoryCount: db().categoryAttributes.filter((r) => r.attributeId === id).length,
    });
  },

  async createAttribute(body) {
    await delay(450);
    const code = String(body.code ?? '').trim();
    if (!ATTRIBUTE_CODE_PATTERN.test(code)) {
      throw fail('VALIDATION_ERROR', 'Invalid code.', 400, [{ path: 'code', message: 'Lower-case letters, digits and _; start with a letter (max 50).' }]);
    }
    if (db().attributes.some((a) => a.code === code)) {
      throw fail('NAME_TAKEN', `A specification with the code "${code}" already exists.`, 409);
    }
    assertUniqueName(db().attributes, body.name, null, 'specification');
    const options = body.dataType === 'OPTION' ? (body.options ?? []) : [];
    assertOptions(options);
    const attribute = {
      id: newId(),
      code,
      name: body.name.trim(),
      dataType: body.dataType,
      unit: text(body.unit),
      description: text(body.description),
      options: options.map((o, i) => ({ id: newId(), value: o.value.trim(), sortOrder: i })),
      createdAt: now(),
      updatedAt: now(),
    };
    db().attributes.push(attribute);
    return clone(attributeDto(attribute));
  },

  async updateAttribute(id, body) {
    await delay(450);
    const a = find(db().attributes, id, 'Specification');
    const used = db().products.filter((p) => p.values[id] !== undefined);
    if (body.dataType !== undefined && body.dataType !== a.dataType && used.length) {
      throw fail('ATTRIBUTE_TYPE_LOCKED', 'Products already have values for this specification, so its data type cannot change.', 409);
    }
    if (body.name !== undefined) assertUniqueName(db().attributes, body.name, id, 'specification');
    if (body.options !== undefined) {
      assertOptions(body.options);
      const kept = new Set(body.options.map((o) => o.id).filter(Boolean));
      const removedInUse = a.options.find((o) => !kept.has(o.id) && used.some((p) => p.values[id] === o.id));
      if (removedInUse) {
        throw fail('INVALID_ATTRIBUTE_OPTIONS', `The option "${removedInUse.value}" is used by products, so it cannot be removed.`);
      }
      a.options = body.options.map((o, i) => ({ id: o.id ?? newId(), value: o.value.trim(), sortOrder: i }));
    }
    if (body.name !== undefined) a.name = body.name.trim();
    if (body.dataType !== undefined) a.dataType = body.dataType;
    if (body.unit !== undefined) a.unit = text(body.unit);
    if (body.description !== undefined) a.description = text(body.description);
    if (a.dataType === 'TEXT') {
      for (const rule of db().categoryAttributes) if (rule.attributeId === id) rule.isFilterable = false;
    }
    return clone(attributeDto(stamp(a)));
  },

  /** `force` (ADR 0012) also removes it from its categories and its values from products. */
  async deleteAttribute(id, { force = false } = {}) {
    await delay(350);
    const a = find(db().attributes, id, 'Specification');
    if (force) {
      db().categoryAttributes = db().categoryAttributes.filter((r) => r.attributeId !== id);
      for (const p of db().products) delete p.values[id];
    }
    const products = db().products.filter((p) => p.values[id] !== undefined).length;
    const categories = db().categoryAttributes.filter((r) => r.attributeId === id).length;
    if (products || categories) {
      throw inUse('attribute', `"${a.name}" is used by ${categories} categories and ${products} products.`, { categories, products });
    }
    db().attributes = db().attributes.filter((x) => x.id !== id);
    return null;
  },

  // ---- Restricted ranges
  async listRanges() {
    await delay(300);
    return [...db().ranges].sort((a, b) => a.name.localeCompare(b.name)).map(rangeDto);
  },

  async getRange(id) {
    await delay(300);
    return rangeDetail(find(db().ranges, id, 'Restricted range'));
  },

  async createRange(body) {
    await delay(400);
    assertUniqueName(db().ranges, body.name, null, 'restricted range');
    const range = { id: newId(), name: body.name.trim(), description: text(body.description), accountIds: [], createdAt: now(), updatedAt: now() };
    db().ranges.push(range);
    return rangeDto(range);
  },

  async updateRange(id, body) {
    await delay(400);
    const r = find(db().ranges, id, 'Restricted range');
    if (body.name !== undefined) {
      assertUniqueName(db().ranges, body.name, id, 'restricted range');
      r.name = body.name.trim();
    }
    if (body.description !== undefined) r.description = text(body.description);
    return rangeDto(stamp(r));
  },

  async deleteRange(id) {
    await delay(300);
    const r = find(db().ranges, id, 'Restricted range');
    const count = db().products.filter((p) => p.restrictedRangeId === id).length;
    if (count) throw inUse('range', `${count} products are in the range "${r.name}".`, { products: count });
    db().ranges = db().ranges.filter((x) => x.id !== id);
    return null;
  },

  async addRangeAccount(id, accountId) {
    await delay(350);
    const r = find(db().ranges, id, 'Restricted range');
    if (!mockStore.customers.some((a) => a.id === accountId)) throw notFound('Customer account');
    if (!r.accountIds.includes(accountId)) r.accountIds.push(accountId);
    return rangeDetail(stamp(r));
  },

  async removeRangeAccount(id, accountId) {
    await delay(350);
    const r = find(db().ranges, id, 'Restricted range');
    if (!r.accountIds.includes(accountId)) throw notFound('Account in range');
    r.accountIds = r.accountIds.filter((x) => x !== accountId);
    return rangeDetail(stamp(r));
  },
};

export const catalogueMock = { products, taxonomy, imports };
