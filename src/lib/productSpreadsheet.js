import { columnLetter, readSpreadsheet, toCsv, parseCsv } from './spreadsheet';

/**
 * The product spreadsheet (bulk upload, ADR 0012). Admins work in Excel or CSV with one
 * column per field: the fixed product columns, then one column per specification, headed
 * by the specification's code (e.g. `conductor_area`). The import API reads CSV with
 * specification columns written `spec:<code>`, so this module turns the admin's file into
 * that CSV before upload:
 *
 * - finds the header row (the first row with a SKU column; rows above it, such as section
 *   labels, are skipped) and drops empty rows;
 * - maps headers: fixed columns and their aliases to the API's names, and a specification's
 *   code or name (ignoring case, spaces and punctuation) to `spec:<code>`;
 * - turns a cell of `N/A` into `[clear]`: on an existing product it removes the value
 *   (shown as N/A in the panel, hidden on the storefront). A blank cell leaves the value
 *   unchanged.
 * - refuses a file where two columns mean the same field, naming both columns.
 */

/** The import API's fixed columns (BBEW-Backend catalogue/domain/product-import.js). */
export const PRODUCT_COLUMNS = [
  'sku', 'name', 'slug', 'short_description', 'description', 'manufacturer_part_number', 'brand',
  'primary_category', 'categories', 'status', 'visibility', 'restricted_range', 'selling_unit',
  'min_order_quantity', 'order_increment', 'max_order_quantity', 'vat_rate', 'keywords', 'tags',
  'seo_title', 'seo_description',
];

/** Other headers the API accepts for fixed columns. */
const COLUMN_ALIASES = {
  product_code: 'sku',
  product_name: 'name',
  title: 'name',
  mpn: 'manufacturer_part_number',
  part_number: 'manufacturer_part_number',
  manufacturer_part_no: 'manufacturer_part_number',
  brand_name: 'brand',
  manufacturer: 'brand',
  category: 'primary_category',
  additional_categories: 'categories',
  unit: 'selling_unit',
  min_qty: 'min_order_quantity',
  pack_increment: 'order_increment',
  max_qty: 'max_order_quantity',
  vat: 'vat_rate',
};

/** The cell text that means "no value" (N/A). */
export const NOT_APPLICABLE = 'N/A';
const isNotApplicable = (cell) => /^\s*n\s*\/\s*a\s*$/i.test(cell);

/** Lower case, letters and digits only: "Weight (kg)", "weight_(kg)" and "weight_kg" match. */
const compact = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

const FIXED = new Map([...PRODUCT_COLUMNS.map((c) => [compact(c), c]), ...Object.entries(COLUMN_ALIASES).map(([a, c]) => [compact(a), c])]);

/**
 * Specification lookup by code and by name. A key two specifications share is ambiguous
 * and matches neither.
 * @param {Array<{ code: string, name: string }>} specs
 */
function specLookup(specs) {
  const byKey = new Map();
  const add = (key, code) => {
    if (!key || FIXED.has(key)) return;
    const current = byKey.get(key);
    byKey.set(key, current && current !== code ? null : code);
  };
  // Codes first, so a code beats another specification's identical name.
  for (const s of specs) add(compact(s.code), s.code);
  const codes = new Set(byKey.keys());
  for (const s of specs) if (!codes.has(compact(s.name))) add(compact(s.name), s.code);
  return byKey;
}

/** The API column a header stands for, or null if the API would ignore it. */
function targetOf(header, specs) {
  const raw = header.trim();
  if (!raw) return null;
  if (/^spec:/i.test(raw)) {
    const code = raw.slice(5).trim().toLowerCase();
    return specs.get(compact(code)) ? `spec:${specs.get(compact(code))}` : `spec:${code}`;
  }
  const key = compact(raw);
  if (FIXED.has(key)) return FIXED.get(key);
  const code = specs.get(key);
  return code ? `spec:${code}` : null;
}

/**
 * Turns the admin's spreadsheet into the CSV the import API reads.
 * @param {File} file  .xlsx or .csv
 * @param {Array<{ code: string, name: string }>} specifications  GET /catalogue/attributes
 * @returns {Promise<{ file: File, sheet: string | null, headerRow: number, rows: number,
 *   specColumns: number, notApplicable: number, ignored: string[] }>}
 */
export async function prepareProductImport(file, specifications) {
  const specs = specLookup(specifications);
  const headerIndex = (rows) => rows.slice(0, 20).findIndex((r) => r.some((c) => targetOf(String(c ?? ''), specs) === 'sku'));
  const { rows, sheet } = await readSpreadsheet(file, (r) => headerIndex(r) !== -1);
  const at = headerIndex(rows);
  if (at === -1) throw new Error(`No SKU column found${sheet ? ` on the sheet “${sheet}”` : ''}. The header row needs a “sku” column.`);

  const header = rows[at].map((c) => String(c ?? ''));
  const targets = header.map((h) => targetOf(h, specs));
  const seen = new Map();
  for (const [i, target] of targets.entries()) {
    if (!target) continue;
    if (seen.has(target)) {
      const first = seen.get(target);
      throw new Error(
        `Columns ${columnLetter(first)} (“${header[first].trim()}”) and ${columnLetter(i)} (“${header[i].trim()}”) are the same field. Delete one of them and upload again.`,
      );
    }
    seen.set(target, i);
  }

  // Only recognised columns are sent: the rest are listed back to the admin as ignored.
  const kept = targets.flatMap((t, i) => (t ? [i] : []));
  const data = rows.slice(at + 1).filter((r) => kept.some((i) => String(r[i] ?? '').trim() !== ''));
  let notApplicable = 0;
  const body = data.map((r) =>
    kept.map((i) => {
      const cell = String(r[i] ?? '');
      if (isNotApplicable(cell)) {
        notApplicable += 1;
        return '[clear]';
      }
      return cell;
    }),
  );
  const csvHeader = kept.map((i) => targets[i]);
  const name = file.name.replace(/\.(xlsx|csv)$/i, '') + '.csv';
  return {
    file: new File([toCsv([csvHeader, ...body])], name, { type: 'text/csv' }),
    sheet,
    headerRow: at + 1,
    rows: body.length,
    specColumns: targets.filter((t) => t?.startsWith('spec:')).length,
    notApplicable,
    ignored: header.filter((h, i) => h.trim() && !targets[i]).map((h) => h.trim()),
  };
}

/**
 * Template header for the admin: the API's template with specification columns headed by
 * their plain code (kept as `spec:<code>` only where the code would read as a fixed column).
 * @param {Blob} apiTemplate  CSV from GET /catalogue/imports/template
 */
export async function templateHeader(apiTemplate) {
  const [header = []] = parseCsv(await apiTemplate.text());
  return header.map((h) => {
    const m = /^spec:(.+)$/i.exec(h.trim());
    return m && !FIXED.has(compact(m[1])) ? m[1] : h;
  });
}
