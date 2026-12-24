# Rules that are ours

These rules are not in the Dawn of Worlds rulebook. All numbers are starting values: they will be playtested and can be changed per lobby.

## Before the start

1. **Lobby:** the host sets name, map size, generator, rules and whether there is a GM.
2. **Palette:** everyone agrees on what belongs in the world.
3. **Race list:** the GM decides, or the group votes.
4. **Terrains and climates:** which are allowed and what the default is. The GM decides, or the group votes.
5. **Map:** generated and visible to everyone. The host can change the settings and reroll.
6. **Ready check** and start.

All steps also work asynchronously and use the normal rules for skipping absent players.

## Palette

The idea comes from *Microscope* by Ben Robbins. The group makes two lists:

- **Yes:** things that should appear although others might not expect them. "Flying islands."
- **No:** things that should not appear although others might expect them. "No gunpowder."

**Sequence**

1. Players take turns. Each adds one entry to either list, or passes.
2. As soon as someone passes, everyone else gets one last entry.
3. Any entry can be questioned and discussed in its own comments. A disputed entry only stays if everyone agrees in the end (D-60).

**During the game** the palette is always one click away. The No list is binding, the Yes list is an invitation. The app does not judge free text.
Any player can object to an action by pointing to an entry, and the dispute is settled as usual (D-61).
Changes after the start need the GM or everyone's agreement (D-57). Late joiners are shown the palette when they join.

## Race list

Each kind of race has one of three states:

| State | Effect |
|---|---|
| Allowed | Normal cost |
| Costs extra | +50 %, rounded up: 33 / 9 / 23 (D-63) |
| Forbidden | Cannot be chosen |

**Presets** as a starting point. The lists are a draft:

| Preset | Allowed | Costs extra |
|---|---|---|
| Human realms | Humans of different cultures | none |
| Classic high fantasy | Humans, elves, dwarves, halflings, orcs, goblins | Trolls, giants, tree folk, dragons |
| Heroic adventure | As above, plus gnomes and half-bloods | Dragonfolk, fiend-blooded, giantkin, lizardfolk, merfolk |
| Animal folk | Wolf, cat, fox, bear, bird, rabbit and reptile folk | Humans, insect folk, dragons |
| Anything goes | Everything, freely named | none |

- **With a GM**, the GM chooses a preset and adjusts it alone.
- **Without a GM**, the group chooses a preset by vote and then votes on each kind that someone wants to change.
- The same kind can exist several times. Two dwarf peoples are two races with their own civilisations.
- Every race also chooses a [naming style](10-names.md), whatever its kind.
- **Custom races** during the game are a lobby option, off by default. They cost the markup (D-67).
- **Subraces** are named freely, but must derive from a race that exists in the world and whose kind is allowed, costs extra or is custom (D-66).

## Pending actions

An action type can have a **duration** in rounds. At 0 it takes effect immediately.

| Default | Duration |
|---|---|
| Attack on a city, army or order | 1 round |
| Everything else | 0 (instant) |

**Sequence**

1. The player declares the action and pays in full. Target and effect are visible to everyone.
2. It completes at the end of round *declared + duration*, after all turns (D-35).
3. Until then, anyone can use normal powers that affect it: raise a defending army, flood the route, destroy the attacker.
4. Anyone, including the owner, can speed it up. Each payment removes one round (3 points). Attacks stay at 1 round or more (D-36).
5. On completion the app checks again whether the requirements still hold. If not, the action fails and the power is lost (D-37).

The owner cannot cancel, and nobody can pay to hinder directly (D-11). Undo within the same turn still works as long as nobody has rolled dice.

Example: in round 7, Alexi sends an army against Port. The attack is due at the end of round 8. Whether they act first or last,
every other player has a full turn in round 8 to respond.

**If several actions are due together**, they complete in the order they were declared. An army that has been scattered can no longer attack.

## Settings

All settings are fixed when the game starts. Later changes need the GM or, without one, all players, and are recorded in the chronicle (D-57).

| Group | Settings |
|---|---|
| World | Palette, race list, markup, custom races, world naming style, other naming styles |
| Map | Size, area size, price per radius step, allowed terrains and climates, defaults, generator values |
| Ages | Minimum rounds and free-shift rounds per age, years per round, vote majority |
| Power | Dice, starting power, low-power threshold, maximum bonus, saving limit (default none) |
| Turn order | Initiative type, GM first |
| Costs | Every power in every age, surcharges for orders, resurrection, wiping out |
| Limits | Once per target per turn, armies per city per turn, avatar deeds, alignment limits |
| Requirements | Presence for race and city, distance for subraces, surcharge for other gods' avatars, rounds per marching distance |
| Durations | Rounds per action type, cost of speeding up, minimum |
| Battles | Quick or HellMarch, ties, tiredness, bonus limit, HellMarch rounds (0 to 6) |
| House rules | City size, avatar statistics, [terrain and alignment rules](09-terrain.md#optional-rules), later personas and objectives |
| Flow | Turn timer, skipping rules, late joining |

The simple set-up shows only map, players and GM. Every changed value is marked and can be reset to the rulebook value.

## City size

Optional. Switched on automatically with HellMarch battles (D-47).

| Level | Name | Troop budget |
|---|---|---:|
| 1 | Settlement | 12 |
| 2 | Town | 16 |
| 3 | City | 20 |
| 4 | Metropolis | 24 |

- A city is founded at level 1.
- **Growth by itself:** +1 level after 3 rounds without disaster or conquest, up to level 3.
- **Growth by command:** a new option of Command City, +1 level, at most once per city per round. Only this way leads to level 4.
- Every military building (barracks, forge, war academy) adds 2, up to +4.
- Events and catastrophes can cost a level. A conquered city loses one, a ruined city has none.
- One point of budget is one troop figure standing for about ten soldiers.

## Avatars

### Profile

| Field | Content |
|---|---|
| Name and epithet | For example "Kerberos, Warden of the Last Gate". After great deeds the app suggests a new epithet |
| Form | Mortal, undead, giant, dragon, wyrm, serpent, beast, spider, demon, spirit, elemental or own |
| Calling | Fighter, cleric, thief or wizard |
| Tier | Heroic, monstrous or titanic |
| Level | 1 to 10 |
| Strengths, weaknesses | Name, description and when they apply |
| Boons, banes | Temporary effects with an end, for example a blessing or a wound |
| Alignment | Chaotic, neutral or lawful, see [09-terrain.md](09-terrain.md#alignment) |
| Bonds | Race and order (both optional), army, artifacts held |

The effects below are a lobby option. Switched off, the profile is purely descriptive.

An avatar does not need a race. A dragon in a mountain gives its god presence only where it currently is.

### Tiers (D-48)

| Tier | Examples | Starting level | Extra cost | Special |
|---|---|---:|---:|---|
| Heroic | High priest, warlord, archmage | 2 | 0 | Leads armies |
| Monstrous | Dragon, giant, demon prince, great spider | 4 | +3 | One extra strength, two weaknesses required |
| Titanic | Ymir, Fenris, Jörmungandr | 6 | +8 | Two extra strengths, two weaknesses required. One per player at a time. Cannot join an army |

- Every avatar has up to 2 strengths and at least 1 weakness, plus what the tier adds. Each counts for 1 point.
- A strength has a **condition**: against a form or calling, in a terrain or climate, in the attack or defence, or when leading an army.
  The app applies it when the condition is met. Unclear cases are settled like battle bonuses (D-12).
- **Levels:** +1 for a won duel, a battle won as leader, or a great deed: founding a city, creating an artifact, founding an order, creating a race.
  At most +1 per round, up to level 10.
- A slain avatar can be resurrected for 5 points **and** one level. It returns without artifacts it lost.
- Other gods can command an avatar for +10 (D-40).

## Artifacts

Artifacts are created through powers that already exist:

| Way | Condition |
|---|---|
| Command City | The city creates it. It starts in the city |
| Command Avatar | Counts as the avatar's immortal deed for the turn |
| Event | Found, awakened or lost and rediscovered |

| Field | Content |
|---|---|
| Name, kind, story | Weapon, armour, jewel, book, relic or own |
| Place | With an avatar, in a city, held by an order, or hidden in a hex |
| Bonus | +1 under a condition, or a curse as −1 |
| Provenance | Every owner and event, recorded automatically |

- An avatar can carry any number and have **3 equipped** (D-49). Only equipped ones count.
- The winner of a duel or the conqueror of a city can take the artifacts found there.
- An artifact in an unclaimed hex can be taken by an avatar standing there, as a mortal deed.

## Later: god personas and bonus objectives

These get their own design round before M10. The architecture prepares for them in two places:

- **Modifiers** can change any cost, roll or limit, and always show their source.
- **Triggers** react to events in the chronicle, for example "first city founded in a desert".

Questions for later: Do personas have rule effects or only flavour? Are objectives open or secret? What do they give, when nobody can win?
