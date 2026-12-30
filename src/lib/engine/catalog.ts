/** Fixed lists the rules refer to. Names shown to players come from the message files. */

export type Trait = 'water' | 'fertile' | 'open' | 'cover' | 'rough' | 'high' | 'impassable' | 'barren' | 'fantasy';

export const TERRAINS = {
	sea: ['water'],
	coast: ['water'],
	lake: ['water'],
	reef: ['water', 'fantasy'],
	grass: ['fertile'],
	steppe: ['open'],
	forest: ['fertile', 'cover'],
	jungle: ['cover', 'rough'],
	enchanted: ['cover', 'fantasy'],
	mushroom: ['cover', 'fantasy'],
	swamp: ['rough'],
	hills: ['high'],
	woodhills: ['high', 'cover'],
	mountains: ['high', 'rough'],
	peaks: ['high', 'impassable'],
	volcano: ['high', 'impassable'],
	canyon: ['rough'],
	chasm: ['impassable'],
	desert: ['barren', 'open'],
	salt: ['barren', 'open'],
	waste: ['barren'],
	ash: ['barren'],
	tundra: ['open'],
	glacier: ['barren', 'rough'],
	crystal: ['rough', 'fantasy'],
	floating: ['high', 'fantasy']
} as const satisfies Record<string, readonly Trait[]>;

export type Terrain = keyof typeof TERRAINS;
export const terrains = Object.keys(TERRAINS) as Terrain[];

export const climates = ['temperate', 'heat', 'drought', 'rain', 'fog', 'frost', 'snow', 'storm'] as const;
export type Climate = (typeof climates)[number];

export function has(terrain: Terrain, trait: Trait): boolean {
	return (TERRAINS[terrain] as readonly Trait[]).includes(trait);
}

/** Terrains where a city needs a reason. */
export const noCity: Terrain[] = ['sea', 'reef', 'chasm', 'volcano'];

/** Kinds of races with the naming style that is preselected for them. */
export const KINDS = {
	human: 'english',
	elf: 'elven',
	dwarf: 'dwarven',
	halfling: 'english',
	gnome: 'german',
	orc: 'orcish',
	goblin: 'orcish',
	halfblood: 'world',
	troll: 'norse',
	giant: 'norse',
	giantkin: 'norse',
	treefolk: 'fey',
	fairy: 'fey',
	dragon: 'draconic',
	dragonfolk: 'draconic',
	lizardfolk: 'draconic',
	merfolk: 'polynesian',
	fiendblood: 'eerie',
	insectfolk: 'eerie',
	undead: 'ancient',
	vampire: 'eerie',
	construct: 'ancient',
	wolffolk: 'celtic',
	catfolk: 'celtic',
	foxfolk: 'celtic',
	bearfolk: 'celtic',
	birdfolk: 'celtic',
	rabbitfolk: 'celtic',
	reptilefolk: 'draconic'
} as const;
export type Kind = keyof typeof KINDS;
export const kinds = Object.keys(KINDS) as Kind[];

export type KindState = 'ok' | 'extra' | 'no';

const fantasy: Partial<Record<Kind, KindState>> = {
	human: 'ok',
	elf: 'ok',
	dwarf: 'ok',
	halfling: 'ok',
	orc: 'ok',
	goblin: 'ok',
	troll: 'extra',
	giant: 'extra',
	treefolk: 'extra',
	dragon: 'extra'
};

export const PRESETS = {
	realms: { human: 'ok' },
	classic: fantasy,
	heroic: {
		...fantasy,
		gnome: 'ok',
		halfblood: 'ok',
		dragonfolk: 'extra',
		fiendblood: 'extra',
		giantkin: 'extra',
		lizardfolk: 'extra',
		merfolk: 'extra',
		vampire: 'extra'
	},
	animal: {
		wolffolk: 'ok',
		catfolk: 'ok',
		foxfolk: 'ok',
		bearfolk: 'ok',
		birdfolk: 'ok',
		rabbitfolk: 'ok',
		reptilefolk: 'ok',
		human: 'extra',
		insectfolk: 'extra',
		dragon: 'extra'
	},
	anything: Object.fromEntries(kinds.map((k) => [k, 'ok']))
} as const satisfies Record<string, Partial<Record<Kind, KindState>>>;
export type Preset = keyof typeof PRESETS;
export const presets = Object.keys(PRESETS) as Preset[];

export function presetKinds(p: Preset): Record<Kind, KindState> {
	const chosen = PRESETS[p] as Partial<Record<Kind, KindState>>;
	return Object.fromEntries(kinds.map((k) => [k, chosen[k] ?? 'no'])) as Record<Kind, KindState>;
}

export const forms = [
	'mortal',
	'undead',
	'giant',
	'dragon',
	'wyrm',
	'serpent',
	'beast',
	'spider',
	'demon',
	'spirit',
	'elemental',
	'other'
] as const;
export type Form = (typeof forms)[number];
export const callings = ['fighter', 'cleric', 'thief', 'wizard'] as const;
export type Calling = (typeof callings)[number];
export const tiers = ['heroic', 'monstrous', 'titanic'] as const;
export type Tier = (typeof tiers)[number];
export const TIER = {
	heroic: { level: 2, strengths: 2, weaknesses: 1 },
	monstrous: { level: 4, strengths: 3, weaknesses: 2 },
	titanic: { level: 6, strengths: 4, weaknesses: 2 }
} as const;

export const buildings = [
	'wonder',
	'wall',
	'school',
	'tower',
	'temple',
	'harbour',
	'market',
	'barracks',
	'forge',
	'academy',
	'other'
] as const;
export type Building = (typeof buildings)[number];
export const orderKinds = ['guild', 'knights', 'sect', 'pirates', 'scholars', 'spies', 'rangers', 'other'] as const;
export const artifactKinds = ['weapon', 'armour', 'jewel', 'book', 'relic', 'other'] as const;
export const landmarks = ['waterfall', 'ruin', 'cave', 'monolith', 'gate', 'tree', 'geyser', 'other'] as const;

/** What the time before has left on the map, besides ruins. */
export const remains = ['town', 'house', 'shrine', 'lair', 'rumour'] as const;

/** What a free command or an event is about, where a god takes an interest in it. */
export const subjects = ['art', 'custom', 'festival', 'realm'];

/** What an NPC god likes to do, and how far it goes against what others have made. */
export const tempers = ['shaper', 'mother', 'smith', 'tempter', 'warlord', 'trickster'] as const;
export type Temper = (typeof tempers)[number];
export const harshness = ['gentle', 'normal', 'merciless'] as const;
export type Harshness = (typeof harshness)[number];

/** Who tells the story of the world, if the group wants a Director. */
export const storytellers = ['chronicler', 'gardener', 'gambler'] as const;
export type Storyteller = (typeof storytellers)[number];
export const directors = ['off', ...storytellers] as const;
export type DirectorKind = (typeof directors)[number];
/** What a god can make of an event for itself. */
export const gifts = ['avatar', 'order', 'artifact'] as const;
export type Gift = (typeof gifts)[number];

export const colors = ['#b3402e', '#2f6fa8', '#3d7d45', '#a3701a', '#7a4b9c', '#1f7f7a', '#a83c74', '#5c5f66'] as const;
export const symbols = [
	'sun',
	'moon',
	'star',
	'flame',
	'leaf',
	'drop',
	'eye',
	'hand',
	'bolt',
	'crown',
	'skull',
	'wave'
] as const;
