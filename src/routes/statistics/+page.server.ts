import { numbers } from '#lib/server/statistics.ts';

export const load = async () => ({ numbers: await numbers() });
