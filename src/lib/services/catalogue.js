import { apiDownload, apiRequest, fileBody, mediaUrl, toQuery } from '@/lib/api/http';
import { ApiError } from '@/lib/api/errors';
import { IS_MOCK } from '@/lib/config';

import { catalogueMock } from './catalogue.mock';
import { stockFigures, summaryOf } from './reports';
import { defineService, eachOf, toPage } from './service';

/**
 * Catalogue (backend Phase 2: BBEW-Backend docs/api/catalogue.md, ADR 0006). Everything
 * is under /admin/catalogue. Three services share one backend module:
 *
 * productsService
 *   list(query)                         → { items: ProductSummary[], nextCursor }
 *                                         (mock rows add sample `priceIncVat` and `stock`; see PRODUCT_LIST_FEATURES)
 *   get(id)                             → Product (with specifications, media, links, publishProblems)
 *   pricing(id)                         → { retail, trade: { net, gross } | null, packSize, retailPerItem }
 *   preview(id)                         → { product, pricing, stock, family[], related[] } (the customer's page)
 *   stock(id)                           → { available, reserved, onHand, incoming, lowStockLevel, status }
 *   create(body) / update(id, body)     → Product   (update: only changed fields + expectedVersion)
 *   changeStatus(id, { status, expectedVersion }) → Product
 *   remove(id)                          → null      (never-published drafts only)
 *   setRelations(id, relations)         → Product
 *   uploadImage(id, file) / updateImage(id, imageId, body) / deleteImage(id, imageId)
 *   uploadDocument(id, file) / updateDocument(id, documentId, body) / deleteDocument(id, documentId)
 *   bulkEdit({ productIds, action }) / bulkStatus({ productIds, status }) → { updated, failed }
 *   exportCsv({ status })               → Blob
 *   summary()                           → KPI counts
 *
 * taxonomyService: categories (tree), brands, tags, specifications ("attributes") and
 * restricted ranges. categoryExtras() and tagExtras() give the KPI figures the API has no
 * data for (sample figures in mock mode, nulls in live mode).
 *
 * importsService: CSV template, upload, list, rows, decisions, cancel, summary() (as
 * products), and the report of searches that found nothing.
 *
 * Media URLs in responses are paths on the API host; they are made absolute here.
 */

const base = '/admin/catalogue';
const json = (method, body) => ({ method, body });

const withMedia = {
  summary: (p) => ({ ...p, mainImageUrl: mediaUrl(p.mainImageUrl) }),
  image: (i) => ({ ...i, url: mediaUrl(i.url) }),
  document: (d) => ({ ...d, url: mediaUrl(d.url) }),
  product: (p) => ({
    ...p,
    images: p.images.map(withMedia.image),
    documents: p.documents.map(withMedia.document),
  }),
  brand: (b) => ({ ...b, logoUrl: mediaUrl(b.logoUrl) }),
};

const product = async (request) => withMedia.product(await request);

const liveProducts = {
  /**
   * @param {{ q?: string, status?: string, visibility?: string, brandId?: string,
   *   categoryId?: string, tagId?: string, rangeId?: string, limit?: number, cursor?: string }} [query]
   */
  async list(query = {}) {
    const page = toPage(await apiRequest(`${base}/products${toQuery(query)}`, { withMeta: true }));
    return { ...page, items: page.items.map(withMedia.summary) };
  },
  get: (id) => product(apiRequest(`${base}/products/${id}`)),
  /** Base prices from the Retail and Trade lists. The API stores them ex VAT and gives no gross or pack size here. */
  async pricing(id) {
    const { priceLists } = await apiRequest(`/admin/pricing/products/${id}`);
    const basePrice = (kind) => {
      const row = priceLists.find((l) => l.priceList.kind === kind)?.prices.find((p) => p.minQuantity === 1);
      return row ? { net: row.unitPrice, gross: null } : null;
    };
    return { retail: basePrice('RETAIL'), trade: basePrice('TRADE'), packSize: null, retailPerItem: null };
  },
  /** Orders take stock when placed and nothing is reserved, so available = on hand. */
  async stock(id) {
    const { onHand, incoming, lowStockLevel, status } = await apiRequest(`/admin/inventory/stock/${id}`);
    return { available: onHand, reserved: null, onHand, incoming, lowStockLevel, status };
  },
  create: (body) => product(apiRequest(`${base}/products`, json('POST', body))),
  update: (id, body) => product(apiRequest(`${base}/products/${id}`, json('PATCH', body))),
  changeStatus: (id, { status, expectedVersion }) =>
    product(apiRequest(`${base}/products/${id}/status`, json('POST', { status, expectedVersion }))),
  remove: (id) => apiRequest(`${base}/products/${id}`, { method: 'DELETE' }),
  setRelations: (id, relations) =>
    product(apiRequest(`${base}/products/${id}/relations`, json('PUT', { relations }))),

  uploadImage: async (id, file) =>
    withMedia.image(await apiRequest(`${base}/products/${id}/images`, json('POST', fileBody(file)))),
  updateImage: async (id, imageId, body) =>
    withMedia.image(await apiRequest(`${base}/products/${id}/images/${imageId}`, json('PATCH', body))),
  deleteImage: (id, imageId) => apiRequest(`${base}/products/${id}/images/${imageId}`, { method: 'DELETE' }),

  uploadDocument: async (id, file) =>
    withMedia.document(await apiRequest(`${base}/products/${id}/documents`, json('POST', fileBody(file)))),
  updateDocument: async (id, documentId, body) =>
    withMedia.document(await apiRequest(`${base}/products/${id}/documents/${documentId}`, json('PATCH', body))),
  deleteDocument: (id, documentId) =>
    apiRequest(`${base}/products/${id}/documents/${documentId}`, { method: 'DELETE' }),

  /** The bulk API has no VAT action, so that one updates the products one by one. */
  async bulkEdit({ productIds, action }) {
    if (action.type !== 'SET_VAT') return apiRequest(`${base}/products/bulk`, json('POST', { productIds, action }));
    const { updated, failed } = await eachOf(productIds, async (id) => {
      const { version } = await apiRequest(`${base}/products/${id}`);
      await apiRequest(`${base}/products/${id}`, json('PATCH', { vatRate: action.vatRate, expectedVersion: version }));
    });
    return { updated, failed: failed.map(({ id, message }) => ({ productId: id, message })) };
  },
  /** What the storefront shows, from the calls the API has: linked products carry no picture or price yet. */
  async preview(id) {
    const [current, pricing, stock] = await Promise.all([
      liveProducts.get(id),
      liveProducts.pricing(id).catch(() => null),
      liveProducts.stock(id).catch(() => null),
    ]);
    const linked = (type) => current.relations.filter((r) => (r.type === 'SUB_PRODUCT') === type && r.product.status === 'PUBLISHED').map((r) => ({ ...r.product, pricing: null, stock: null }));
    const subs = linked(true);
    return { product: current, pricing, stock, family: subs.length ? [{ ...current, mainImageUrl: current.images[0]?.url ?? null, pricing, stock }, ...subs] : [], related: linked(false) };
  },
  bulkStatus: ({ productIds, status }) =>
    apiRequest(`${base}/products/bulk/status`, json('POST', { productIds, status })),
  exportCsv: ({ status } = {}) => apiDownload(`${base}/products/export${toQuery({ status })}`),
  async summary() {
    const [products, stock] = await Promise.all([summaryOf('products'), stockFigures()]);
    return products && { ...products, lowStock: stock?.lowStock ?? null, outOfStock: stock?.outOfStock ?? null };
  },
};

/** Every category id in the tree (GET /categories returns nested `children`). */
const flattenTree = (nodes) => nodes.flatMap((n) => [n.id, ...flattenTree(n.children ?? [])]);

/** Takes a specification off each category that lists it directly (inherited rules follow). */
async function removeAttributeFromCategories(attributeId) {
  const ids = flattenTree(await apiRequest(`${base}/categories`));
  for (let i = 0; i < ids.length; i += 8) {
    const details = await Promise.all(ids.slice(i, i + 8).map((id) => apiRequest(`${base}/categories/${id}`)));
    for (const category of details) {
      if (!category.attributes.some((r) => r.attributeId === attributeId)) continue;
      const rest = category.attributes
        .filter((r) => r.attributeId !== attributeId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(({ attributeId: aid, isRequired, isFilterable }) => ({ attributeId: aid, isRequired, isFilterable }));
      await apiRequest(`${base}/categories/${category.id}/attributes`, json('PUT', { attributes: rest }));
    }
  }
}

const liveTaxonomy = {
  // KPI figures with no data in the API yet (category drafts, featured categories,
  // products without a category, tag coverage).
  categoryExtras: () => summaryOf('categories'),
  tagExtras: () => summaryOf('tags'),
  // Categories: GET returns the whole tree (three levels).
  listCategories: () => apiRequest(`${base}/categories`),
  getCategory: (id) => apiRequest(`${base}/categories/${id}`),
  createCategory: (body) => apiRequest(`${base}/categories`, json('POST', body)),
  updateCategory: (id, body) => apiRequest(`${base}/categories/${id}`, json('PATCH', body)),
  deleteCategory: (id) => apiRequest(`${base}/categories/${id}`, { method: 'DELETE' }),
  /** @param {Array<{ attributeId: string, isRequired: boolean, isFilterable: boolean }>} attributes in display order */
  setCategoryAttributes: (id, attributes) =>
    apiRequest(`${base}/categories/${id}/attributes`, json('PUT', { attributes })),

  listBrands: async (query = {}) => (await apiRequest(`${base}/brands${toQuery(query)}`)).map(withMedia.brand),
  createBrand: async (body) => withMedia.brand(await apiRequest(`${base}/brands`, json('POST', body))),
  updateBrand: async (id, body) => withMedia.brand(await apiRequest(`${base}/brands/${id}`, json('PATCH', body))),
  deleteBrand: (id) => apiRequest(`${base}/brands/${id}`, { method: 'DELETE' }),
  uploadBrandLogo: async (id, file) =>
    withMedia.brand(await apiRequest(`${base}/brands/${id}/logo`, json('PUT', fileBody(file)))),
  deleteBrandLogo: async (id) => withMedia.brand(await apiRequest(`${base}/brands/${id}/logo`, { method: 'DELETE' })),

  listTags: (query = {}) => apiRequest(`${base}/tags${toQuery(query)}`),
  createTag: (body) => apiRequest(`${base}/tags`, json('POST', body)),
  updateTag: (id, body) => apiRequest(`${base}/tags/${id}`, json('PATCH', body)),
  deleteTag: (id) => apiRequest(`${base}/tags/${id}`, { method: 'DELETE' }),

  listAttributes: () => apiRequest(`${base}/attributes`),
  getAttribute: (id) => apiRequest(`${base}/attributes/${id}`),
  createAttribute: (body) => apiRequest(`${base}/attributes`, json('POST', body)),
  updateAttribute: (id, body) => apiRequest(`${base}/attributes/${id}`, json('PATCH', body)),
  /**
   * `force` (ADR 0012): the API deletes only unused specifications, so this first takes it
   * off every category that has it. Values on products can't be removed in bulk yet
   * (docs/backend-review.md), so a specification with values is refused with how to clear
   * them.
   */
  async deleteAttribute(id, { force = false } = {}) {
    if (force) {
      const usage = await apiRequest(`${base}/attributes/${id}`);
      if (usage.productCount > 0) {
        throw new ApiError({
          code: 'IN_USE',
          status: 409,
          message: `${usage.productCount} ${usage.productCount === 1 ? 'product has' : 'products have'} a value for “${usage.name}”. Clear them first: export the products, put N/A in the ${usage.code} column, import the file and approve it. Then delete the specification.`,
        });
      }
      if (usage.categoryCount > 0) await removeAttributeFromCategories(id);
    }
    return apiRequest(`${base}/attributes/${id}`, { method: 'DELETE' });
  },

  listRanges: () => apiRequest(`${base}/ranges`),
  getRange: (id) => apiRequest(`${base}/ranges/${id}`),
  createRange: (body) => apiRequest(`${base}/ranges`, json('POST', body)),
  updateRange: (id, body) => apiRequest(`${base}/ranges/${id}`, json('PATCH', body)),
  deleteRange: (id) => apiRequest(`${base}/ranges/${id}`, { method: 'DELETE' }),
  addRangeAccount: (id, accountId) => apiRequest(`${base}/ranges/${id}/accounts/${accountId}`, { method: 'PUT' }),
  removeRangeAccount: (id, accountId) =>
    apiRequest(`${base}/ranges/${id}/accounts/${accountId}`, { method: 'DELETE' }),
};

const liveImports = {
  template: () => apiDownload(`${base}/imports/template`),
  upload: (file) => apiRequest(`${base}/imports`, json('POST', fileBody(file))),
  /** @param {{ status?: string, cursor?: string }} [query] */
  async list(query = {}) {
    return toPage(await apiRequest(`${base}/imports${toQuery(query)}`, { withMeta: true }));
  },
  get: (id) => apiRequest(`${base}/imports/${id}`),
  /** @param {string} id @param {{ action?: string, state?: string, cursor?: string | number }} [query] */
  async rows(id, query = {}) {
    return toPage(await apiRequest(`${base}/imports/${id}/rows${toQuery(query)}`, { withMeta: true }));
  },
  /**
   * Approve or reject rows: `rowIds`, or the next 500 pending rows (optionally only
   * CREATE or UPDATE). Resolves to { approved, rejected, skipped, failed[], remainingPending }.
   * @param {string} id @param {{ decision: 'APPROVE' | 'REJECT', rowIds?: string[], action?: 'CREATE' | 'UPDATE' }} body
   */
  decide: (id, body) => apiRequest(`${base}/imports/${id}/decisions`, json('POST', body)),
  cancel: (id) => apiRequest(`${base}/imports/${id}/cancel`, { method: 'POST' }),
  /** @param {{ sort?: 'count' | 'recent', days?: number, limit?: number }} [query] */
  failedSearches: (query = {}) => apiRequest(`${base}/search/failed${toQuery(query)}`),
  summary: () => summaryOf('imports'),
};

const info = { module: 'Catalogue', phase: 'Phase 2' };

/** The live product list has no price or stock yet (docs/backend-review.md), so its columns stay hidden. */
export const PRODUCT_LIST_FEATURES = { priceAndStock: IS_MOCK };

/** Sponsoring, a product's own discount and tag colours are mock only: the API has no fields for them. */
export const MERCHANDISING_FEATURES = { sponsored: IS_MOCK, discount: IS_MOCK, tagColour: IS_MOCK };

/** Live since backend Phase 2. */
export const productsService = defineService({ ...info, mock: catalogueMock.products, live: liveProducts });
export const taxonomyService = defineService({ ...info, mock: catalogueMock.taxonomy, live: liveTaxonomy });
export const importsService = defineService({ ...info, mock: catalogueMock.imports, live: liveImports });
