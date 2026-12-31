import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const lobby = sqliteTable(
	'lobby',
	{
		id: text('id').primaryKey(),
		code: text('code').notNull().unique(),
		name: text('name').notNull(),
		status: text('status').notNull().default('waiting'),
		language: text('language').notNull().default('en'),
		engineVersion: integer('engine_version').notNull(),
		createdAt: integer('created_at').notNull(),
		lastActivity: integer('last_activity').notNull(),
		warnedAt: integer('warned_at'),
		/** When the turn timer runs out, if there is one. */
		deadline: integer('deadline'),
		readToken: text('read_token'),
		/** Practice worlds never count in the public numbers. */
		practice: integer('practice', { mode: 'boolean' }).notNull().default(false),
		/** Whether players may add pictures. */
		pictures: integer('pictures', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [index('lobby_activity').on(t.lastActivity), index('lobby_deadline').on(t.deadline)]
);

export const seat = sqliteTable(
	'seat',
	{
		id: text('id').primaryKey(),
		lobby: text('lobby')
			.notNull()
			.references(() => lobby.id, { onDelete: 'cascade' }),
		tokenHash: text('token_hash').notNull(),
		language: text('language').notNull().default('en'),
		createdAt: integer('created_at').notNull(),
		/** The last event this player has been shown, and when, for "While you were away". */
		seen: integer('seen').notNull().default(0),
		seenAt: integer('seen_at'),
		/** Which version of the notice about pictures this player confirmed, and when. */
		notice: integer('notice').notNull().default(0),
		noticeAt: integer('notice_at'),
		/** Discord user ID for mentions, unreadable without the key of the server. */
		discord: text('discord')
	},
	(t) => [index('seat_lobby').on(t.lobby), index('seat_token').on(t.tokenHash)]
);

export const event = sqliteTable(
	'event',
	{
		lobby: text('lobby')
			.notNull()
			.references(() => lobby.id, { onDelete: 'cascade' }),
		seq: integer('seq').notNull(),
		type: text('type').notNull(),
		version: integer('version').notNull(),
		seat: text('seat'),
		body: text('body').notNull(),
		at: integer('at').notNull()
	},
	(t) => [primaryKey({ columns: [t.lobby, t.seq] })]
);

export const snapshot = sqliteTable(
	'snapshot',
	{
		lobby: text('lobby')
			.notNull()
			.references(() => lobby.id, { onDelete: 'cascade' }),
		seq: integer('seq').notNull(),
		state: text('state').notNull()
	},
	(t) => [primaryKey({ columns: [t.lobby, t.seq] })]
);

/** What only one player may know, or nobody yet. Never part of events, snapshots, exports or the read-only view. */
export const secret = sqliteTable(
	'secret',
	{
		lobby: text('lobby')
			.notNull()
			.references(() => lobby.id, { onDelete: 'cascade' }),
		/** Empty for what belongs to the world, such as the order of the piles. */
		seat: text('seat').notNull().default(''),
		key: text('key').notNull(),
		value: text('value').notNull()
	},
	(t) => [primaryKey({ columns: [t.lobby, t.seat, t.key] })]
);

/** Commands already carried out, so that a repeated request has no effect. */
export const receipt = sqliteTable(
	'receipt',
	{
		lobby: text('lobby')
			.notNull()
			.references(() => lobby.id, { onDelete: 'cascade' }),
		id: text('id').notNull(),
		at: integer('at').notNull()
	},
	(t) => [primaryKey({ columns: [t.lobby, t.id] })]
);

export const chat = sqliteTable(
	'chat_message',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		lobby: text('lobby')
			.notNull()
			.references(() => lobby.id, { onDelete: 'cascade' }),
		seat: text('seat').notNull(),
		/** Event this message comments on; empty for the lobby chat. */
		event: integer('event'),
		text: text('text').notNull(),
		at: integer('at').notNull(),
		hidden: integer('hidden', { mode: 'boolean' }).notNull().default(false)
	},
	(t) => [index('chat_lobby').on(t.lobby, t.id)]
);

/** Pictures of creations. The key names the creation, such as "avatar:v3", and the hash the file with its content. */
export const picture = sqliteTable(
	'picture',
	{
		lobby: text('lobby')
			.notNull()
			.references(() => lobby.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		hash: text('hash').notNull(),
		mime: text('mime').notNull(),
		seat: text('seat').notNull(),
		size: integer('size').notNull().default(0),
		at: integer('at').notNull()
	},
	(t) => [primaryKey({ columns: [t.lobby, t.key] })]
);

export const push = sqliteTable(
	'push_subscription',
	{
		endpoint: text('endpoint').notNull(),
		seat: text('seat')
			.notNull()
			.references(() => seat.id, { onDelete: 'cascade' }),
		keys: text('keys').notNull(),
		events: text('events').notNull()
	},
	(t) => [primaryKey({ columns: [t.endpoint, t.seat] })]
);

export const webhook = sqliteTable('webhook', {
	lobby: text('lobby')
		.primaryKey()
		.references(() => lobby.id, { onDelete: 'cascade' }),
	address: text('address').notNull(),
	events: text('events').notNull()
});

export const report = sqliteTable('report', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	lobby: text('lobby').notNull(),
	seat: text('seat'),
	reason: text('reason').notNull(),
	at: integer('at').notNull()
});

/** What a world adds to the public numbers, as of an event. Goes with the world. */
export const tally = sqliteTable('tally', {
	lobby: text('lobby')
		.primaryKey()
		.references(() => lobby.id, { onDelete: 'cascade' }),
	seq: integer('seq').notNull(),
	body: text('body').notNull()
});

/** The chronicle of the world that a world continues, and which one that was. Its players are not named in it. */
export const past = sqliteTable(
	'past',
	{
		lobby: text('lobby')
			.primaryKey()
			.references(() => lobby.id, { onDelete: 'cascade' }),
		source: text('source').references(() => lobby.id, { onDelete: 'set null' }),
		/** Whether everyone in the later world may read the old one. */
		shared: integer('shared', { mode: 'boolean' }).notNull().default(false),
		body: text('body').notNull()
	},
	(t) => [index('past_source').on(t.source)]
);

/** Small values the server creates itself, such as push keys. */
export const meta = sqliteTable('meta', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});
