import { locale } from '#lib/i18n.ts';
import { NOTICES } from '#lib/shared.ts';
import { api } from './lobby.svelte.ts';

const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function registration() {
	// In development there is no service worker, and waiting for it would never end.
	return (await navigator.serviceWorker.getRegistration()) ?? null;
}
export async function pushState(id: string) {
	const none = { can: false, on: false, events: [...NOTICES] as string[], denied: false };
	if (!able() || !(await registration())) return none;
	if (Notification.permission === 'denied') return { ...none, denied: true };
	try {
		const sub = await (await registration())!.pushManager.getSubscription();
		const info = await api(`/api/l/${id}/push`);
		const mine = sub && info.active.find((x: any) => x.endpoint === sub.endpoint);
		return { can: true, on: !!mine, events: mine ? mine.events : none.events, denied: false };
	} catch {
		return none;
	}
}
function bytes(key: string) {
	const s = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
	return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
export async function subscribe(id: string, events: string[]): Promise<boolean> {
	try {
		if ((await Notification.requestPermission()) !== 'granted') return false;
		const { key } = await api(`/api/l/${id}/push`);
		const reg = (await registration())!;
		const sub =
			(await reg.pushManager.getSubscription()) ??
			(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
		await api(`/api/l/${id}/push`, 'POST', { subscription: sub.toJSON(), events, lang: locale() });
		return true;
	} catch {
		return false;
	}
}
export async function unsubscribe(id: string): Promise<boolean> {
	try {
		const sub = await (await registration())?.pushManager.getSubscription();
		if (sub) await api(`/api/l/${id}/push`, 'DELETE', { endpoint: sub.endpoint });
		return true;
	} catch {
		return false;
	}
}
