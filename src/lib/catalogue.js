/**
 * Catalogue enums, labels and category-tree helpers shared by the catalogue screens
 * (BBEW-Backend docs/api/catalogue.md, ADR 0006). Display only: the API enforces every
 * rule.
 */

export const PRODUCT_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
export const VISIBILITIES = ['PUBLIC', 'TRADE_ONLY', 'TRADE_HIDDEN', 'RESTRICTED'];
export const SELLING_UNITS = ['EACH', 'METRE', 'ROLL', 'DRUM', 'BOX', 'PACK'];
export const VAT_RATES = ['STANDARD', 'REDUCED', 'ZERO', 'EXEMPT'];
export const RELATION_TYPES = ['ACCESSORY', 'ALTERNATIVE', 'RELATED', 'SUB_PRODUCT'];
export const DOCUMENT_KINDS = ['DATASHEET', 'MANUAL', 'CERTIFICATE', 'OTHER'];
export const ATTRIBUTE_TYPES = ['TEXT', 'NUMBER', 'BOOLEAN', 'OPTION'];

export const MAX_CATEGORY_DEPTH = 3;
export const MAX_ADDITIONAL_CATEGORIES = 10;
export const MAX_TAGS = 30;
export const MAX_RELATIONS = 50;
export const MAX_IMAGES = 20;
export const MAX_DOCUMENTS = 20;
export const BULK_LIMIT = 500;

export const VISIBILITY_LABELS = {
  PUBLIC: 'Public',
  TRADE_ONLY: 'Trade buy only',
  TRADE_HIDDEN: 'Trade only',
  RESTRICTED: 'Restricted range',
};

/** Who sees and who can buy, per visibility (ADR 0006). */
export const VISIBILITY_HINTS = {
  PUBLIC: 'Everyone sees it and can buy it.',
  TRADE_ONLY: 'Everyone sees it; only approved Trade accounts can buy it.',
  TRADE_HIDDEN: 'Only approved Trade accounts see it and can buy it.',
  RESTRICTED: 'Only the customer accounts in the chosen range see it and can buy it.',
};

export const VAT_LABELS = {
  STANDARD: 'Standard',
  REDUCED: 'Reduced',
  ZERO: 'Zero rated',
  EXEMPT: 'Exempt',
};

/** UK VAT percentages by category, for display. */
export const VAT_PERCENTS = { STANDARD: '20%', REDUCED: '5%', ZERO: '0%', EXEMPT: 'Exempt' };

export const RELATION_LABELS = {
  ACCESSORY: 'Accessory',
  ALTERNATIVE: 'Alternative',
  RELATED: 'Related',
  SUB_PRODUCT: 'Sub-product',
};

export const ATTRIBUTE_TYPE_LABELS = {
  TEXT: 'Text',
  NUMBER: 'Number',
  BOOLEAN: 'Yes / no',
  OPTION: 'List of options',
};

/** Specifications that can be storefront filters. */
export const FILTERABLE_TYPES = new Set(['NUMBER', 'BOOLEAN', 'OPTION']);

/**
 * The category tree (GET /admin/catalogue/categories) as a flat list in tree order, each
 * with its `path` ("Cables › Twin & Earth") and depth.
 * @param {Array<any>} tree
 * @returns {Array<any>}
 */
export function flattenCategories(tree = []) {
  const out = [];
  const walk = (nodes, trail) => {
    for (const node of nodes) {
      const path = [...trail, node.name];
      out.push({ ...node, path: path.join(' › ') });
      if (node.children?.length) walk(node.children, path);
    }
  };
  walk(tree, []);
  return out;
}

/** Ids of a category's subcategories, all levels. */
export function descendantIds(node) {
  const ids = [];
  const walk = (n) => {
    for (const child of n.children ?? []) {
      ids.push(child.id);
      walk(child);
    }
  };
  walk(node);
  return ids;
}

/** Levels below a category, counting itself (a leaf is 1). */
export function subtreeHeight(node) {
  if (!node.children?.length) return 1;
  return 1 + Math.max(...node.children.map(subtreeHeight));
}

/** Select options for a flat category list, indented by depth. */
export function categoryOptions(flat) {
  return flat.map((c) => ({
    value: c.id,
    label: `${c.name}${c.isActive ? '' : ' (hidden)'}`,
    depth: c.depth,
  }));
}

/** "1.5 MB" */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A URL slug like the API makes (lower-case letters, digits, single hyphens). */
export function slugify(text, max = 140) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/²/g, '2')
    .replace(/³/g, '3')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SKU_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/+-]{0,63}$/;
export const ATTRIBUTE_CODE_PATTERN = /^[a-z][a-z0-9_]{0,49}$/;

/** A specification value as display text ("2.5 mm²", "Yes"). */
export function specText(spec) {
  if (spec.value === null || spec.value === undefined || spec.value === '') return '—';
  if (typeof spec.value === 'boolean') return spec.value ? 'Yes' : 'No';
  return spec.unit ? `${spec.value} ${spec.unit}` : String(spec.value);
}

/** Today's date as YYYY-MM-DD (local). Event handlers only. */
export function todayStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** What is wrong with a typed discount percentage, or null. Up to two decimals, above 0 and below 100. */
export function discountError(text) {
  const value = String(text ?? '').trim();
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(value) || Number(value) === 0) return 'Type a percentage above 0 and below 100.';
  return null;
}
