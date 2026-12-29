import { ApiError } from '@/lib/api/errors';
import { apiRequest } from '@/lib/api/http';

/**
 * Figures for KPI cards (BBEW-Backend docs/api/reports.md).
 *
 * `/admin/summaries/:name` needs only the permission of the screen the cards are on. A
 * figure the person may not see, or that an older backend does not have, is null, so its
 * card shows "—". Other errors are thrown and the card row offers a retry.
 */
const nullIfMissing = (error) => {
  if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return null;
  throw error;
};

/**
 * @param {'customers' | 'trade-applications' | 'products' | 'categories' | 'tags' | 'imports' | 'orders' | 'quotes' | 'baskets' | 'invoices' | 'credit-notes' | 'inventory' | 'pricing' | 'my-sessions'} name
 * @returns {Promise<Record<string, any> | null>}
 */
export const summaryOf = (name) => apiRequest(`/admin/summaries/${name}`).catch(nullIfMissing);

/**
 * Published products by stock state: { products, inStock, lowStock, outOfStock }. From the
 * stock report (reports:VIEW), else the dashboard's stock section (inventory:VIEW), else null.
 */
export async function stockFigures() {
  const report = await apiRequest('/admin/reports/stock').catch(nullIfMissing);
  return report ?? (await apiRequest('/admin/dashboard')).sections.stock ?? null;
}
