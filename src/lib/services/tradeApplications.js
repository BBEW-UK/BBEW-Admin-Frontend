import { ApiError } from '@/lib/api/errors';
import { apiDownload, apiRequest, toQuery } from '@/lib/api/http';
import { delay } from '@/lib/mock/delay';
import { MOCK_STAFF_USER, accountSummary, mockStore } from '@/lib/mock/store';

import { summaryOf } from './reports';
import { clone, defineService, paginate, toPage, withinDays } from './service';

/**
 * Trade applications, staff side (BBEW-Backend docs/api/trade-applications.md).
 *
 * Methods:
 *   list({ status, accountId, limit, cursor }) → { items: Summary[], nextCursor }  (oldest first)
 *   summary()                                 → KPI counts
 *   pendingCount()                            → number | null, for the sidebar (live: up to a minute old)
 *   get(applicationId)                        → Review (account, submittedBy, documents, decisions)
 *   decide(applicationId, { decision, message, internalNote }) → Review
 *   downloadDocument(applicationId, documentId) → Blob
 *
 * Suspending or reinstating Trade access is on the account: customersService.changeTradeStatus.
 */

/** Board columns, in workflow order. WITHDRAWN applications are closed by the customer. */
export const APPLICATION_COLUMNS = ['PENDING', 'MORE_INFORMATION_REQUIRED', 'APPROVED', 'REJECTED'];

/** Staff decisions and the application states each one can be made from (backend domain). */
export const DECISION_FROM = {
  APPROVED: ['PENDING', 'MORE_INFORMATION_REQUIRED'],
  REJECTED: ['PENDING', 'MORE_INFORMATION_REQUIRED'],
  MORE_INFORMATION_REQUIRED: ['PENDING'],
};

/** Decisions that need a message for the customer. */
export const MESSAGE_REQUIRED = new Set(['REJECTED', 'MORE_INFORMATION_REQUIRED']);

/** Whether `decision` is possible for an application in `status`. */
export function canDecide(status, decision) {
  return DECISION_FROM[decision]?.includes(status) ?? false;
}

const base = '/admin/trade-applications';
let pendingCache = null;

const live = {
  async list(query = {}) {
    return toPage(await apiRequest(`${base}${toQuery(query)}`, { withMeta: true }));
  },
  summary: () => summaryOf('trade-applications'),
  /** The sidebar's count: read on every navigation, so it may be a minute old. */
  async pendingCount() {
    if (!pendingCache || Date.now() - pendingCache.at > 60_000) {
      const summary = await summaryOf('trade-applications');
      pendingCache = { at: Date.now(), count: summary?.pending ?? null };
    }
    return pendingCache.count;
  },
  get: (applicationId) => apiRequest(`${base}/${applicationId}`),
  decide: (applicationId, { decision, message, internalNote }) =>
    apiRequest(`${base}/${applicationId}/decisions`, {
      method: 'POST',
      body: { decision, message: message || null, internalNote: internalNote || null },
    }),
  downloadDocument: (applicationId, documentId) =>
    apiDownload(`${base}/${applicationId}/documents/${documentId}`),
};

// ---------------------------------------------------------------------------- mock

const store = mockStore.tradeApplications;
const fail = (code, message, status, details) => new ApiError({ code, message, status, details });

function find(applicationId) {
  const app = store.find((a) => a.id === applicationId);
  if (!app) throw fail('NOT_FOUND', 'Application not found.', 404);
  return app;
}

function summary(app) {
  return clone({
    id: app.id,
    accountId: app.accountId,
    status: app.status,
    legalName: app.legalName,
    tradingName: app.tradingName,
    companyNumber: app.companyNumber,
    vatNumber: app.vatNumber,
    phone: app.phone,
    businessDescription: app.businessDescription,
    documentCount: app.documents.length,
    submittedAt: app.submittedAt,
    decidedAt: app.decidedAt,
    createdAt: app.createdAt,
  });
}

function review(app) {
  const account = mockStore.customers.find((a) => a.id === app.accountId);
  return clone({
    ...summary(app),
    companyId: app.companyId,
    account: account ? accountSummary(account) : null,
    submittedBy: app.submittedBy,
    documents: app.documents,
    decisions: app.decisions,
  });
}

/** A one-page PDF saying it is sample data, so downloads can be tried in mock mode. */
function samplePdf(title) {
  const text = `Sample document (mock mode): ${title}`.replace(/[()\\]/g, '');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length + 40} >>\nstream\nBT /F1 14 Tf 60 780 Td (${text}) Tj ET\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([body], { type: 'application/pdf' });
}

const mock = {
  async list({ status, accountId, limit, cursor } = {}) {
    await delay();
    const matches = store
      .filter((a) => (!status || a.status === status) && (!accountId || a.accountId === accountId))
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
    const page = paginate(matches, { limit, cursor });
    return { items: page.items.map(summary), nextCursor: page.nextCursor };
  },

  async pendingCount() {
    return (await mock.summary()).pending;
  },
  async summary() {
    await delay(300);
    const now = Date.now();
    const count = (status) => store.filter((a) => a.status === status).length;
    return {
      total: store.length,
      newLast7Days: store.filter((a) => withinDays(a.submittedAt, 7, now)).length,
      pending: count('PENDING'),
      moreInformation: count('MORE_INFORMATION_REQUIRED'),
      approved: count('APPROVED'),
      rejected: count('REJECTED'),
    };
  },

  async get(applicationId) {
    await delay(300);
    return review(find(applicationId));
  },

  async decide(applicationId, { decision, message, internalNote }) {
    await delay(600);
    const app = find(applicationId);
    if (!canDecide(app.status, decision)) {
      const allowed = Object.keys(DECISION_FROM).filter((d) => canDecide(app.status, d));
      throw fail('INVALID_TRADE_DECISION', 'Not allowed from the current state.', 409, [{ allowed }]);
    }
    if (MESSAGE_REQUIRED.has(decision) && !message?.trim()) {
      throw fail('DECISION_MESSAGE_REQUIRED', 'A message for the customer is required.', 400);
    }
    const account = mockStore.customers.find((a) => a.id === app.accountId);
    if (decision === 'APPROVED' && account?.accountStatus === 'CLOSED') {
      throw fail('ACCOUNT_NOT_ACTIVE', 'A closed account cannot be approved.', 409);
    }

    const decidedAt = new Date().toISOString();
    app.status = decision;
    app.decisions.push({
      id: `mock-${decidedAt}`,
      decision,
      message: message?.trim() || null,
      internalNote: internalNote?.trim() || null,
      decidedBy: MOCK_STAFF_USER,
      decidedAt,
    });
    if (decision !== 'MORE_INFORMATION_REQUIRED') app.decidedAt = decidedAt;

    // Same effects as the API: approval turns the same account into a Trade account.
    if (account) {
      account.tradeApplicationStatus = decision;
      account.updatedAt = decidedAt;
      if (decision === 'APPROVED') {
        app.companyId = `mock-company-${app.id}`;
        account.accountType = 'TRADE';
        account.name = app.tradingName ?? app.legalName;
        account.company = {
          id: app.companyId,
          legalName: app.legalName,
          tradingName: app.tradingName,
          companyNumber: app.companyNumber,
          vatNumber: app.vatNumber,
        };
      }
    }
    return review(app);
  },

  async downloadDocument(applicationId, documentId) {
    await delay(400);
    const document = find(applicationId).documents.find((d) => d.id === documentId);
    if (!document) throw fail('NOT_FOUND', 'Document not found.', 404);
    return samplePdf(document.fileName);
  },
};

/** Trade applications: live since backend Phase 1d. */
export const tradeApplicationsService = defineService({
  module: 'Trade applications',
  phase: 'Phase 1',
  mock,
  live,
});
