export interface Toast {
	id: number;
	text: string;
	bad: boolean;
}
export const toasts = $state<{ list: Toast[] }>({ list: [] });
let n = 0;
export function toast(text: string, bad = false) {
	const id = ++n;
	toasts.list = [...toasts.list.filter((x) => x.text !== text), { id, text, bad }].slice(-3);
	setTimeout(() => (toasts.list = toasts.list.filter((x) => x.id !== id)), bad ? 7000 : 4000);
}
