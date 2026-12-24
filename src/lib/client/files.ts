export function download(name: string, content: string | Blob, type = 'application/json') {
	const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = name.replace(/[\\/:*?"<>|]/g, '_');
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Reads a chosen JSON file, or gives null if it is none. */
export async function readJson(input: HTMLInputElement | undefined): Promise<any> {
	const f = input?.files?.[0];
	if (!f || f.size > 20_000_000) return null;
	try {
		return JSON.parse(await f.text());
	} catch {
		return null;
	} finally {
		input!.value = '';
	}
}
