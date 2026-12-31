import type { Locale } from '#lib/i18n.ts';

/** Longer texts for the credits and privacy pages. A list item is written as an array of strings. */
export interface Section {
	title: string;
	text: (string | string[])[];
	/** The hosting company is named here, if there is one. */
	hosting?: true;
}
type Both = Record<Locale, Section[]>;

/** Works that inspired the game. Their names appear here only, not in the game or its advertising. */
export const works = [
	{ name: 'Dawn of Worlds', by: 'N. Bob Pesall', year: 2005, about: 'dawn' },
	{ name: 'HellMarch, Volume 1', by: 'AlchemicRaker', year: 2025, about: 'march' },
	{ name: 'Microscope', by: 'Ben Robbins (Lame Mage Productions)', year: 2011, about: 'palette' },
	{ name: 'The Nomicon', by: 'Matthew J. Finch (Mythmere Games)', year: 2025, about: 'names' }
] as const;

export const software = [
	['SvelteKit, Svelte', 'MIT'],
	['Vite, Vitest', 'MIT'],
	['Tailwind CSS', 'MIT'],
	['Paraglide JS', 'MIT'],
	['Drizzle ORM', 'Apache-2.0'],
	['better-sqlite3', 'MIT'],
	['SQLite', 'Public Domain'],
	['simplex-noise', 'MIT'],
	['web-push', 'MPL-2.0'],
	['uqr', 'MIT']
] as const;

/** Fonts with the file that holds their licence. */
export const fonts = [
	['Alegreya', 'alegreya'],
	['Alegreya Sans', 'alegreya-sans']
] as const;

export const privacy: Both = {
	en: [
		{
			title: 'In short',
			text: [
				'You play without an account. We ask for no email address and use no tracking, no advertising and no content from other sites. We store only what a shared world needs.'
			]
		},
		{
			title: 'What is stored',
			text: [
				[
					'The name, colour and symbol you choose for a world. Please do not use your real name if you do not want others to see it.',
					'Everything that happens in the world: actions, dice, votes, texts and chat messages, each with the time.',
					'A random key that proves your seat is yours. The server only keeps a check value of it.',
					'When you last had a world open and what you had seen of it, so that it can tell you what happened in the meantime.',
					'If you turn on notifications: the address your browser provides for them, and which messages you want.',
					'If you want to be mentioned on Discord: your Discord user ID, encrypted. It is deleted when you remove it, leave the world or have your name removed.',
					'If you upload pictures: the picture, who uploaded it and when, and that you confirmed the rules for pictures. Your browser draws every picture anew first, so that hidden details such as the place of a photo never reach us. The same goes for photos of a map drawn on paper; please keep people out of them.',
					'If you report content: your message, the world and, if it is about one, the picture.'
				],
				'A new world can begin a thousand years after an old one. It then gets a copy of the old chronicle with its stories. The names of the players are taken out of it, and the gods are called after their symbols instead. This copy stays when the old world is deleted, and goes when the new one is. As long as both exist, the players of one can read the other if the host of the old world has linked them.',
				'Everyone with the link to a world can join it and then sees all of this except keys, notification addresses, Discord IDs and reports. Read-only links show the world, but not the private links of the players.'
			]
		},
		{
			title: 'Cookies and storage in your browser',
			text: [
				[
					'One cookie per world with the key to your seat, or for a read-only visit.',
					'One cookie each for the language, for the light or dark display and for how much moves.',
					'Your display settings and the list of your recent worlds, only in your browser.'
				],
				'All of this is necessary for the game or remembers a choice you made. That is why there is no cookie banner.'
			]
		},
		{
			title: 'Your IP address',
			text: [
				'Your IP address is needed to deliver the pages. The game keeps it in memory for a few hours at most to prevent abuse and does not write it to the database. The web server in front of it can keep a log of requests for a short time for security.'
			]
		},
		{
			title: 'Who else receives data',
			hosting: true,
			text: [
				[
					'Notifications travel through the service of your browser maker, for example Google, Mozilla, Apple or Microsoft. The content is encrypted on the way.',
					'If the host connects a world to Discord, news from the world with the names of the players goes to a Discord channel. The world shows this to all players. If you entered your Discord user ID, it goes to Discord as well, so that you are mentioned when it is your turn.'
				],
				'Apart from that, data is not passed on.'
			]
		},
		{
			title: 'How long',
			text: [
				[
					'Worlds without any activity are deleted after 12 months, with a notice 30 days before. Worlds that never started are deleted after 30 days.',
					'Backups are kept for 14 days. Deleted data disappears from them after that time. A picture that was removed can no longer be opened by anyone, and its file is deleted after the same time.',
					'Reports are deleted after 12 months.'
				],
				'The annals are public statistics. They add up all worlds, without practice worlds and without names or texts. Of a deleted world only its share of the sums remains, such as the number of its rounds and cities. These sums say nothing about any person.'
			]
		},
		{
			title: 'Your rights',
			text: [
				'In the menu of a world you can remove your name. It is then replaced everywhere, also in the history. The pictures you uploaded are deleted. Names that someone typed into a text or chat message stay. The host can delete the whole world.',
				'You have the right to information, correction, deletion, restriction, data portability and objection, and you can withdraw consent to notifications and mentions at any time. For this, write to the address below. You can also complain to a data protection authority.',
				'Legal bases under the GDPR: running the game you asked for (Art. 6(1)(b)), protection against abuse (Art. 6(1)(f)) and, for notifications and mentions, your consent (Art. 6(1)(a)).'
			]
		}
	],
	de: [
		{
			title: 'Kurz gesagt',
			text: [
				'Du spielst ohne Konto. Wir fragen nach keiner E-Mail-Adresse und nutzen kein Tracking, keine Werbung und keine Inhalte von anderen Seiten. Gespeichert wird nur, was eine gemeinsame Welt braucht.'
			]
		},
		{
			title: 'Was gespeichert wird',
			text: [
				[
					'Name, Farbe und Zeichen, die du für eine Welt wählst. Nimm bitte nicht deinen echten Namen, wenn andere ihn nicht sehen sollen.',
					'Alles, was in der Welt geschieht: Aktionen, Würfe, Abstimmungen, Texte und Chatnachrichten, jeweils mit der Uhrzeit.',
					'Ein zufälliger Schlüssel, der beweist, dass dein Platz dir gehört. Der Server behält davon nur einen Prüfwert.',
					'Wann du eine Welt zuletzt offen hattest und was du davon gesehen hast, damit sie dir erzählen kann, was inzwischen geschehen ist.',
					'Wenn du Benachrichtigungen einschaltest: die Adresse, die dein Browser dafür bereitstellt, und welche Nachrichten du möchtest.',
					'Wenn du auf Discord erwähnt werden möchtest: deine Discord-Benutzer-ID, verschlüsselt. Sie wird gelöscht, wenn du sie entfernst, die Welt verlässt oder deinen Namen entfernen lässt.',
					'Wenn du Bilder hochlädst: das Bild, von wem und wann es kam, und dass du die Regeln für Bilder bestätigt hast. Dein Browser zeichnet jedes Bild vorher neu, damit verborgene Angaben wie der Ort eines Fotos nie bei uns ankommen. Das gilt auch für Fotos einer auf Papier gezeichneten Karte; bitte achte darauf, dass keine Personen darauf sind.',
					'Wenn du Inhalte meldest: deine Nachricht, die Welt und gegebenenfalls das Bild, um das es geht.'
				],
				'Eine neue Welt kann tausend Jahre nach einer alten beginnen. Dann erhält sie eine Kopie der alten Chronik mit ihren Geschichten. Die Namen der Spieler werden daraus entfernt, und die Götter heißen dort nach ihren Zeichen. Diese Kopie bleibt, wenn die alte Welt gelöscht wird, und verschwindet mit der neuen. Solange es beide gibt, können die Spieler der einen auch die andere lesen, wenn der Host der alten Welt sie verknüpft hat.',
				'Wer den Link zu einer Welt hat, kann ihr beitreten und sieht dann all das, außer Schlüsseln, Adressen für Benachrichtigungen, Discord-IDs und Meldungen. Links nur zum Ansehen zeigen die Welt, aber nicht die privaten Links der Spieler.'
			]
		},
		{
			title: 'Cookies und Speicher in deinem Browser',
			text: [
				[
					'Ein Cookie je Welt mit dem Schlüssel zu deinem Platz oder für einen Besuch nur zum Ansehen.',
					'Je ein Cookie für die Sprache, für die helle oder dunkle Anzeige und dafür, wie viel sich bewegt.',
					'Deine Anzeige-Einstellungen und die Liste deiner letzten Welten, nur in deinem Browser.'
				],
				'All das ist für das Spiel nötig oder merkt sich eine Auswahl von dir. Deshalb gibt es kein Cookie-Banner.'
			]
		},
		{
			title: 'Deine IP-Adresse',
			text: [
				'Deine IP-Adresse wird gebraucht, um die Seiten auszuliefern. Das Spiel behält sie zum Schutz vor Missbrauch höchstens wenige Stunden im Arbeitsspeicher und schreibt sie nicht in die Datenbank. Der Webserver davor kann zur Sicherheit für kurze Zeit ein Protokoll der Anfragen führen.'
			]
		},
		{
			title: 'Wer sonst Daten erhält',
			hosting: true,
			text: [
				[
					'Benachrichtigungen laufen über den Dienst deines Browser-Herstellers, zum Beispiel Google, Mozilla, Apple oder Microsoft. Der Inhalt ist unterwegs verschlüsselt.',
					'Wenn der Host eine Welt mit Discord verbindet, gehen Neuigkeiten aus der Welt mit den Namen der Spieler in einen Discord-Kanal. Die Welt zeigt das allen Spielern an. Hast du deine Discord-Benutzer-ID eingetragen, geht auch sie an Discord, damit du erwähnt wirst, wenn du an der Reihe bist.'
				],
				'Darüber hinaus werden keine Daten weitergegeben.'
			]
		},
		{
			title: 'Wie lange',
			text: [
				[
					'Welten ohne jede Aktivität werden nach 12 Monaten gelöscht, mit einem Hinweis 30 Tage vorher. Nie begonnene Welten werden nach 30 Tagen gelöscht.',
					'Sicherungen werden 14 Tage aufbewahrt. Danach sind gelöschte Daten auch dort verschwunden. Ein entferntes Bild kann niemand mehr öffnen, und seine Datei wird nach derselben Zeit gelöscht.',
					'Meldungen werden nach 12 Monaten gelöscht.'
				],
				'Die Annalen sind eine öffentliche Statistik. Sie zählen alle Welten zusammen, ohne Übungswelten und ohne Namen oder Texte. Von einer gelöschten Welt bleibt nur ihr Anteil an den Summen, zum Beispiel die Zahl ihrer Runden und Städte. Diese Summen sagen nichts über eine Person aus.'
			]
		},
		{
			title: 'Deine Rechte',
			text: [
				'Im Menü einer Welt kannst du deinen Namen entfernen. Er wird dann überall ersetzt, auch in der Geschichte. Die Bilder, die du hochgeladen hast, werden gelöscht. Namen, die jemand in einen Text oder eine Chatnachricht geschrieben hat, bleiben stehen. Der Host kann die ganze Welt löschen.',
				'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. Eine Einwilligung in Benachrichtigungen und Erwähnungen kannst du jederzeit widerrufen. Schreib dafür an die Adresse unten. Du kannst dich auch bei einer Datenschutzbehörde beschweren.',
				'Rechtsgrundlagen nach der DSGVO: der Betrieb des Spiels, das du nutzen möchtest (Art. 6 Abs. 1 lit. b), der Schutz vor Missbrauch (Art. 6 Abs. 1 lit. f) und bei Benachrichtigungen und Erwähnungen deine Einwilligung (Art. 6 Abs. 1 lit. a).'
			]
		}
	]
};
