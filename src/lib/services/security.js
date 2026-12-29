import { delay } from '@/lib/mock/delay';

import { summaryOf } from './reports';
import { defineService } from './service';

const mock = {
  /**
   * Security figures for the signed-in staff user (Stitch design 146). The admin MFA
   * method isn't chosen yet and the API doesn't list sessions, so these are samples.
   */
  async overview() {
    await delay(250);
    return { mfa: 'Not set up', activeSessions: 1 };
  },
};

const live = {
  /** The backend has no admin MFA yet, so `mfa` is null. */
  async overview() {
    return { mfa: null, activeSessions: (await summaryOf('my-sessions'))?.activeSessions ?? null };
  },
};

/** Admin MFA is not in the backend yet (docs/backend-review.md). */
export const securityService = defineService({ module: 'Account security', phase: 'a later phase', mock, live });
