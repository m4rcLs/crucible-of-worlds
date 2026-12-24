import { expect, it } from 'vitest';
import { points, refusal, split } from './points.ts';

it('finds the amounts of power in a text', () => {
	expect(split(`Costs ${points(8)}, you have ${points(12)}.`)).toEqual([
		'Costs ',
		{ n: '8' },
		', you have ',
		{ n: '12' },
		'.'
	]);
	expect(split('Round 4')).toEqual(['Round 4']);
});
it('marks only refusals about power', () => {
	expect(refusal('power', { need: 8, have: 0 })).toEqual({ need: points(8), have: points(0) });
	expect(refusal('presence', { need: 8 })).toEqual({ need: 8 });
});
