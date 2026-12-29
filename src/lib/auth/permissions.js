/**
 * Permission keys the backend enforces (`resource:ACTION`, BBEW-Backend ADR 0003).
 * GET /admin/me/access returns the signed-in user's effective list.
 *
 * Checks here are UX only (hiding menus and buttons): the API checks every request and
 * answers 403 FORBIDDEN when a permission is missing.
 */
export const PERMISSIONS = Object.freeze({
  CUSTOMERS_VIEW: 'customers:VIEW',
  CUSTOMERS_EDIT: 'customers:EDIT',
  CUSTOMERS_ARCHIVE: 'customers:ARCHIVE',
  TRADE_APPLICATIONS_VIEW: 'trade_applications:VIEW',
  TRADE_APPLICATIONS_APPROVE: 'trade_applications:APPROVE',
  ROLES_VIEW: 'roles:VIEW',
  ROLES_CREATE: 'roles:CREATE',
  ROLES_EDIT: 'roles:EDIT',
  ROLES_DELETE: 'roles:DELETE',
  STAFF_VIEW: 'staff:VIEW',
  STAFF_CREATE: 'staff:CREATE',
  STAFF_EDIT: 'staff:EDIT',
  CATALOGUE_VIEW: 'catalogue:VIEW',
  CATALOGUE_EDIT: 'catalogue:EDIT',
  CATALOGUE_PUBLISH: 'catalogue:PUBLISH',
  CATALOGUE_DELETE: 'catalogue:DELETE',
  CATALOGUE_EXPORT: 'catalogue:EXPORT',
  CATALOGUE_IMPORTS_SUBMIT: 'catalogue_imports:SUBMIT',
  CATALOGUE_IMPORTS_APPROVE: 'catalogue_imports:APPROVE',
  ORDERS_VIEW: 'orders:VIEW',
  ORDERS_EDIT: 'orders:EDIT',
  ORDERS_EXPORT: 'orders:EXPORT',
  ORDERS_SETTINGS_EDIT: 'orders_settings:EDIT',
  PAYMENTS_VIEW: 'payments:VIEW',
  PAYMENTS_EDIT: 'payments:EDIT',
  REFUNDS_CREATE: 'refunds:CREATE',
  INVOICES_VIEW: 'invoices:VIEW',
  INVOICES_EDIT: 'invoices:EDIT',
  INVOICES_EXPORT: 'invoices:EXPORT',
  QUOTES_VIEW: 'quotes:VIEW',
  QUOTES_EDIT: 'quotes:EDIT',
  CARTS_VIEW: 'carts:VIEW',
  INVENTORY_VIEW: 'inventory:VIEW',
  INVENTORY_EDIT: 'inventory:EDIT',
  INVENTORY_EXPORT: 'inventory:EXPORT',
  INVENTORY_SETTINGS_EDIT: 'inventory_settings:EDIT',
  PRICING_VIEW: 'pricing:VIEW',
  PRICING_EDIT: 'pricing:EDIT',
  PRICING_EXPORT: 'pricing:EXPORT',
  PROMOTIONS_VIEW: 'promotions:VIEW',
  PROMOTIONS_EDIT: 'promotions:EDIT',
  PRICING_COSTS_VIEW: 'pricing_costs:VIEW',
  PRICING_COSTS_EDIT: 'pricing_costs:EDIT',
  APPROVALS_VIEW: 'approvals:VIEW',
  APPROVALS_APPROVE: 'approvals:APPROVE',
});

/**
 * What only the main admin (Owner) may hand out: Roles & permissions, the approval queue
 * and Staff. A sub-admin who manages roles does not see these and cannot change them.
 */
export const OWNER_ONLY_RESOURCES = ['roles', 'approvals', 'staff'];
export const isOwnerOnly = (permissionKey) => OWNER_ONLY_RESOURCES.includes(permissionKey.split(':')[0]);

/**
 * Whether the access record grants a permission. Owners hold every permission, including
 * ones added by later backend phases. `access === null` means it could not be loaded:
 * show the item and let the API decide.
 *
 * @param {{ isOwner: boolean, permissions: string[] } | null} access
 * @param {string | undefined} permission
 */
export function hasPermission(access, permission) {
  if (!permission || !access) return true;
  return access.isOwner || access.permissions.includes(permission);
}
