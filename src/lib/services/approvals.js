import { ApiError } from '@/lib/api/errors';
import { delay } from '@/lib/mock/delay';
import { approvalRequests as seed } from '@/lib/mock/data';

import { clone, defineService, eachOf, withinDays } from './service';

/**
 * What needs the main admin's approval: prices, discounts, what is on sale and refunds over
 * the limit, and only when a sub-admin made the change. Everything else applies directly.
 */
export const APPROVAL_TYPES = { PRICING: 'Price', PRODUCT: 'Product', DISCOUNT: 'Discount', REFUND: 'Refund' };

let store = clone(seed).filter((r) => r.type in APPROVAL_TYPES && r.submittedByRole !== 'Owner');
/** Decisions so far (sample starting figures; the queue only holds pending requests). */
const decided = { APPROVE: 42, REJECT: 6 };

const mock = {
  async list() {
    await delay();
    return clone([...store].sort((a, b) => a.priority - b.priority));
  },

  /**
   * KPI figures. "Under review" and "revision requested" are not states of this mock
   * queue: they are sample figures until the approvals API defines its states.
   */
  async summary() {
    await delay(300);
    const now = Date.now();
    return {
      pending: store.length,
      underReview: 2,
      approved: decided.APPROVE,
      rejected: decided.REJECT,
      revisionRequested: 1,
      overdue: store.filter((r) => !withinDays(r.submittedAt, 2, now)).length,
    };
  },

  /** Persists queue priority after drag-and-drop. @param {string[]} orderedIds */
  async reorder(orderedIds) {
    await delay(250);
    orderedIds.forEach((id, index) => {
      const item = store.find((r) => r.id === id);
      if (item) item.priority = index + 1;
    });
    return null;
  },

  /** @param {{ id: string, decision: 'APPROVE' | 'REJECT', reason?: string }} input */
  async decide({ id, decision, reason }) {
    await delay(500);
    if (!store.some((r) => r.id === id)) {
      throw new ApiError({ code: 'NOT_FOUND', message: 'Request not found.', status: 404 });
    }
    if (decision === 'REJECT' && !reason?.trim()) {
      throw new ApiError({
        code: 'VALIDATION_ERROR',
        message: 'A reason is required to reject a change.',
        status: 400,
        details: [{ location: 'body', path: 'reason', message: 'Required.' }],
      });
    }
    store = store.filter((r) => r.id !== id);
    decided[decision] += 1;
    return null;
  },

  /** One decision for several requests; a rejection gives them all the same reason. */
  decideMany: ({ ids, decision, reason }) => eachOf(ids, (id) => mock.decide({ id, decision, reason })),
};

/** Approvals & audit: backend Phase 7 (BBEW_BACKEND_CONTEXT.md §5.12). */
export const approvalsService = defineService({ module: 'Approvals', phase: 'Phase 7', mock });
