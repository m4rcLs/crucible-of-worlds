import { operator } from '#lib/server/operator.ts';

export const load = () => ({ source: operator().source });
