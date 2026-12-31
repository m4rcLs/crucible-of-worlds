# Decisions

## Decided by you

| ID | Topic | Decision |
|---|---|---|
| D-01 | Play mode | Live and asynchronous in the same lobby |
| D-02 | Identity | The browser remembers the seat, plus a private rejoin link per player. The host can reissue it |
| D-03 | Game master | Optional per lobby. Without a GM, disputes go to a vote |
| D-04 | Languages | English and German, complete at launch. More can be added |
| D-05 | Area size | Set per lobby: 1, 3 or 7 hexes |
| D-06 | Rules | Every cost, limit and requirement can be set before the start. Defaults follow the rulebook |
| D-07 | Default terrain and climate | Defined at the start by the GM |
| D-08 | Turn order | Separate 2d6 initiative each round, highest to lowest, ties rerolled |
| D-09 | Pending actions | Any action type can have a duration in rounds. Until it completes, everyone can act on it |
| D-10 | Durations | Preset per action type in the lobby settings |
| D-11 | Influence on pending actions | Normal powers, plus paying to speed them up. No paid hindering and no cancelling by the owner |
| D-12 | Battle bonuses | App suggests, players adjust, GM or vote settles |
| D-13 | Mass combat | Optional HellMarch mode: loose battles first, tactical map later |
| D-14 | Army make-up | Troop budget with types unlocked by technologies. The budget also depends on city size and buildings |
| D-15 | Avatars | Customisable: type, epithet, strengths, weaknesses, level, artifacts. They can be monstrous |
| D-16 | Duels | Opposed 3d6 plus level, strengths, weaknesses, boons, banes, army support and equipped artifacts |
| D-17 | Artifacts | Created through existing powers (Command City, Command Avatar, Event). Avatars can create and hold them |
| D-18 | Landscape alignment | Costs the same as for a city |
| D-19 | Battle result | Defender wins ties. The loser is scattered. The winner may pay the creation cost to destroy it |
| D-20 | End of game | Same vote as for the other ages, can be reopened. Round limits configurable per age |
| D-21 | Starting map | Random generator, templates or import. No editing by hand, only changing settings and rerolling |
| D-22 | Map style | Clean modern and fantasy atlas, both at launch (changed, see D-73) |
| D-23 | Size | Up to 8 players and about 2,500 hexes |
| D-24 | Devices | Full play on desktop and tablet, basic functions on phones |
| D-25 | Audience | Open to the public |
| D-26 | Hosting | SQLite, podman-compose, nginx, on your VM |
| D-27 | Exports | Map image, chronicle, world file, read-only link |
| D-28 | Notifications | Browser push and Discord webhook |
| D-29 | Absent players | Host, GM or majority can skip. Optional turn timer |
| D-30 | Retention | Deleted after 12 months without activity, with notice. Never-started lobbies after 30 days |
| D-31 | Undo | Freely within your own turn until dice are rolled. Older actions through GM or vote |
| D-32 | Late joining | From the next round with the average power of the current players. Lobby can be locked |
| D-33 | Communication | Lobby chat and comments on history entries. The host can mute |
| D-34 | House rules | God personas and bonus objectives follow after the core game |

### Second round: open points settled

| ID | Topic | Decision |
|---|---|---|
| D-35 | Completion of pending actions | At the end of round *declared + duration*, so everyone gets a full turn to respond |
| D-36 | Speeding up | 3 points per round removed. Attacks never drop below 1 round |
| D-37 | Failed pending actions | The power is lost, and the chronicle records why |
| D-38 | Marching | Any plausible distance. Optional setting: 1 extra round per X hexes. The app points out how many years a round lasts |
| D-39 | Undefended city | Falls without a roll. The attacker occupies or ruins it. Complete destruction costs extra |
| D-40 | Avatars of other gods | Can be commanded for +10. Configurable |
| D-41 | Unusual races | Settled by a race list before the start instead of by a flat rule |
| D-42 | Third Age | 5 years per round, configurable |
| D-43 | GM | Always also plays a god |
| D-44 | Terrain and climate without a GM | Group vote |
| D-45 | Tied votes | GM decides, otherwise a coin flip visible to everyone |
| D-46 | Default area | Small 3, medium 3, large 7. This is only the default: players can pay for a larger radius |
| D-47 | City size | 4 levels. Growth by itself every 3 rounds up to level 3, and through Command City |
| D-48 | Avatar tiers and levels | Heroic, monstrous (+3), titanic (+8). Levels through victories and great deeds. Resurrection costs power and one level |
| D-49 | Artifacts | Up to 3 equipped, each +1 or −1 |
| D-50 | Duel result | From a margin of 3 the winner decides: spare, wound or slay |
| D-51 | HellMarch armies | Maximum share per troop type. Battle length 0 to 6 rounds, default 6. 0 means the app resolves the battle at once |
| D-52 | Rulebook authors | Credits only, no request for consent |
| D-53 | Release 1.0 | Includes avatars with statistics, artifact bonuses, duels and city size |
| D-54 | Address and web server | `worlds.m4rcls.de`, behind the nginx that already runs on the VM |
| D-55 | Name | Crucible of Worlds |
| D-56 | Source code | GitHub, private until launch, AGPL-3.0 |
| D-57 | Changing settings later | GM, or all players without a GM. Recorded in the chronicle |
| D-58 | Scattered army | Reformed with Command City or Command Race at half the cost |
| D-59 | Palette | Every game starts with a palette phase as in Microscope: take turns adding or banning, one last entry each after the first pass |
| D-60 | Palette disputes | Discuss. A disputed entry only stays if everyone agrees |
| D-61 | Palette in the game | Always visible, and usable as a reason for an objection. Forbidden races are blocked automatically |
| D-62 | Larger radius | Steps 1, 3, 7, 19 hexes. The price doubles per step above the default |
| D-63 | Race markup | +50 %, rounded up. Configurable |
| D-64 | Who sets the race list | The GM alone. Without a GM, the group votes on allowed, costs extra or forbidden |
| D-65 | Race presets | Neutral names without protected terms |
| D-66 | Subraces | Freely named, but the parent must be an existing race of an allowed or custom kind |
| D-67 | Custom races during the game | Lobby option, off by default, with the race markup |
| D-68 | HellMarch on the site | Only implemented, never shown as rules. Players see orders, odds and results in simple words |

### Third round: terrain, climate and alignment

Details in [09-terrain.md](09-terrain.md).

| ID | Topic | Decision |
|---|---|---|
| D-69 | Terrain | 26 terrains, exactly one per hex, each with its own unmistakable tile |
| D-70 | Climate | 8 climates, exactly one per hex, as an effect over the tile. Neighbouring hexes with the same climate form one zone |
| D-71 | Corruption | 3 visible levels in each direction as an effect. The value itself has no limit |
| D-72 | Forbidding | GM, or a vote without a GM. Applies to actions and to the generated map |
| D-73 | Look of the tiles | Continuous ink landscape close to the rulebook maps, drawn by us. Clean and atlas look both at launch |
| D-74 | Alignment | Chaotic, neutral, lawful replace good and evil. From +2 lawful, from −2 chaotic, neutral in between |
| D-75 | Who has an alignment | Land, races, cities, armies, orders and avatars. Inherited, changed by powers, and suggested after deeds |
| D-76 | Effects | Basic logic always on, further rules individually switchable |
| D-77 | Effects | Climate, corruption and purified land are animated in the browser. Players can reduce or stop the animation |
| D-78 | Naming | Three suggestions at every name, always freely editable. Each race has a naming style |
| D-79 | Source of the names | Our own tables, with *The Nomicon* only as inspiration for the idea |
| D-80 | Other naming styles | Lobby option, on by default without a GM. When on, every name can use any style |
| D-81 | Number of styles | 24 at launch: 17 inspired by real languages, 7 fantasy |

### Fourth round: god personas and bonus objectives

Details in [11-personas-objectives.md](11-personas-objectives.md), rules in [table-rules.md](../table-rules.md).

| ID | Topic | Decision |
|---|---|---|
| D-82 | Persona | A secret goal and a short character. No abilities |
| D-83 | Drawing gods | Draw two, keep one |
| D-84 | Reward of a god | Up to 10 power at the end of an age |
| D-85 | Third Age | Instead of power, one to three sentences of the epilogue |
| D-86 | Objectives | Three lie open for everyone. At the table with a deck of cards |
| D-87 | Reward of an objective | 2 to 6 power, depending on the card |
| D-88 | Table rules | In English for now |
| D-89 | In the app | Two separate options of a world, off by default. Built without a trial round first |

## Public statistics

| ID | Topic | Decision |
|---|---|---|
| D-90 | Access | A public page, no admin access |
| D-91 | Deleted worlds | Count only in the total sums, which never shrink. All other numbers cover existing worlds only |
| D-92 | Practice worlds | Never count |

## Fonts

| ID | Topic | Decision |
|---|---|---|
| D-93 | Typeface | Alegreya for headings, stories and map names, Alegreya Sans for everything else. Served by our own server |

## At the table

| ID | Topic | Decision |
|---|---|---|
| D-94 | Cards for gods and objectives | One ordinary deck of 52 cards and 3d6. A page to print instead of our own cards |

## Next features

Design: [12-next-features.md](12-next-features.md)

| ID | Topic | Decision |
|---|---|---|
| D-95 | Images for peoples, cities, orders, avatars | Upload only. Without a picture, the symbol stays |
| D-96 | NPC gods | Full players with a seat, dice and power of their own |
| D-97 | Director | A storyteller in the manner of RimWorld. It announces an event, the gods can answer, then it happens |
| D-98 | A thousand years later | The app suggests what became of everything, the group adjusts it |
| D-99 | App at the table | The game is played on paper. The app helps and makes it easy to record dice and actions for the chronicle |
| D-100 | Order | The smaller wishes first, then companion for the table, book, exports for Foundry VTT and Obsidian |
| D-101 | Notice before the first upload | Every player confirms the rules for pictures once per world |
| D-102 | Foundry VTT | Version 14, the newest, tried out on your own server |
| D-103 | Imprint | Public site with a c/o address, § 18 (1) MStV; imprint and privacy notice are not listed by search engines |
| D-104 | Map size | Follows the number of players, about 150 hexes each, unless the group chooses a size. A game master does not count. While the group looks at the map in the last step it only grows, and it is fixed once the world begins |
| D-105 | Mentions on Discord | Voluntary. The ID is stored encrypted, only its last digits are shown, and it is deleted when the player removes it, leaves or is forgotten. A message can ping only this one player |
| D-106 | Everyone at once | Optional, chosen before the beginning and then fixed. Limits per turn count for each player. Undoing works until someone else does something, because it takes back everything after it; from then on it needs an objection. There is no order of turns, and the time limit is the same for all. Everyone who asked for it is told when a round begins |
| D-107 | Whole peoples | Optional. Cities and orders move along for 1 power each, at most 3, whoever they belong to. What this player has already moved in the same turn stays out and costs nothing |
| D-108 | NPC gods | Up to three, at most eight gods in all. They follow a set of rules and chance, not a language model, never vote and are never waited for. *Gentle* also rules out corrupting what people have created |
| D-109 | Taking back NPC gods | The host or the game master decides alone while only NPC gods have acted since and the round has not ended. After that it is an objection like any other |
| D-110 | Three storytellers | *Chronicler*, *Gardener*, *Gambler*, off by default. The group can change or switch it off by vote during the game |
| D-111 | Answers to an omen | Possible until the last god has finished the turn, also outside the own turn. Shares that were not enough come back, and so does the price for using an event that does not happen. They count as power a god still has, so they bring no low-power bonus |
| D-112 | What nobody has made | A new people or a fallen star belongs to the god who has made the least so far, because every people and every city needs a god who can lead and defend it |
| D-113 | Nobody twice in a row | A bad event never strikes the same people or the same god as the bad event before it. This also limits where it can be redirected. In a world for one person only the people counts |
| D-114 | Descendants | They cost 2 power less, which can be changed in the settings, and never the markup. They may appear even if their kind is not on the list, because they were here before. Every old people can be taken up once |
| D-115 | Hidden artifacts | The map shows a rumour. The artifact lies within two hexes of it, and only the server knows where. An avatar who moves, or a new city, searches its own hex and all hexes beside it. A search cannot be undone. The god who finds it owns it |
| D-116 | Players of the old world | The new world keeps its own copy of the old chronicle, without the names of players. The old gods are called after their symbols. So the copy can stay when the old world is deleted |
| D-117 | Link between both worlds | Players of either world can read the other one if the host of the old world has linked them. Read-only visitors cannot pass from one to the other |
| D-118 | Companion: who records | Only whoever leads the world. Other devices read, tell stories and add photos. Players without a device have a seat of their own, which a phone can take over later |
| D-119 | Companion: rules | The app never refuses an action because of a rule. It shows what is missing, and the group decides. Power can fall below zero |
| D-120 | Companion: corrections | The entry stays in the history as it was, and a later event says what is different. Readers only see the corrected entry |
| D-121 | Companion: secret gods | The app never learns who is which god before the end of an age. It only keeps the tally sheet |
| D-122 | Companion: photos of the map | One for each age, larger than other pictures (2,048 pixels, 1.5 MB). Every player of the world can add or change it. The same notice applies as for all pictures (D-101) |
| D-123 | Where pictures are stored | Once, as files beside the database, instead of in every backup. A file no world uses any more stays for 14 days, so that every backup can still be restored completely |
| D-124 | Limits for storage | 15 MB of pictures per world, besides the 100 pictures. No new pictures when less than 2 GB are free on the disk. Playing goes on |
| D-125 | Cleaning up after an update | Only images of this game are removed. The version before stays, so that going back needs no build |

Filled in by me, tell me if something is wrong: with 6 to 8 players everyone draws one god, because there are ten per age.
An ordinary deck of playing cards replaces printed cards. The objective row always holds at least one simple objective. At most one objective per turn.

## Details filled in while updating

Small consequences of your answers. Tell me if one of them is wrong.

- Order before the start: palette, race list, terrains and climates, map, ready check.
- Races start at −1, 0 or +1 as in the rulebook and are therefore always neutral at first.
- Changing the alignment of an avatar, order or army costs the same as for a city, because the rulebook has no price for it.
- All optional terrain and alignment rules are off by default.
- An imported world may contain forbidden terrains. Players just cannot create more of them.
- The larger radius applies to every power that works on an area, including Catastrophe and settling territory.
- Great deeds that raise an avatar's level: founding a city, creating an artifact, founding an order, creating a race.
  Victories and deeds together give at most one level per round.
- Resurrection costs the rulebook's 5 points plus one level.
- After a duel won by 3 or more, the winner may take one artifact, or all of them if the loser is slain.
- "Anything goes" allows custom races without markup, because there is no list.
- When creating a race, every naming style can be chosen, even if the option for other styles is off.
- The option only limits suggestions, never what someone types. The GM can always use all styles.
- Things without a race use a world style from the set-up. Default: mixed.
- Descriptive names such as "Wardens of Skarnvik" are suggested in the language of the lobby.

## Rights

This is an assessment for planning, not legal advice.

- **Dawn of Worlds** may be distributed free of charge, but only complete and unmodified. All other rights are reserved.
- **HellMarch** allows copying for personal use only.
- **The Nomicon** (2025) reserves all rights. Its tables are therefore not used, see [10-names.md](10-names.md).
- Game mechanics as such are generally not protected by copyright, but the wording, artwork and layout are.

Rules for the project:

1. All texts, tooltips and glossary entries are written by us, in both languages.
2. No text, tables, artwork or PDF from these books goes into the repository or onto the site.
3. HellMarch rules are not explained anywhere on the site. Working notes on them stay in `docs/private/`, which Git ignores.
4. A credits page names Dawn of Worlds, HellMarch, Microscope and The Nomicon with their authors, and states that the project is independent.

**Accepted risk (D-52):** the authors are not asked. If one of them objects after launch, HellMarch can be switched off as a module.
The names of the works appear only in the credits, not in the name of the game or in advertising.

Examples such as Smaug or Sauron are fine as inspiration, but we ship no presets with names from Tolkien's works.
Figures from mythology (Ymir, Fenris, Kerberos, Jörmungandr) can be used. Players can name their own creations freely.
