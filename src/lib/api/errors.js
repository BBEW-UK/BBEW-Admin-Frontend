/**
 * Error thrown for every failed API call. Mirrors the backend error envelope:
 * { success: false, error: { code, message, details } }.
 */
export class ApiError extends Error {
  /**
   * @param {{ code: string, message: string, status?: number, details?: unknown[] }} init
   */
  constructor({ code, message, status = 0, details = [] }) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = Array.isArray(details) ? details : [];
  }
}

/** Thrown in live mode by services whose backend module does not exist yet. */
export class ApiNotAvailableError extends ApiError {
  /** @param {{ module: string, phase: string }} info */
  constructor({ module, phase }) {
    super({
      code: 'API_NOT_AVAILABLE',
      message: `The ${module} API is not built yet (backend ${phase}).`,
    });
    this.name = 'ApiNotAvailableError';
    this.module = module;
    this.phase = phase;
  }
}

/**
 * Friendly copy for backend error codes (docs/api/auth.md in BBEW-Backend).
 * Falls back to the server message, which is already safe for users.
 */
const MESSAGES = {
  INVALID_CREDENTIALS: 'That email and password combination is not right, or this account has no admin access.',
  ACCOUNT_DISABLED: 'This account has been disabled. Contact a main admin.',
  RATE_LIMITED: 'Too many attempts. Wait a few minutes and try again.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  REFRESH_TOKEN_INVALID: 'Your session has ended. Sign in again.',
  CSRF_TOKEN_INVALID: 'The request could not be verified. Reload the page and try again.',
  ORIGIN_NOT_ALLOWED: 'This admin app is not allowed to call the API. Check CORS_ALLOWED_ORIGINS on the backend.',
  TOKEN_INVALID_OR_EXPIRED: 'This link is invalid, already used or expired. Request a new one.',
  MFA_REQUIRED: 'Multi-factor sign-in is required for this account.',
  NETWORK_ERROR: 'Cannot reach the BBEW API. Check your connection and that the API is running.',
  NOT_FOUND: 'That record no longer exists. Refresh and try again.',
  FORBIDDEN: "Your roles don't allow this. Ask an owner for access.",

  // Staff, roles and permissions (docs/api/admin.md)
  PERMISSION_ESCALATION: "You can't grant permissions you don't hold yourself, or the Owner role.",
  SELF_ROLE_CHANGE_FORBIDDEN: "You can't change your own roles. Ask another owner.",
  PROTECTED_ROLE: 'The Owner role is read-only, and template roles cannot be renamed or deleted.',
  ROLE_IN_USE: 'Someone still holds this role. Remove it from everyone first.',
  ROLE_NAME_TAKEN: 'A role with that name already exists.',
  LAST_OWNER: 'This is the last owner. Make someone else an owner first.',
  USER_DISABLED: 'This user account is disabled.',
  UNKNOWN_PERMISSION: 'One of the permissions no longer exists. Reload and try again.',
  UNKNOWN_ROLE: 'One of the roles no longer exists. Reload and try again.',
  INVALID_ROLE_EXPIRY: 'Choose an end date in the future. The Owner role cannot be temporary.',

  // Customer accounts (docs/api/customers.md)
  ACCOUNT_NOT_ACTIVE: 'The account is suspended or closed, so it cannot be changed.',
  INVALID_STATUS_CHANGE: 'The account cannot move to that status from its current one.',
  STATUS_REASON_REQUIRED: 'Give a reason to suspend or close an account.',
  RETAIL_ACCOUNT_SINGLE_USER: 'Retail accounts have exactly one member.',
  ALREADY_ACCOUNT_MEMBER: 'That person is already a member of this account.',
  LAST_ACCOUNT_OWNER: 'An account must keep at least one owner.',
  USER_NOT_FOUND: 'Nobody has registered with that email. They need a storefront account first.',

  // Trade applications (docs/api/trade-applications.md)
  INVALID_TRADE_DECISION: 'That decision is not possible at this stage of the application.',
  DECISION_MESSAGE_REQUIRED: 'Write a message for the customer.',
  SELF_REVIEW_FORBIDDEN: "You can't decide on an account you are a member of.",
  INVALID_TRADE_STATUS_CHANGE: 'Trade access can only be suspended or reinstated on an approved Trade account.',
  NO_APPROVED_APPLICATION: 'This account has no approved Trade application to record the change on.',
  TRADE_APPLICATION_NOT_OPEN: 'This application is already closed (decided or withdrawn).',

  // Payments and refunds (docs/api/payments.md). ORDER_STATE and NOT_REFUNDABLE keep the
  // server's wording, which says why.
  PAYMENT_PROVIDER_ERROR: 'The payment provider could not complete the request. Try again shortly.',

  // Catalogue (docs/api/catalogue.md). Messages that name the record (NAME_TAKEN,
  // SKU_TAKEN, SLUG_TAKEN, IN_USE, PRODUCT_NOT_PUBLISHABLE, INVALID_ATTRIBUTE_VALUE …)
  // keep the server's wording, which says which value is the problem.
  INVALID_SKU: 'SKUs start with a letter or digit and use only letters, digits and . _ / + - (64 at most).',
  SLUG_REQUIRED: 'A URL slug could not be made from the name. Type one.',
  UNKNOWN_REFERENCE: 'A brand, category, tag, range or specification no longer exists. Reload and try again.',
  CATEGORY_DEPTH_EXCEEDED: 'Categories can be at most three levels deep.',
  CATEGORY_CYCLE: 'A category cannot be moved under itself or one of its subcategories.',
  ATTRIBUTE_TYPE_LOCKED: 'Products already have values for this specification, so its type cannot change.',
  ATTRIBUTE_NOT_FILTERABLE: 'Text specifications cannot be storefront filters.',
  INVALID_QUANTITY_RULES: 'The minimum and maximum must be multiples of the order increment.',
  RESTRICTED_RANGE_REQUIRED: 'Restricted products need a range, and only restricted products can have one.',
  PRODUCT_VERSION_CONFLICT: 'Someone else changed this product since you opened it. Reload it to see their change.',
  PRODUCT_NOT_DELETABLE: 'Only drafts that were never published can be deleted. Archive it instead.',
  MEDIA_LIMIT_REACHED: 'A product can have at most 20 images and 20 documents.',
  FILE_TOO_LARGE: 'That file is too large.',
  FILE_REQUIRED: 'Choose a file to upload.',
  FILE_INFECTED: 'The virus scan found a problem with this file, so it was not stored.',
  FILE_SCAN_UNAVAILABLE: 'Files cannot be checked for viruses right now, so uploads are paused. Try again later.',
  IMPORT_NOT_IN_REVIEW: 'This import is closed: its rows can no longer change.',
};

const PASSWORD_DETAIL_MESSAGES = {
  TOO_SHORT: 'Use at least 10 characters.',
  TOO_LONG: 'Use 128 characters or fewer.',
  TOO_COMMON: 'This password is too common.',
  REPEATED_CHARACTER: 'Avoid repeating one character.',
  CONTAINS_PERSONAL_INFO: 'Do not include your name or email.',
  SAME_AS_CURRENT: 'Choose a password you are not already using.',
};

/** Problems listed in a 409 REFUND_INVALID (backend payments/domain/payment.js). */
const REFUND_PROBLEMS = {
  UNKNOWN_LINE: (d) => `Line ${d.lineNumber} is not on this order.`,
  DUPLICATE_LINE: (d) => `Line ${d.lineNumber} is listed twice.`,
  QUANTITY_TOO_HIGH: (d) => `Line ${d.lineNumber}: only ${d.refundable} can still be refunded.`,
  DELIVERY_ALREADY_REFUNDED: () => 'The delivery charge has already been refunded.',
  NO_DELIVERY_CHARGE: () => 'This order had no delivery charge.',
  NOTHING_TO_REFUND: () => 'Choose at least one item, or the delivery charge.',
};

/** @param {unknown} error */
export function errorMessage(error) {
  if (error instanceof ApiError) {
    if (error.code === 'REFUND_INVALID' && error.details.length > 0) {
      return error.details.map((d) => REFUND_PROBLEMS[d?.code]?.(d) ?? error.message).join(' ');
    }
    if (error.code === 'PASSWORD_POLICY_VIOLATION' && error.details.length > 0) {
      return error.details
        .map((d) => PASSWORD_DETAIL_MESSAGES[d?.code] ?? d?.message)
        .filter(Boolean)
        .join(' ');
    }
    return MESSAGES[error.code] ?? error.message;
  }
  return 'Something went wrong. Try again.';
}

/**
 * Field errors from a VALIDATION_ERROR response, keyed by field name.
 * @param {unknown} error
 * @returns {Record<string, string>}
 */
export function fieldErrors(error) {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_ERROR') return {};
  const out = {};
  for (const detail of error.details) {
    // Backend shape: { location: 'body', path: 'email' | 'a.b', message, code }
    const field = typeof detail?.path === 'string' ? detail.path.split('.').at(-1) : undefined;
    if (field && !out[field]) out[field] = detail.message;
  }
  return out;
}
