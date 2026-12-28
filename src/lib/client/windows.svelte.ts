/**
 * One window at a time. A window opened from another one takes its place and leads back to it.
 * Windows that open by themselves wait until nothing else is open.
 */
class Windows {
	/** Only the last one is visible. */
	open = $state.raw<string[]>([]);
	private waiting: string[] = [];

	add(id: string, patient: boolean) {
		if (this.open.includes(id) || this.waiting.includes(id)) return;
		if (patient && this.open.length) this.waiting.push(id);
		else this.open = [...this.open, id];
	}
	drop(id: string) {
		this.waiting = this.waiting.filter((x) => x !== id);
		if (!this.open.includes(id)) return;
		const left = this.open.filter((x) => x !== id);
		this.open = left.length ? left : this.waiting.splice(0, 1);
	}
}
export const windows = new Windows();
