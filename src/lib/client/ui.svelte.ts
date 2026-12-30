import type { Ref } from '#lib/engine/index.ts';
import type { MapRef } from '#lib/shared.ts';

/** What is open right now. Shared by all screens. */
class Ui {
	/** False until the page can react. A form sent before that would only load the page again and lose what was typed. */
	ready = $state(false);
	/** Term to show in the glossary; empty string opens the list. */
	glossary = $state<string | null>(null);
	display = $state(false);
	/** The choice between two gods. */
	god = $state(false);
	/** The picture that is shown large. */
	picture = $state<{ of: Ref | MapRef; name: string } | null>(null);
	/** While one page gives way to another. The new page then needs no entrance of its own. */
	turning = false;
}
export const ui = new Ui();
