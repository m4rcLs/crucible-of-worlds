import { choosing, people, type Command, type Game, type SeatId } from '#lib/engine/index.ts';
import { next, think } from '#lib/npc/mind.ts';
import { random } from './crypto.ts';
import * as lobbies from './lobbies.ts';

/** Time between two deeds of an NPC god, so that everyone can follow. Nobody watching needs no waiting. */
const PACE = Number(process.env.NPC_PACE ?? 2600);
const QUICK = Math.min(PACE, 60);
/** If the server stops in the middle of a turn, the turn goes on at the latest after this time. */
export const REST = 60_000;

const timers = new Map<string, ReturnType<typeof setTimeout>>();
const failed = new Map<string, number>();

/** Is it up to an NPC god? Without people there is nobody to play for. */
export const due = (s: Game): SeatId | null => (people(s).length ? next(s) : null);

/** Lets the next NPC god act soon. Returns whether there is one. */
export function wake(id: string): boolean {
	const lobby = lobbies.get(id);
	if (!lobby || !due(lobby.state)) return false;
	if (timers.has(id)) return true;
	const watched = lobbies.present(id).length > 0;
	const timer = setTimeout(
		() => {
			timers.delete(id);
			try {
				step(id);
			} catch (e) {
				// The minute job tries again.
				console.error('npc', e);
			}
		},
		watched ? PACE : QUICK
	);
	timer.unref();
	timers.set(id, timer);
	return true;
}
export function rest(id: string) {
	clearTimeout(timers.get(id));
	timers.delete(id);
	failed.delete(id);
}

function step(id: string) {
	const lobby = lobbies.get(id);
	const me = lobby && due(lobby.state);
	if (!lobby || !me) return;
	const s = lobby.state;
	const recent = lobby.log.slice(-4000);
	const command: Command | null = think({
		s,
		me,
		random,
		log: recent.filter((e) => !lobby.gone.has(e.seq)),
		refused: new Set(
			recent.filter((e) => e.seat === me && lobby.gone.has(e.seq) && e.round === s.round).map((e) => e.type)
		),
		god: s.gods && !choosing(s, me) ? lobbies.godFor(id, me) : null
	});
	const r = command && lobbies.run(id, me, command);
	if (r?.ok) return void failed.delete(id);
	const n = (failed.get(id) ?? 0) + 1;
	failed.set(id, n);
	if (r) console.error('npc', command.do, JSON.stringify(command.action?.do ?? ''), r.code);
	// Its thoughts are tested beforehand. If one fails all the same, chance gets another try, and then the turn is over.
	if (n > 3 && lobbies.run(id, me, { do: 'endTurn' }).ok) failed.delete(id);
	else if (n <= 3) wake(id);
}
