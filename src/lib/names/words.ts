/** Word lists for described names. German is written separately, because gender and case do not translate word by word. */

const w = (s: string) => s.split(',').map((x) => x.trim());

export const EN = {
	adjective: w(
		'Silver, Golden, Ashen, Hidden, Broken, Burning, Crimson, Silent, Eternal, Hollow, Pale, Gilded, Iron, Emerald, Wandering, Forgotten, Sacred, Veiled, Stormborn, Moonlit, Last, First, Thorned, Grey, Shattered, Whispering, Unseen, Dawnlit, Frozen, Verdant'
	),
	group: w(
		'Wardens, Keepers, Heralds, Seekers, Watchers, Pilgrims, Scribes, Guardians, Disciples, Wanderers, Shepherds, Lanterns, Masks, Hands, Eyes, Voices, Daughters, Sons, Ravens, Weavers, Smiths, Stewards, Torchbearers, Oathsworn, Navigators, Gardeners'
	),
	guild: w('Guild, League, Company, House, Circle, Compact, Exchange'),
	of: w(
		'Dawn, Ash, Silence, Stone, the Tide, the Ember, the Deep, the First Oath, the Long Night, the Open Road, the Seven Stars, the Hollow Hill, the Last Light, the Old Song, the Green Flame, the Salt Wind'
	),
	troop: w(
		'Shields, Spears, Riders, Blades, Lances, Hounds, Banners, Hammers, Bows, Wolves, Drums, Falcons, Boars, Axes, Pikes, Hawks'
	),
	host: w('Host, Legion, Vanguard, Guard, Warband, Levy, Column'),
	thing: w(
		'Crown, Blade, Mirror, Lantern, Horn, Chalice, Ring, Tome, Key, Mask, Banner, Spear, Harp, Amulet, Shield, Staff, Seal, Bell, Compass, Cloak'
	),
	owned: w('Oath, Tear, Promise, Regret, Gift, Shadow, Voice, Burden, Heart, Last Word, Vigil, Mercy'),
	epithet: w(
		'the Unbroken, the Pale, the Wanderer, the Twice-Born, the Silent, the Bold, the Ember-Eyed, the Oathbreaker, the Merciful, the Grey, the Star-Marked, the Restless, the Storm-Caller, the Patient, the Hollow, the Lantern-Bearer, the Last of the Line, the Laughing, the Iron-Handed, the Far-Sighted, the Sleepless, the Kind, Bane of Giants, Keeper of Keys, Child of the Tide'
	),
	sea: ['{} Sea', 'Sea of {}', '{} Deep', 'Gulf of {}', '{} Sound'],
	mountains: ['{} Mountains', '{} Peaks', 'Spine of {}', '{} Range', 'Teeth of {}'],
	forest: ['{} Forest', '{} Wood', 'Woods of {}', '{} Weald'],
	desert: ['{} Desert', 'Sands of {}', '{} Waste', 'The Empty {}'],
	river: ['{}', 'The {}', '{} Water', '{} Run'],
	land: ['{}', '{} Reach', 'Vale of {}', '{} March', 'Plains of {}', '{} Heath'],
	world: [
		'{}',
		'{}',
		'The Realm of {}',
		'The Seven Shores',
		'The Ember Reaches',
		'The Unfinished Lands',
		'The Drowned Crown',
		'The Cradle of {}',
		'The Far Side of Dawn'
	],
	disaster: w(
		'The Black Rain, The Night of Glass, The Long Winter, The Drowning, The Red Harvest, The Shattering, The Silent Plague, The Falling Star, The Burning Summer, The Great Tremor, The Hungry Tide, The Year without Sun, The Wrath of {}, The Fall of {}, The Curse of {}'
	),
	wonder: [
		'The Hanging Gardens of {}',
		'The Colossus of {}',
		'The Lighthouse of {}',
		'The Great Library of {}',
		'The Thousand Steps',
		'The Singing Tower',
		'The Mirror Palace',
		'The Hall of {}',
		'The Sky Bridge',
		'The Endless Archive'
	],
	building: ['{} Hall', 'House of {}', 'Old {}', '{} Keep', 'The {} Arches', 'Seat of {}'],
	advance: w(
		'Bronze Casting, Writing, Terraced Fields, Irrigation, Glassblowing, Paper, Beekeeping, Mathematics, Astronomy, Herbal Medicine, Theatre, Coinage, Common Law, Windmills, Weaving, Brewing, Music Notation, Printing, Clockwork, Philosophy, Aqueducts, Rune Carving, Weather Magic, Dream Reading'
	),
	war: w(
		'Iron Weapons, Phalanx, Longbows, Heavy Cavalry, Siege Engines, War Drums, Steel Armour, Beast Riding, Battle Magic, Standing Army, Scouting, Fire Arrows'
	),
	ships: w(
		'Shipbuilding, Star Navigation, Deep-Sea Sails, Outriggers, Whale Riding, The Compass, Sea Charts, Longships'
	),
	ordered: [
		'{group} of {place}',
		'The {adjective} {group}',
		'{group} of {of}',
		'The {guild} of {place}',
		'The {adjective} {guild}'
	],
	army: [
		'{troop} of {place}',
		'The {adjective} {troop}',
		'The {host} of {place}',
		"{person}'s {troop}",
		'The {adjective} {host}'
	],
	artifact: [
		"{person}'s {owned}",
		'The {adjective} {thing}',
		'The {thing} of {place}',
		"{person}'s {thing}",
		'The {thing} of {of}'
	]
};

/** German nouns with their gender: m, f, n or p for plural. */
export const DE = {
	/** Stem that takes an ending. */
	adjective: w(
		'silbern, golden, verborgen, zerbrochen, brennend, purpurn, still, ewig, hohl, bleich, eisern, smaragden, wandernd, vergessen, heilig, verschleiert, mondhell, letzt, erst, dornig, grau, geborsten, flüsternd, ungesehen, gefroren, grünend, sturmgeboren, aschfahl'
	),
	group: w(
		'Wächter, Hüter, Herolde, Sucher, Pilger, Schreiber, Jünger, Wanderer, Hirten, Laternen, Masken, Hände, Augen, Stimmen, Töchter, Söhne, Raben, Weber, Schmiede, Verwalter, Fackelträger, Eidgenossen, Lotsen, Gärtner'
	),
	guild: ['f:Gilde', 'm:Bund', 'n:Haus', 'm:Kreis', 'f:Gesellschaft', 'f:Liga', 'm:Pakt'],
	of: w(
		'der Morgenröte, der Asche, der Stille, des Steins, der Gezeiten, der Glut, der Tiefe, des ersten Eides, der langen Nacht, der offenen Straße, der sieben Sterne, des hohlen Hügels, des letzten Lichts, des alten Liedes, der grünen Flamme, des Salzwinds'
	),
	troop: w(
		'Schilde, Speere, Reiter, Klingen, Lanzen, Hunde, Banner, Hämmer, Bögen, Wölfe, Trommeln, Falken, Eber, Äxte, Piken, Habichte'
	),
	host: ['n:Heer', 'f:Legion', 'f:Vorhut', 'f:Garde', 'f:Kriegsschar', 'n:Aufgebot', 'f:Kolonne'],
	thing: [
		'f:Krone',
		'f:Klinge',
		'm:Spiegel',
		'f:Laterne',
		'n:Horn',
		'm:Kelch',
		'm:Ring',
		'n:Buch',
		'm:Schlüssel',
		'f:Maske',
		'n:Banner',
		'm:Speer',
		'f:Harfe',
		'n:Amulett',
		'm:Schild',
		'm:Stab',
		'n:Siegel',
		'f:Glocke',
		'm:Kompass',
		'm:Mantel'
	],
	owned: w('Eid, Träne, Versprechen, Reue, Gabe, Schatten, Stimme, Bürde, Herz, letztes Wort, Nachtwache, Gnade'),
	epithetF: w(
		'die Ungebrochene, die Bleiche, die Wanderin, die Zweimalgeborene, die Stille, die Kühne, die Glutäugige, die Eidbrecherin, die Gnädige, die Graue, die Sterngezeichnete, die Rastlose, die Sturmruferin, die Geduldige, die Laternenträgerin, die Letzte ihres Hauses, die Lachende, die Weitsichtige, die Schlaflose, die Gütige'
	),
	epithetM: w(
		'der Ungebrochene, der Bleiche, der Wanderer, der Zweimalgeborene, der Stille, der Kühne, der Glutäugige, der Eidbrecher, der Gnädige, der Graue, der Sterngezeichnete, der Rastlose, der Sturmrufer, der Geduldige, der Laternenträger, der Letzte seines Hauses, der Lachende, der Weitsichtige, der Schlaflose, der Gütige'
	),
	epithet: w(
		'Schrecken der Riesen, Hand der Schlüssel, Kind der Gezeiten, Stimme des Nordens, Licht der Verlorenen, Auge des Sturms'
	),
	sea: ['{}-See', 'Meer von {}', 'Golf von {}', '{}-Tiefe', 'Bucht von {}'],
	mountains: ['{}-Gebirge', '{}-Gipfel', 'Zähne von {}', '{}-Kamm', 'Berge von {}'],
	forest: ['{}-Wald', 'Wälder von {}', '{}-Forst', 'Hain von {}'],
	desert: ['{}-Wüste', 'Sande von {}', '{}-Öde', 'Dünen von {}'],
	river: ['{}', '{}-Fluss', '{}-Wasser', '{}-Strom'],
	land: ['{}', '{}-Mark', 'Tal von {}', 'Ebenen von {}', '{}-Heide', 'Lande von {}'],
	world: [
		'{}',
		'{}',
		'Das Reich {}',
		'Die sieben Küsten',
		'Die Glutlande',
		'Die unvollendeten Lande',
		'Die versunkene Krone',
		'Die Wiege von {}',
		'Jenseits der Dämmerung'
	],
	disaster: w(
		'Der Schwarze Regen, Die Nacht aus Glas, Der Lange Winter, Das Große Ertrinken, Die Rote Ernte, Das Zerbersten, Die Stille Seuche, Der Fallende Stern, Der Brennende Sommer, Das Große Beben, Die Hungrige Flut, Das Jahr ohne Sonne, Der Zorn von {}, Der Fall von {}, Der Fluch von {}'
	),
	wonder: [
		'Die Hängenden Gärten von {}',
		'Der Koloss von {}',
		'Der Leuchtturm von {}',
		'Die Große Bibliothek von {}',
		'Die Tausend Stufen',
		'Der Singende Turm',
		'Der Spiegelpalast',
		'Die Halle von {}',
		'Die Himmelsbrücke',
		'Das Endlose Archiv'
	],
	building: ['Halle von {}', 'Haus {}', 'Alt-{}', 'Feste {}', 'Die Bögen von {}', 'Sitz von {}'],
	advance: w(
		'Bronzeguss, Schrift, Terrassenfelder, Bewässerung, Glasbläserei, Papier, Imkerei, Mathematik, Sternkunde, Kräuterheilkunde, Theater, Münzwesen, Landrecht, Windmühlen, Webkunst, Braukunst, Notenschrift, Buchdruck, Uhrwerk, Philosophie, Aquädukte, Runenkunst, Wettermagie, Traumdeutung'
	),
	war: w(
		'Eisenwaffen, Phalanx, Langbögen, Schwere Reiterei, Belagerungsmaschinen, Kriegstrommeln, Stahlrüstungen, Bestienreiten, Kampfmagie, Stehendes Heer, Kundschafter, Brandpfeile'
	),
	ships: w('Schiffbau, Sternennavigation, Hochseesegel, Auslegerboote, Walreiten, Der Kompass, Seekarten, Langschiffe'),
	ordered: ['{group} von {place}', 'Die {adj:p} {group}', '{group} {of}', '{guild} von {place}', '{adj:guild}'],
	army: ['{troop} von {place}', 'Die {adj:p} {troop}', '{host} von {place}', '{persons} {troop}', '{adj:host}'],
	artifact: ['{persons} {owned}', '{adj:thing}', '{thing} von {place}', '{persons} {thing}', '{thing} {of}']
};
