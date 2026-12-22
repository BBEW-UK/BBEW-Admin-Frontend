import { catalogueSeed } from './catalogue';
import { customers, permissionCatalogue, roles, staff, tradeApplications } from './data';

function seedCatalogue() {
  const catalogue = catalogueSeed();
  // The first restricted range holds two of the sample Trade accounts.
  catalogue.ranges[0].accountIds = customers
    .filter((a) => a.accountType === 'TRADE' && a.accountStatus === 'ACTIVE')
    .slice(0, 2)
    .map((a) => a.id);
  return catalogue;
}

/**
 * Mutable copies of the sample data, shared by the mock services so a change in one
 * module shows up in another, as it does in the real API (approving a Trade application
 * turns its account into a Trade account; granting a role changes its user count).
 * Lives for the page session; a reload starts again from data.js.
 */
export const mockStore = {
  customers: structuredClone(customers),
  tradeApplications: structuredClone(tradeApplications),
  permissions: structuredClone(permissionCatalogue),
  roles: structuredClone(roles),
  staff: structuredClone(staff),
  catalogue: seedCatalogue(),
};

/** The staff user the mock session acts as (matches the mock sign-in user id). */
export const MOCK_STAFF_USER = {
  userId: '0193f5e2-0000-7000-8000-000000000001',
  email: 'eleanor.wright@bbew.co.uk',
  firstName: 'Eleanor',
  lastName: 'Wright',
};

/** A customer account in the API's list/summary shape (no members, addresses, history). */
export function accountSummary(account) {
  return structuredClone({
    id: account.id,
    accountType: account.accountType,
    name: account.name,
    company: account.company,
    accountStatus: account.accountStatus,
    statusChangedAt: account.statusChangedAt,
    tradeApplicationStatus: account.tradeApplicationStatus,
    creditStatus: account.creditStatus,
    memberCount: account.members.length,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  });
}
