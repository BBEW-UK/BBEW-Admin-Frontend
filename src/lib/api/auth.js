import { IS_MOCK } from '@/lib/config';

import { mockAuthApi } from './auth.mock';
import { liveAuthApi } from './auth.live';

/** The admin auth API for the configured mode (NEXT_PUBLIC_API_MODE). */
export const authApi = IS_MOCK ? mockAuthApi : liveAuthApi;
