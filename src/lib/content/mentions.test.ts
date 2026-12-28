import { describe, expect, test } from 'vitest';
import { newGame, type Game } from '#lib/engine/index.ts';
import { close, open, parts, readable, speaksOf, suggest, writing } from './mentions.ts';

function world(): Game {
	const s = newGame('Test', 'en');
	const race = (id: string, name: string, gone = false) => ((s.races as any)[id] = { id, name, gone });
	race('r1', 'Aerindi');
	race('r2', 'Dwarves of Kar');
	race('r3', 'Karn', true);
	(s.orders as any).o4 = { id: 'o4', name: 'Aerindi – Cult of Ben', gone: false };
	(s.cities as any).c5 = { id: 'c5', name: 'St. Kara', gone: false };
	s.map = { places: { p6: { id: 'p6', name: 'Dimwood', hexes: [7, 8] } }, rivers: {} } as any;
	return s;
}

describe('mentions', () => {
	test('names become links, the longest name first, and read as plain text again', () => {
		const s = world();
		const shown = 'The @Aerindi – Cult of Ben left @Aerindi for @Dimwood.';
		const kept = close(shown, s);
		expect(kept).toBe('The @[order:o4|Aerindi – Cult of Ben] left @[race:r1|Aerindi] for @[place:p6|Dimwood].');
		expect(open(kept, s).shown).toBe(shown);
		expect(readable(kept, s)).toBe(shown.replaceAll('@', ''));
		expect(parts(kept, s)[5]).toEqual({ t: 'place', id: 'p6', name: 'Dimwood', hex: 7 });
		expect(speaksOf(kept, { t: 'race', id: 'r1' })).toBe(true);
		expect(speaksOf(kept, { t: 'race', id: 'r2' })).toBe(false);
	});
	test('they follow a new name, and keep the old one when the thing is taken back', () => {
		const s = world();
		const kept = close('Long live the @Aerindi!', s);
		s.races.r1.name = 'Aerindor';
		expect(readable(kept, s)).toBe('Long live the Aerindor!');
		expect(open(kept, s).shown).toBe('Long live the @Aerindor!');
		delete s.races.r1;
		expect(parts(kept, s)).toEqual(['Long live the ', 'Aerindi', '!']);
		expect(open(kept, s).shown).toBe('Long live the Aerindi!');
	});
	test('a chosen name may get an ending, a typed one has to be complete', () => {
		const s = world();
		expect(close('@Aerindis Land', s)).toBe('@Aerindis Land');
		const kept = close('@Aerindis Land', s, new Map([['Aerindi', 'race:r1']]));
		expect(kept).toBe('@[race:r1|Aerindi]s Land');
		const again = open(kept, s);
		expect(close(again.shown, s, again.chosen)).toBe(kept);
	});
	test('two things with one name: the chosen one counts', () => {
		const s = world();
		(s.cities as any).c9 = { id: 'c9', name: 'Aerindi', gone: false };
		expect(close('@Aerindi', s, new Map([['Aerindi', 'race:r1']]))).toBe('@[race:r1|Aerindi]');
		expect(close('@Aerindi', s, new Map([['Aerindi', 'city:c9']]))).toBe('@[city:c9|Aerindi]');
	});
	test('other text stays as it is', () => {
		const s = world();
		for (const x of ['me@Aerindi', '@nobody', '@', 'a @ b', '@[race:zz|x]', '@[race:r1', '<b>@x</b>'])
			expect(readable(close(x, s), s)).toBe(x);
	});
	test('suggestions begin with what was typed, then words, and the living come first', () => {
		const s = world();
		const names = (q: string) => suggest(s, q).map((x) => x.name);
		expect(names('kar')).toEqual(['Karn', 'St. Kara', 'Dwarves of Kar']);
		expect(names('aer')).toEqual(['Aerindi', 'Aerindi – Cult of Ben']);
		expect(names('')).toHaveLength(6);
		expect(names('')[0]).toBe('Dimwood');
		expect(names('')[5]).toBe('Karn');
		expect(names('xyz')).toEqual([]);
	});
	test('finds the name that is being written', () => {
		expect(writing('To the @Aer', 11)).toEqual({ from: 7, query: 'Aer' });
		expect(writing('To the @Aer and on', 11)).toEqual({ from: 7, query: 'Aer' });
		expect(writing('(@St. Ka', 8)).toEqual({ from: 1, query: 'St. Ka' });
		expect(writing('mail@home', 9)).toBeNull();
		expect(writing('@a\nb', 4)).toBeNull();
	});
});
