import { delay } from '@/lib/mock/delay';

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

/** Admin MFA and session listing: not in the backend yet (docs/backend-review.md). */
export const securityService = defineService({ module: 'Account security', phase: 'a later phase', mock });
