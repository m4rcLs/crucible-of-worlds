import type { Game } from './engine/types.ts';

const RACE = [
	'#b0413e',
	'#2f7f95',
	'#b98a1f',
	'#6a4c93',
	'#4d8b3a',
	'#c4622d',
	'#3f5fa8',
	'#a03a78',
	'#5b7f7a',
	'#7d5a3c',
	'#8c9a2b',
	'#4a4a7d'
];

/** Territory colours follow the order in which races were created. */
export function raceColor(s: Pick<Game, 'races'>, id: string): string {
	const i = Object.keys(s.races).indexOf(id);
	return RACE[(i < 0 ? 0 : i) % RACE.length];
}
