import { ApiError } from '@/lib/api/errors';
import { createCollection } from '@/lib/mock/collection';
import { delay } from '@/lib/mock/delay';
import {
  accessRequests,
  approvalRules as ruleSeed,
  AUDIT_MODULES,
  auditLog,
  REQUEST_CATEGORIES,
  REQUEST_STATUSES,
  RULE_MODULES,
  securityProfiles,
} from '@/lib/mock/governance';
import { MOCK_NOW, mockId, pennies } from '@/lib/mock/seed';

import { mockStore } from '@/lib/mock/store';

import { clone, defineService } from './service';

export { AUDIT_MODULES, REQUEST_CATEGORIES, REQUEST_STATUSES, RULE_MODULES };

const ACTOR_NAME = 'Eleanor Wright';
const now = () => new Date(MOCK_NOW).toISOString();
const fail = (code, message, status = 422) => new ApiError({ code, message, status });
/** Everyone with admin access, including staff added since the page opened. */
const people = () =>
  mockStore.staff.map((m) => ({ id: m.user.id, name: `${m.user.firstName} ${m.user.lastName}`, email: m.user.email, isOwner: m.isOwner, roles: m.roles }));
const actor = () => people().find((p) => p.name === ACTOR_NAME);

const audit = createCollection(auditLog, {
  tabs: { SUCCESS: (e) => e.outcome === 'SUCCESS', FAILED: (e) => e.outcome === 'FAILED' },
  search: (e) => `${e.actor.name} ${e.action} ${e.entity.ref} ${e.correlationId}`,
});
function record(module, action, entity, outcome = 'SUCCESS', detail = '') {
  const a = actor();
  audit.items.unshift({
    id: mockId('0704', 900 + audit.items.length),
    at: now(),
    actor: { id: a.id, name: a.name, roleAtEvent: 'Owner' },
    module,
    action,
    entity,
    outcome,
    ip: '81.150.12.40',
    correlationId: `cor_${(0x900000 + audit.items.length).toString(16)}`,
    changes: [],
    detail,
  });
}

const requests = createCollection(accessRequests, {
  tabs: Object.fromEntries(REQUEST_STATUSES.map((st) => [st, (r) => r.status === st])),
  search: (r) => `${r.number} ${r.requester.name} ${r.role?.name ?? ''} ${r.justification}`,
});

const rules = clone(ruleSeed);
const security = clone(securityProfiles);
/** Someone added since the page opened has never signed in. */
function securityOf(staffId) {
  let profile = security.find((x) => x.staffId === staffId);
  if (!profile) security.push((profile = { staffId, mfa: 'NOT_SET_UP', lastLoginAt: null, suspended: false, alerts: [], sessions: [] }));
  return profile;
}

const mock = {
  me: async () => clone(actor()),
  people: async () => clone(people()),
  roles: async () => mockStore.roles.filter((r) => !r.isOwner).map(({ id, name, permissions }) => ({ id, name, permissions })),

  // ------------------------------------------------------------- access requests (86, 89)
  listRequests: (q) => requests.list(q),
  requestCounts: (q) => requests.counts(q),
  async requestSummary() {
    await delay(200);
    const out = { total: requests.items.length };
    for (const st of REQUEST_STATUSES) out[st] = requests.items.filter((r) => r.status === st).length;
    return out;
  },
  /** Nobody approves their own request. The role itself is granted under Staff. */
  async decideRequest(id, { decision, note = '' }) {
    const r = requests.items.find((x) => x.id === id);
    if (!r) throw fail('NOT_FOUND', 'That request no longer exists.', 404);
    if (r.requester.name === ACTOR_NAME) {
      record('Roles and access', 'Self-approval blocked', { type: 'REQUEST', ref: r.number }, 'FAILED', 'You cannot approve your own request');
      throw fail('SELF_APPROVAL', 'You submitted this request, so another administrator must review it.', 403);
    }
    if (!['PENDING', 'UNDER_REVIEW'].includes(r.status)) throw fail('ALREADY_DECIDED', 'This request has already been decided.', 409);
    if (decision !== 'APPROVED' && !note.trim()) throw fail('VALIDATION_FAILED', 'Give a reason for the requester.');
    const status = { APPROVED: 'APPROVED', REJECTED: 'REJECTED', CHANGES_REQUESTED: 'CHANGES_REQUESTED', UNDER_REVIEW: 'UNDER_REVIEW' }[decision];
    const updated = await requests.update(id, { status, reviewer: ACTOR_NAME, decidedAt: status === 'UNDER_REVIEW' ? null : now(), reviewNote: note });
    record('Roles and access', `Access request ${status.toLowerCase().replace('_', ' ')}`, { type: 'REQUEST', ref: r.number });
    return updated;
  },
  /** The signed-in user's own requests (design 89). */
  async myRequests() {
    await delay(220);
    return clone(requests.items.filter((r) => r.requester.name === ACTOR_NAME));
  },
  async submitRequest(input) {
    await delay(380);
    if (!input.justification?.trim()) throw fail('VALIDATION_FAILED', 'Explain why you need this.');
    if (input.category === 'ROLE_CHANGE' && !input.roleId) throw fail('VALIDATION_FAILED', 'Choose the role you need.');
    const a = actor();
    const role = mockStore.roles.find((x) => x.id === input.roleId);
    const r = {
      id: mockId('0701', 900 + requests.items.length),
      number: `REQ-${2042 + requests.items.length - accessRequests.length}`,
      requester: { id: a.id, name: a.name },
      category: input.category,
      role: role ? { id: role.id, name: role.name } : null,
      justification: input.justification.trim(),
      status: 'PENDING',
      version: 1,
      submittedAt: now(),
      reviewer: null,
      decidedAt: null,
      reviewNote: '',
    };
    record('Roles and access', 'Access request submitted', { type: 'REQUEST', ref: r.number });
    return requests.create(r);
  },
  async withdrawRequest(id) {
    const r = await requests.update(id, { status: 'WITHDRAWN', decidedAt: now() });
    record('Roles and access', 'Access request withdrawn', { type: 'REQUEST', ref: r.number });
    return r;
  },
  async resubmitRequest(id, { justification }) {
    if (!justification?.trim()) throw fail('VALIDATION_FAILED', 'Explain what changed.');
    return requests.update(id, (r) => ({ status: 'PENDING', version: r.version + 1, justification: justification.trim(), submittedAt: now(), reviewNote: '' }));
  },

  // ------------------------------------------------------------- approval rules (91)
  async listRules() {
    await delay(220);
    return clone(rules);
  },
  async saveRule(input) {
    await delay(320);
    if (['AMOUNT', 'PERCENT'].includes(input.kind) && !(Number(input.threshold) > 0)) throw fail('VALIDATION_FAILED', 'Enter a threshold above zero.');
    if (!(Number(input.slaHours) > 0)) throw fail('VALIDATION_FAILED', 'Enter the review time in hours.');
    const r = rules.find((x) => x.id === input.id);
    Object.assign(r, { ...input, slaHours: Number(input.slaHours), version: r.version + 1, updatedAt: now(), updatedBy: ACTOR_NAME });
    record('Roles and access', `Approval rule ${r.number} changed`, { type: 'RULE', ref: r.number });
    return clone(r);
  },
  /** Which rules apply to an action, and how many reviewers are needed. */
  async simulate({ module, value }) {
    await delay(200);
    const matching = rules.filter((r) => r.module === module && r.state === 'ACTIVE');
    const applied = matching.filter((r) => {
      if (r.kind === 'ALWAYS') return true;
      if (r.kind === 'AMOUNT') return pennies(value || 0) > pennies(r.threshold);
      return Number(value || 0) > Number(r.threshold);
    });
    const reviewers = applied.some((r) => r.mode === 'DUAL') ? 2 : applied.length ? 1 : 0;
    return { matching: clone(matching), applied: clone(applied), reviewers, slaHours: applied.length ? Math.min(...applied.map((r) => r.slaHours)) : null };
  },

  // ------------------------------------------------------------- audit log (92)
  listAudit: (q) => audit.list(q),
  auditCounts: (q) => audit.counts(q),
  async auditSummary() {
    await delay(200);
    const today = new Date(MOCK_NOW).toISOString().slice(0, 10);
    const items = audit.items;
    return {
      today: items.filter((e) => e.at.startsWith(today)).length,
      products: items.filter((e) => e.module === 'Products').length,
      approvals: items.filter((e) => /approved|rejected|decided/i.test(e.action)).length,
      security: items.filter((e) => e.module === 'Security').length,
      failed: items.filter((e) => e.outcome === 'FAILED').length,
    };
  },
  async exportAudit() {
    return audit.items.map((e) => ({ Time: e.at, Actor: e.actor.name, Role: e.actor.roleAtEvent, Module: e.module, Action: e.action, Entity: e.entity.ref, Outcome: e.outcome, 'Correlation ID': e.correlationId }));
  },

  // ------------------------------------------------------------- security (93)
  async listSecurity() {
    await delay(240);
    return people().map((p) => ({ ...clone(p), ...clone(securityOf(p.id)) }));
  },
  async revokeSession(staffId, sessionId) {
    await delay(260);
    const profile = securityOf(staffId);
    const session = profile.sessions.find((x) => x.id === sessionId);
    if (session?.current) throw fail('CURRENT_SESSION', 'This is your current session. Sign out instead.');
    profile.sessions = profile.sessions.filter((x) => x.id !== sessionId);
    record('Security', 'Session revoked', { type: 'SESSION', ref: sessionId.slice(-6) });
  },
  async revokeAllSessions(staffId) {
    await delay(300);
    const profile = securityOf(staffId);
    profile.sessions = profile.sessions.filter((x) => x.current);
    record('Security', 'All sessions revoked', { type: 'SESSION', ref: staffId.slice(-6) });
  },
  /** Suspending blocks sign-in. The last active owner can never be suspended. */
  async setSuspended(staffId, suspended) {
    await delay(300);
    const person = people().find((p) => p.id === staffId);
    const activeOwners = people().filter((p) => p.isOwner && !securityOf(p.id).suspended);
    if (suspended && person.isOwner && activeOwners.length <= 1) throw fail('LAST_OWNER', 'The last active owner cannot be suspended.', 409);
    if (suspended && person.name === ACTOR_NAME) throw fail('SELF', 'You cannot suspend yourself.', 403);
    const profile = securityOf(staffId);
    profile.suspended = suspended;
    if (suspended) profile.sessions = [];
    record('Security', suspended ? 'Staff user suspended' : 'Staff user reactivated', { type: 'STAFF', ref: person.name });
  },
  async dismissAlerts(staffId) {
    await delay(200);
    securityOf(staffId).alerts = [];
  },

  // ------------------------------------------------------------- admin 360 profile (88)
  async profile(staffId) {
    await delay(260);
    const person = people().find((p) => p.id === (staffId || actor().id));
    if (!person) throw fail('NOT_FOUND', 'That staff user no longer exists.', 404);
    const activeRoles = person.roles.filter((r) => r.active);
    const fromRoles = new Map();
    for (const r of activeRoles) for (const key of mockStore.roles.find((x) => x.id === r.id)?.permissions ?? []) fromRoles.set(key, { key, source: r.name });
    const sec = securityOf(person.id);
    return {
      ...clone(person),
      roles: clone(activeRoles),
      permissions: [...fromRoles.values()].sort((a, b) => a.key.localeCompare(b.key)),
      requests: clone(requests.items.filter((r) => r.requester.id === person.id)),
      reviews: clone(requests.items.filter((r) => r.reviewer === person.name)),
      activity: clone(audit.items.filter((e) => e.actor.id === person.id).slice(0, 15)),
      activityCount: audit.items.filter((e) => e.actor.id === person.id).length,
      security: clone(sec),
    };
  },
};

export const governanceService = defineService({ module: 'Access governance', phase: 'Phase 7', mock });
