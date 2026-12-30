import type { Building, Calling, Climate, Form, Kind, Temper, Terrain } from '#lib/engine/catalog.ts';

/** Deeds an NPC god can think of. Most are named like the event they leave in the chronicle. */
export const DEEDS = [
	'land',
	'river',
	'landmark',
	'climate',
	'alignLand',
	'align',
	'race',
	'subrace',
	'city',
	'settle',
	'grow',
	'build',
	'advance',
	'order',
	'army',
	'reform',
	'war',
	'peace',
	'alliance',
	'declare',
	'avatar',
	'avatarMove',
	'lead',
	'take',
	'challenge',
	'resurrect',
	'artifact',
	'eventSize',
	'catastrophe'
] as const;
export type Deed = (typeof DEEDS)[number];

/** How much sense a deed makes in each age, for every god. */
export const AGES: Record<Deed, [number, number, number]> = {
	land: [3, 0.7, 0.2],
	river: [1.6, 0.35, 0.1],
	landmark: [1, 0.4, 0.2],
	climate: [1.3, 0.3, 0.15],
	alignLand: [0.5, 0.4, 0.4],
	align: [0.3, 0.9, 0.9],
	race: [0.9, 2.8, 0.3],
	subrace: [0.1, 0.8, 0.3],
	city: [0.7, 2.4, 1],
	settle: [0.4, 1, 0.6],
	grow: [0.2, 0.7, 1],
	build: [0.2, 1, 1.4],
	advance: [0.2, 1.5, 0.9],
	order: [0.2, 1.2, 0.9],
	army: [0.1, 0.5, 1.6],
	reform: [0.3, 1.2, 1.8],
	war: [0, 0.4, 1.2],
	peace: [0.2, 0.6, 0.8],
	alliance: [0.1, 0.7, 0.9],
	declare: [0.3, 1.5, 3],
	avatar: [0.2, 1, 1.3],
	avatarMove: [0.1, 0.3, 0.5],
	lead: [0.2, 0.8, 1.4],
	take: [0.5, 1.5, 2],
	challenge: [0.2, 0.7, 1.3],
	resurrect: [0.5, 1, 1],
	artifact: [0.1, 0.6, 1],
	eventSize: [0.1, 0.4, 0.5],
	catastrophe: [0.35, 0.35, 0.5]
};

export interface Nature {
	/** Stronger or weaker wishes. What is missing counts as 1. */
	likes: Partial<Record<Deed, number>>;
	terrain: Terrain[];
	climate: Climate[];
	kinds: Kind[];
	align: -1 | 0 | 1;
	buildings: Building[];
	orders: string[];
	/** What it teaches: arts of peace, war or the sea. */
	arts: ('advance' | 'war' | 'ships')[];
	forms: Form[];
	callings: Calling[];
	/** How much chance has a say. */
	whim: number;
	/** Most deeds in one turn. */
	most: number;
}

export const NATURES: Record<Temper, Nature> = {
	shaper: {
		likes: {
			...{ land: 2, river: 2.2, landmark: 1.6, climate: 1.8, eventSize: 0.6, catastrophe: 1.2 },
			...{ army: 0.5, war: 0.2, declare: 0.5, advance: 0.7, settle: 0.7, align: 0.6 }
		},
		terrain: ['mountains', 'hills', 'forest', 'peaks', 'canyon', 'lake', 'jungle', 'glacier'],
		climate: ['rain', 'fog', 'snow', 'heat', 'temperate'],
		kinds: ['giant', 'treefolk', 'gnome', 'birdfolk', 'elf', 'giantkin', 'bearfolk'],
		align: 0,
		buildings: ['harbour', 'temple', 'tower'],
		orders: ['rangers', 'guild'],
		arts: ['advance', 'ships'],
		forms: ['elemental', 'giant', 'spirit'],
		callings: ['wizard', 'cleric'],
		whim: 0.6,
		most: 5
	},
	mother: {
		likes: {
			...{ race: 1.7, subrace: 1.6, city: 1.6, settle: 1.4, peace: 4, alliance: 2.2, align: 1.3, eventSize: 2 },
			...{ alignLand: 1.4, catastrophe: 0, war: 0.05, army: 0.4, declare: 0.4, challenge: 0.1 }
		},
		terrain: ['grass', 'forest', 'woodhills', 'lake', 'hills'],
		climate: ['temperate', 'rain'],
		kinds: ['human', 'halfling', 'elf', 'rabbitfolk', 'treefolk', 'fairy', 'merfolk'],
		align: 1,
		buildings: ['temple', 'market', 'school', 'harbour'],
		orders: ['sect', 'scholars', 'guild'],
		arts: ['advance'],
		forms: ['mortal', 'spirit'],
		callings: ['cleric', 'wizard'],
		whim: 0.5,
		most: 5
	},
	smith: {
		likes: {
			...{ advance: 2.2, build: 2.2, artifact: 2.6, grow: 1.5, order: 0.8, avatar: 0.9 },
			...{ land: 0.55, climate: 0.6, war: 0.4, declare: 0.8, align: 0.5, catastrophe: 0.3 }
		},
		terrain: ['hills', 'mountains', 'crystal', 'canyon', 'volcano'],
		climate: ['heat', 'drought', 'temperate'],
		kinds: ['dwarf', 'gnome', 'human', 'construct', 'goblin', 'foxfolk'],
		align: 0,
		buildings: ['wonder', 'forge', 'market', 'harbour', 'academy', 'wall'],
		orders: ['guild', 'scholars'],
		arts: ['advance', 'advance', 'war', 'ships'],
		forms: ['mortal', 'elemental'],
		callings: ['fighter', 'wizard'],
		whim: 0.5,
		most: 5
	},
	tempter: {
		likes: {
			...{ align: 2.6, alignLand: 2, order: 2.2, artifact: 1.3, catastrophe: 0.9, avatar: 1.2 },
			...{ army: 0.6, war: 0.7, declare: 0.4, challenge: 0.7, peace: 0.4, land: 0.8, city: 0.8 }
		},
		terrain: ['swamp', 'waste', 'ash', 'mushroom', 'chasm'],
		climate: ['fog', 'drought', 'frost', 'storm'],
		kinds: ['fiendblood', 'vampire', 'goblin', 'undead', 'human', 'foxfolk', 'insectfolk', 'reptilefolk'],
		align: -1,
		buildings: ['temple', 'tower', 'market'],
		orders: ['sect', 'spies', 'pirates'],
		arts: ['advance', 'war'],
		forms: ['demon', 'serpent', 'mortal', 'undead'],
		callings: ['thief', 'wizard', 'cleric'],
		whim: 0.7,
		most: 5
	},
	warlord: {
		likes: {
			...{ army: 2.4, war: 2.6, declare: 1.5, avatar: 1.6, lead: 2, challenge: 2, reform: 1.8, race: 1.1 },
			...{ peace: 0.15, alliance: 0.5, align: 0.4, alignLand: 0.4, artifact: 0.7, river: 0.5, climate: 0.8 }
		},
		terrain: ['steppe', 'hills', 'canyon', 'waste', 'volcano', 'mountains'],
		climate: ['storm', 'heat', 'frost', 'drought'],
		kinds: ['orc', 'troll', 'human', 'giant', 'wolffolk', 'bearfolk', 'lizardfolk', 'dragonfolk'],
		align: 0,
		buildings: ['barracks', 'wall', 'forge'],
		orders: ['knights', 'rangers'],
		arts: ['war', 'war', 'ships'],
		forms: ['mortal', 'giant', 'beast', 'dragon'],
		callings: ['fighter'],
		whim: 0.5,
		most: 5
	},
	trickster: {
		likes: { landmark: 1.4, avatarMove: 2, catastrophe: 1.3, take: 1.5, order: 1.2, settle: 0.8 },
		terrain: ['enchanted', 'mushroom', 'crystal', 'floating', 'jungle', 'reef', 'desert', 'glacier'],
		climate: ['fog', 'storm', 'snow', 'heat', 'rain', 'drought'],
		kinds: ['foxfolk', 'fairy', 'goblin', 'gnome', 'halfblood', 'catfolk', 'birdfolk', 'halfling', 'dragon'],
		align: 0,
		buildings: ['tower', 'market', 'wonder', 'school'],
		orders: ['spies', 'pirates', 'scholars', 'sect'],
		arts: ['advance', 'ships', 'war'],
		forms: ['spirit', 'beast', 'spider', 'mortal', 'dragon'],
		callings: ['thief', 'wizard'],
		whim: 1.6,
		most: 7
	}
};

/** Under which kind of reason a deed is explained. */
export const VOICES = [
	'land',
	'climate',
	'folk',
	'city',
	'craft',
	'faith',
	'hero',
	'war',
	'peace',
	'dark',
	'light',
	'doom',
	'save'
] as const;
export type Voice = (typeof VOICES)[number];
export function voice(deed: Deed, dir = 0): Voice {
	switch (deed) {
		case 'land':
		case 'river':
		case 'landmark':
			return 'land';
		case 'climate':
			return 'climate';
		case 'race':
		case 'subrace':
		case 'settle':
			return 'folk';
		case 'city':
		case 'grow':
		case 'build':
		case 'eventSize':
			return 'city';
		case 'advance':
		case 'artifact':
			return 'craft';
		case 'order':
			return 'faith';
		case 'avatar':
		case 'avatarMove':
		case 'lead':
		case 'take':
		case 'resurrect':
			return 'hero';
		case 'army':
		case 'reform':
		case 'war':
		case 'declare':
		case 'challenge':
			return 'war';
		case 'peace':
		case 'alliance':
			return 'peace';
		case 'align':
		case 'alignLand':
			return dir < 0 ? 'dark' : 'light';
		case 'catastrophe':
			return 'doom';
	}
}

/** Strengths and weaknesses of heroes, with the texts npc_gift_<n> and npc_flaw_<n>. */
export const GIFTS = [
	{ on: 'attack' },
	{ on: 'defence' },
	{ on: 'lead' },
	{ on: 'terrain', is: 'forest' },
	{ on: 'terrain', is: 'mountains' },
	{ on: 'climate', is: 'storm' },
	{ on: 'climate', is: 'fog' },
	{ on: 'calling', is: 'fighter' }
] as const;
export const FLAWS = [
	{ on: 'attack' },
	{ on: 'defence' },
	{ on: 'terrain', is: 'swamp' },
	{ on: 'climate', is: 'frost' },
	{ on: 'calling', is: 'wizard' },
	{ on: 'form', is: 'dragon' }
] as const;
