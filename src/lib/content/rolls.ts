import { t } from '#lib/i18n.ts';
import { parts, type Line } from '#lib/npc/rolls.ts';

/** A line of the tables for NPC gods, in words. */
export function lineName(line: Line): string {
	const [key, task] = parts(line);
	return task && task !== 'other' ? t(`task_${key}_${task}`) : t(`power_${key}`);
}
