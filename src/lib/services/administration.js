import { ApiError } from '@/lib/api/errors';
import { apiRequest, toQuery } from '@/lib/api/http';
import { readMockSessionUser } from '@/lib/api/auth.mock';
import { delay } from '@/lib/mock/delay';
import { MOCK_STAFF_USER, mockStore } from '@/lib/mock/store';

import { clone, defineService, paginate, toPage, withinDays } from './service';

/**
 * Roles, permissions and staff (BBEW-Backend docs/api/admin.md, ADR 0003).
 *
 * staffService:
 *   list({ limit, cursor })                  → { items: StaffMember[], nextCursor }
 *   invite({ email, firstName, lastName, roles: [{ roleId, expiresAt }] })
 *                                            → { member: StaffMember, created: boolean }
 *   resendInvitation(userId)                 → { invitationPending }
 *   grantRole(userId, { roleId, expiresAt }) → StaffMember
 *   removeRole(userId, roleId)               → null
 *   summary()                                → KPI counts (live: reads every page of the list)
 *
 * rolesService:
 *   permissions()                            → [{ key, resource, action, description }]
 *   list()                                   → Role[]
 *   create({ name, description, permissions }) → Role
 *   update(roleId, { name?, description?, permissions? }) → Role
 *   remove(roleId)                           → null
 *
 * Rules the API enforces (and the screens explain): nobody changes their own roles; you
 * can't grant permissions you don't hold; the Owner role is read-only; template roles
 * can't be renamed or deleted; a role must be unused before it is deleted; the last owner
 * can't be removed.
 */

/**
 * Counts for the KPI row from the whole staff list. MFA and access requests are not in
 * the API yet (`null` unless the mock supplies sample figures).
 */
function staffSummary(members, extra = {}) {
  const now = Date.now();
  return {
    total: members.length,
    active: members.filter((m) => !m.user.disabled && !m.user.invitationPending).length,
    suspended: members.filter((m) => m.user.disabled).length,
    invited: members.filter((m) => m.user.invitationPending).length,
    addedLast30Days: members.filter((m) => withinDays(m.user.createdAt, 30, now)).length,
    withRoles: members.filter((m) => m.roles.some((r) => r.active)).length,
    mfaEnabled: null,
    pendingAccessRequests: null,
    ...extra,
  };
}

/** Staff lists are small, so live counts page through all of it (at most 2,000 people). */
const STAFF_SUMMARY_PAGES = 20;

const liveStaff = {
  async list(query = {}) {
    return toPage(await apiRequest(`/admin/staff${toQuery(query)}`, { withMeta: true }));
  },
  async summary() {
    const members = [];
    let cursor;
    for (let page = 0; page < STAFF_SUMMARY_PAGES; page += 1) {
      const result = await liveStaff.list({ limit: 100, cursor });
      members.push(...result.items);
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    return staffSummary(members);
  },
  async invite(input) {
    const { data, status } = await apiRequest('/admin/staff', { method: 'POST', body: input, withMeta: true });
    return { member: data, created: status === 201 };
  },
  resendInvitation: (userId) => apiRequest(`/admin/staff/${userId}/invitation`, { method: 'POST' }),
  grantRole: (userId, { roleId, expiresAt }) =>
    apiRequest(`/admin/staff/${userId}/roles`, { method: 'POST', body: { roleId, expiresAt: expiresAt ?? null } }),
  removeRole: (userId, roleId) => apiRequest(`/admin/staff/${userId}/roles/${roleId}`, { method: 'DELETE' }),
};

const liveRoles = {
  permissions: () => apiRequest('/admin/permissions'),
  list: () => apiRequest('/admin/roles'),
  create: (input) => apiRequest('/admin/roles', { method: 'POST', body: input }),
  update: (roleId, patch) => apiRequest(`/admin/roles/${roleId}`, { method: 'PATCH', body: patch }),
  remove: (roleId) => apiRequest(`/admin/roles/${roleId}`, { method: 'DELETE' }),
};

// ---------------------------------------------------------------------------- mock

const fail = (code, message, status, details) => new ApiError({ code, message, status, details });

/** The mock session user is the first sample staff member, shown with their sign-in name. */
function staffView(member) {
  const me = readMockSessionUser();
  if (!me || member.user.id !== me.id) return clone(member);
  return clone({ ...member, user: { ...member.user, email: me.email, firstName: me.firstName, lastName: me.lastName } });
}

function findStaff(userId) {
  const member = mockStore.staff.find((s) => s.user.id === userId);
  if (!member) throw fail('NOT_FOUND', 'Staff user not found.', 404);
  return member;
}

function findRole(roleId) {
  const role = mockStore.roles.find((r) => r.id === roleId);
  if (!role) throw fail('UNKNOWN_ROLE', 'Role not found.', 400);
  return role;
}

function assertNotSelf(userId) {
  if (userId === MOCK_STAFF_USER.userId) throw fail('SELF_ROLE_CHANGE_FORBIDDEN', 'You cannot change your own roles.', 403);
}

function assertExpiry(role, expiresAt) {
  if (!expiresAt) return;
  if (role.isOwner || Date.parse(expiresAt) <= Date.now()) {
    throw fail('INVALID_ROLE_EXPIRY', 'Invalid expiry.', 400);
  }
}

function recountRoles() {
  for (const role of mockStore.roles) {
    role.assignedUserCount = mockStore.staff.filter((s) => s.roles.some((r) => r.id === role.id)).length;
  }
}

function assignment(role, expiresAt) {
  return {
    id: role.id,
    name: role.name,
    templateKey: role.templateKey,
    grantedAt: new Date().toISOString(),
    expiresAt: expiresAt ?? null,
    active: true,
  };
}

function refreshOwner(member) {
  member.isOwner = member.roles.some((r) => r.templateKey === 'owner' && r.active);
}

const mockStaff = {
  async list({ limit, cursor } = {}) {
    await delay();
    const list = mockStore.staff.map((s) => ({ ...s, id: s.user.id }));
    const page = paginate(list, { limit, cursor });
    return { items: page.items.map(({ id: _id, ...s }) => staffView(s)), nextCursor: page.nextCursor };
  },

  async summary() {
    await delay(300);
    const members = mockStore.staff;
    return staffSummary(members, {
      // Sample figures: verified staff stand in for MFA until the method is chosen.
      mfaEnabled: members.filter((m) => m.user.emailVerified && !m.user.disabled).length,
      pendingAccessRequests: 2,
    });
  },

  async invite({ email, firstName, lastName, roles }) {
    await delay(600);
    const normalised = email.trim().toLowerCase();
    const grants = roles.map(({ roleId, expiresAt }) => {
      const role = findRole(roleId);
      assertExpiry(role, expiresAt);
      return assignment(role, expiresAt);
    });
    const existing = mockStore.staff.find((s) => s.user.email === normalised);
    if (existing) {
      for (const grant of grants) {
        if (!existing.roles.some((r) => r.id === grant.id)) existing.roles.push(grant);
      }
      refreshOwner(existing);
      recountRoles();
      return { member: staffView(existing), created: false };
    }
    const member = {
      user: {
        id: `mock-staff-${Date.now()}`,
        email: normalised,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        emailVerified: false,
        invitationPending: true,
        disabled: false,
        createdAt: new Date().toISOString(),
      },
      isOwner: false,
      roles: grants,
    };
    refreshOwner(member);
    mockStore.staff.push(member);
    recountRoles();
    return { member: staffView(member), created: true };
  },

  async resendInvitation(userId) {
    await delay(500);
    return { invitationPending: findStaff(userId).user.invitationPending };
  },

  async grantRole(userId, { roleId, expiresAt }) {
    await delay(450);
    assertNotSelf(userId);
    const member = findStaff(userId);
    const role = findRole(roleId);
    assertExpiry(role, expiresAt);
    member.roles = [...member.roles.filter((r) => r.id !== roleId), assignment(role, expiresAt)].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    refreshOwner(member);
    recountRoles();
    return staffView(member);
  },

  async removeRole(userId, roleId) {
    await delay(400);
    assertNotSelf(userId);
    const member = findStaff(userId);
    if (!member.roles.some((r) => r.id === roleId)) throw fail('NOT_FOUND', 'Grant not found.', 404);
    const role = findRole(roleId);
    if (role.isOwner && mockStore.staff.filter((s) => s.isOwner).length <= 1 && member.isOwner) {
      throw fail('LAST_OWNER', 'The last owner cannot be removed.', 409);
    }
    member.roles = member.roles.filter((r) => r.id !== roleId);
    refreshOwner(member);
    recountRoles();
    return null;
  },
};

function assertKnownPermissions(permissions = []) {
  const known = new Set(mockStore.permissions.map((p) => p.key));
  const unknown = permissions.filter((p) => !known.has(p));
  if (unknown.length) throw fail('UNKNOWN_PERMISSION', 'Unknown permission.', 400, unknown.map((key) => ({ key })));
}

function assertUniqueName(name, exceptId) {
  const taken = mockStore.roles.some((r) => r.id !== exceptId && r.name.toLowerCase() === name.trim().toLowerCase());
  if (taken) throw fail('ROLE_NAME_TAKEN', 'Role names must be unique.', 409);
}

function renameAssignments(role) {
  for (const member of mockStore.staff) {
    for (const r of member.roles) if (r.id === role.id) r.name = role.name;
  }
}

const mockRoles = {
  async permissions() {
    await delay(250);
    return clone(mockStore.permissions);
  },

  async list() {
    await delay();
    return clone(mockStore.roles);
  },

  async create({ name, description = null, permissions = [] }) {
    await delay(500);
    assertUniqueName(name);
    assertKnownPermissions(permissions);
    const now = new Date().toISOString();
    const role = {
      id: `mock-role-${Date.now()}`,
      name: name.trim(),
      description: description?.trim() || null,
      templateKey: null,
      isOwner: false,
      isTemplate: false,
      permissions: [...permissions].sort(),
      assignedUserCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    mockStore.roles.push(role);
    return clone(role);
  },

  async update(roleId, { name, description, permissions }) {
    await delay(500);
    const role = mockStore.roles.find((r) => r.id === roleId);
    if (!role) throw fail('NOT_FOUND', 'Role not found.', 404);
    if (role.isOwner) throw fail('PROTECTED_ROLE', 'The Owner role is read-only.', 409);
    if (name !== undefined && name.trim() !== role.name) {
      if (role.isTemplate) throw fail('PROTECTED_ROLE', 'Template roles cannot be renamed.', 409);
      assertUniqueName(name, roleId);
      role.name = name.trim();
      renameAssignments(role);
    }
    if (description !== undefined) role.description = description?.trim() || null;
    if (permissions !== undefined) {
      assertKnownPermissions(permissions);
      role.permissions = [...permissions].sort();
    }
    role.updatedAt = new Date().toISOString();
    return clone(role);
  },

  async remove(roleId) {
    await delay(400);
    const role = mockStore.roles.find((r) => r.id === roleId);
    if (!role) throw fail('NOT_FOUND', 'Role not found.', 404);
    if (role.isTemplate) throw fail('PROTECTED_ROLE', 'Template roles cannot be deleted.', 409);
    if (role.assignedUserCount > 0) throw fail('ROLE_IN_USE', 'The role is still assigned.', 409);
    mockStore.roles.splice(mockStore.roles.indexOf(role), 1);
    return null;
  },
};

/** Staff users: live since backend Phase 1b. */
export const staffService = defineService({ module: 'Staff', phase: 'Phase 1b', mock: mockStaff, live: liveStaff });

/** Roles and the permission catalogue: live since backend Phase 1b. */
export const rolesService = defineService({ module: 'Roles', phase: 'Phase 1b', mock: mockRoles, live: liveRoles });
