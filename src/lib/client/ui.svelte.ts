/** What is open right now. Shared by all screens. */
class Ui {
	/** Term to show in the glossary; empty string opens the list. */
	glossary = $state<string | null>(null);
	display = $state(false);
}
export const ui = new Ui();
