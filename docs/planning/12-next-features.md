# Next features

Design for milestones M12 to M18. **Status:** approved on 24 December 2026, being built in this order. M12 to M16 are finished.

What you decided is marked with its number from [01-decisions.md](01-decisions.md). Everything marked **proposal** is my suggestion and easy to change now.

## Order

| Milestone | Content | Why at this place |
|---|---|---|
| M12 | While you were away, story questions, web of peoples, images, time-lapse | Independent of each other, useful in every game |
| M13 | NPC gods | Changes how rounds and turns run |
| M14 | The Director | Uses the way M13 lets the server act by itself |
| M15 | A thousand years later | Nice to have, and the last of the smaller wishes |
| M16 | At the table: the app as a companion | First of the big ones |
| M17 | The world as a book | Uses images and the web of peoples from M12, and also works for games from M16 |
| M18 | Export for Foundry VTT and Obsidian | Uses the texts and pictures of the book |

The tactical map (M11) comes after these.

## M12: small additions

### While you were away

Whoever comes back to a world sees a short card before their turn: what happened since their last visit, most important first.

- Order (proposal): things done to your own creations, then votes and wars, then new peoples, cities and avatars, then everything else as a number.
- At most seven lines, each with "Show on map". Below them a link to the chronicle at the right place.
- It appears after at least half an hour of absence, if somebody else did something, and never twice for the same events.
- The server remembers the last event a seat has seen, so it works on another device too. This is noted in the privacy notice.

### Story questions

After some actions the app asks one optional question, for example: "Who still sings about this?" The answer becomes the story of the chronicle entry.

- 70 questions of our own in both languages, matched to action and situation: founding, war, death, catastrophe, artifact, alliance and more.
- At most one per round about your own deeds and one about what others did to your creations, never the same one twice in a world, and one click puts it away. Each player can switch them off.

### Web of peoples

A picture of how the world hangs together, as a new tab in the world book.

- Peoples are the nodes, larger with more cities. Lines show descent, alliance and war. Orders stand beside their people.
- Lines differ in pattern as well as colour. A list with the same content stands below it, for screen readers and small phones.
- It follows the time slider: go back an age and see who was allied then.

### Images

Players upload pictures for peoples, cities, orders and avatars (D-95). Without one, today's symbol stays.

| Topic | Proposal |
|---|---|
| Who | Whoever created the thing, and the lead. The lead can also remove any picture and switch uploads off |
| Format | JPEG, PNG or WebP. The browser crops it to a square and shrinks it to 1024 pixels before sending |
| Hidden data | Is lost when the browser redraws the picture. The server also rejects files that still contain any, such as the place where a photo was taken |
| Limits | 400 KB per picture, 100 pictures and 15 MB per world, a limit per address (D-124) |
| Storage | As files beside the database, each only once (D-123). No longer reachable as soon as it is removed or the world is deleted |
| Access | Members of the world and holders of the read-only link, nobody else |
| Notice | Shown before the first upload, see below (D-101) |
| Reports | The existing report function also covers pictures |

**Notice before the first upload (D-101).** Every player confirms it once per world, and the server refuses pictures without it:

- Upload only pictures you made yourself or may use. Pictures found on the internet usually belong to somebody.
- No photos of people who have not agreed, and nothing illegal, hateful or sexual.
- Everyone in this world sees the picture, and so does everyone who has the read-only link.
- The lead and the operator may remove pictures. Everyone can report one.

The server stores who confirmed which version of the notice, and when. The notice makes the rules clear, but it does not take all responsibility
from the operator: once a report comes in, the picture has to be looked at and removed if necessary. That worlds are private keeps the risk small.
This is an assessment for planning, not legal advice.

On the map, an avatar with a picture becomes a round token with its owner's colour as a ring. Cities, orders and peoples show theirs from a
certain zoom level, so that the map stays readable. Every player can switch pictures on the map off.

Every picture in the lists and on the pages of the world book opens large with a click.

The JSON export contains the pictures, and the notes on privacy and terms are extended.

### Time-lapse

"Save as video" next to the time slider: the world grows from bare land to the last age.

- 15, 30 or 60 seconds, in 16:9 or upright for phones, with title, year and the most important event of every stretch. Long games skip rounds.
- The browser records it, nothing is sent to the server. The file is MP4 or WebM, whichever the browser can write.
- Where a browser cannot record, the button says so and offers the pictures of the three ages instead.

## M13: NPC gods

A full player without a person behind it (D-96): own seat, own colour, own dice, own creations, same costs and limits.

| Topic | Proposal |
|---|---|
| Number | Up to three. Together with people at most eight, and at least one person |
| Adding | In the set-up, or later by the lead. An abandoned seat can be handed to an NPC god |
| Pace | Its turn plays by itself, action by action, so that everyone can follow |
| Votes | It never votes and is never waited for. It rests in a world that everyone has left |
| Coming back | A player who returns to a seat that was handed over gets it back, with everything the NPC god has added |
| Secret gods, objectives | It takes part if the option is on |
| Undo | What it has done can only be taken back by the lead or a vote. The lead decides alone as long as only NPC gods have acted since and the round has not ended |

**Temperament.** One per NPC god, chosen or drawn:

| | Likes to | Rarely |
|---|---|---|
| Shaper | Raise mountains, lay rivers, change the weather | Commands peoples |
| Mother | Create peoples, found cities, make peace | Destroys |
| Smith | Advances, wonders, artifacts | Shapes land |
| Tempter | Corrupt, split orders, whisper to foreign peoples | Fights openly |
| Warlord | Raise armies, conquer, create heroes | Purifies |
| Trickster | Whatever nobody expects, with more dice than the others | Repeats itself |

**How it decides.** It lists the actions that are possible and affordable, weighs them by temperament, age and what is close to its own creations,
and lets the dice choose among the best. It keeps power back when a larger plan is worth it. This is a set of rules, not a language model.
It names things with the naming styles and gives its reasons in short sentences written by us.

**Harshness**, per world: *gentle* never attacks or corrupts creations of people, *normal* attacks only after a declared war but may corrupt, *merciless* whatever the rules allow.
NPC gods fight each other under the same rule as *normal*, even when they are gentle to people.

**How it is built.** `src/lib/npc/` lists ideas, weighs them and returns one ordinary command. Only the server thinks (`src/lib/server/npc.ts`),
one deed about every 2.6 seconds while somebody watches (`NPC_PACE`), and quickly when nobody does. Its thoughts are not stored: replaying a
world needs only the events. A reason is stored as a key, so every reader sees it in their own language. After a restart the turn goes on within
about a minute.

**Simulation.** `SIM=1000 SIM_OUT=/tmp/npc pnpm exec vitest run src/lib/npc/simulation.test.ts` plays whole worlds with five different sets of optional rules and
writes the numbers per temperament into text files.

Result of 1,000 worlds each with *normal* and *merciless* harshness, three NPC gods, six rounds per age: no world ended without a people. Per world
and god, at *normal*:

| | Power spent | Peoples | Cities | Orders | Artifacts | Attacks |
|---|---|---|---|---|---|---|
| Shaper | 174 | 2.1 | 4.8 | 3.4 | 1.9 | 1.1 |
| Mother | 174 | 2.8 | 7.1 | 3.4 | 1.4 | 0.1 |
| Smith | 177 | 2.2 | 4.5 | 2.5 | 2.8 | 1.8 |
| Tempter | 175 | 2.2 | 3.8 | 5.6 | 1.8 | 1.3 |
| Warlord | 175 | 2.3 | 6.1 | 3.0 | 0.6 | 7.6 |
| Trickster | 171 | 2.3 | 5.2 | 4.4 | 1.7 | 2.8 |

*Gentle* differs only in how NPC gods treat people, who do not act in these worlds. That is covered by tests of its own.

## M14: The Director

A storyteller that watches the world and answers with events. It has no seat and no power. The idea follows the storytellers of *RimWorld*:

| Idea there | Here |
|---|---|
| Storytellers with different personalities | Three to choose from, see below |
| Phases of threat and calm | **Tension** of the world, measured from wars, losses and catastrophes of the last rounds |
| Fewer threats after heavy losses | Mercy after disasters, and nobody is hit twice in a row |
| Newcomers are likelier in small colonies | New peoples in empty worlds, conflict and migration in full ones |
| A quiet start | Nothing in the first two rounds of an age |
| A threat is certain after a long silence | After three quiet rounds something happens |
| Events that work together | Drought leads to migration, migration to a quarrel over land |

**Announce, then act (D-97).** An event is announced at the start of a round and happens at its end. Until then, every god can answer for power:

| Answer | Effect | Cost |
|---|---|---|
| Prevent | It does not happen. Several gods can share the cost | 3, 4 or 6, by weight |
| Redirect | It strikes a neighbouring place. Once per event | 2, 3 or 4, by weight |
| Use | It happens, and something of yours comes out of it: a hero, an order, an artifact. One god per event | Artifact 2, order 3, hero 4 |

**Personalities:** the *Chronicler* builds waves that rise from age to age, the *Gardener* leaves long quiet and gives more than it takes,
the *Gambler* knows no rhythm.

About 30 events in both languages, a third of them good. They change the world only through effects the rules already have. The Director works
with or without NPC gods, and in a world for one person. It is off by default.

**The events.** Weight 1 to 3 decides the price.

| | Events |
|---|---|
| Bad (18) | Drought, winter, storm, flood, fire, eruption, earthquake, blight, plague, famine, quarrel over land, rift between allies, uprising, oblivion, temptation, theft, mutiny, curse |
| Good (11) | Spring, mild years, light, new island, fallen star, newcomers, harvest, truce, ruin settled again, discovery, favour |
| Neither (1) | Migration |

**How it is built.** `src/lib/engine/director.ts` decides and takes answers, `fates.ts` holds the events, `src/lib/content/omen.ts` their words.
Details of the rules: [02-rules.md](02-rules.md#the-director) and D-110 to D-113. NPC gods answer by temperament: a Mother usually prevents what
concerns her, a Trickster likes to pass it on.

**Simulation.** `SIM=1000 SIM_OUT=/tmp/director pnpm exec vitest run src/lib/npc/director.simulation.test.ts` plays whole worlds with one to three NPC gods,
four sets of optional rules and six to nine rounds per age. `SIM_PART=1/2` plays only the first half, so that several can run side by side.

Result of 1,000 worlds each. No world ended without a people. Per world:

| | Without | Chronicler | Gardener | Gambler |
|---|---|---|---|---|
| Announced | | 7.6 | 5.2 | 9.1 |
| Of these bad, good, neither | | 5.0, 2.2, 0.3 | 1.6, 3.2, 0.4 | 5.1, 3.6, 0.5 |
| Heavy ones (weight 3) | | 0.4 | 0 | 0.7 |
| Happened | | 6.0 | 4.7 | 7.5 |
| Prevented | | 1.5 | 0.4 | 1.5 |
| Redirected | | 0.6 | 0.4 | 0.7 |
| Used by a god | | 3.3 | 2.4 | 4.1 |
| Peoples at the end | 5.7 | 5.7 | 5.9 | 5.8 |
| Cities at the end | 13.7 | 13.5 | 13.7 | 13.5 |

Every temperament spends between 9.4 and 9.8 power per round, with and without a Director, so none gets ahead. Heavy events of the Chronicler become
more frequent from age to age. NPC gods leave no ruins behind, so "ruin settled again" never came up here. It has a test of its own, like every event.

**Numbers** of M13 and M14 are simulated before they are set: 1,000 games per case, no temperament far ahead, no world without peoples at the end.

## M15: A thousand years later

A new world starts on the map of an old one, with its history as legend.

- The app rolls a fate for every people, city, order, avatar and artifact, and the group can change or roll again each of them in the set-up (D-98).
- Cities become ruins or remain under a worn-down name. Heroes become saints, monsters or are forgotten. Artifacts lie hidden somewhere.
- Peoples leave descendants, who can be created for less power (proposal: 2 less). Coasts, forests and rivers change a little.
- The old chronicle stays readable as "The time before". The two worlds are linked, and both can be opened.
- It works with a world of your own and with a JSON export.

**As built**

| What | Can become |
|---|---|
| People | Has descendants, forgotten. At least one people always has descendants |
| City | Still stands, ruin, forgotten. The larger the city, the more likely it still stands |
| Order | Endures, forgotten |
| Avatar | Saint, monster, forgotten. Lawful avatars tend to be saints, chaotic ones and demons monsters |
| Artifact | Lies hidden, lost for ever |

- The new world starts from the page of the old one, or in the first step of the set-up. The review is part of the step "Map". Everyone sees it, the host or the game master changes it, as with every map.
- The land can stay as it was, change a little or change a lot. Water never takes a place where a city stood.
- Old towns, ruins, houses of orders, shrines and lairs are landmarks without an effect of their own. Whoever founds a city there gets the old name as a suggestion.
- Details of the rules: [02-rules.md](02-rules.md#a-thousand-years-later) and D-114 to D-117.

## M16: At the table

You play on paper with a drawn map and real dice. The app helps, and records dice and actions for the chronicle (D-99).
It is a kind of world of its own, "Companion", chosen on the home page.

**On the shared screen**, one device for all, readable from two metres away:

- Whose turn it is, age, round and year, power of every player.
- Three large buttons: **Dice**, **Action**, **End turn**.
- Open objectives and the tally sheet of the gods. The gods themselves stay secret on the paper cards.

**Recording quickly.** The aim is an action in under ten seconds:

| Step | How |
|---|---|
| Dice | Tap the eyes of the real dice, or let the app roll. Power, bonus and order are worked out |
| Action | Tap the power, then a name. Cost and balance are filled in, and prices follow the age |
| More, if wanted | Place in words, who is concerned, a story. Everything can be added later |
| Speaking | The keyboard's own dictation works in every text field. The app itself records nothing |
| Correcting | Undo, or change any entry afterwards |

- Things that exist are offered for choosing: "Command people" lists the peoples of the world.
- The app reminds but does not forbid: if power is short, it says so, and the group decides.
- A photo of the drawn map can be added in every age, with the rules for images above.
- Phones can join by link to read along and add stories. This is not needed.
- Chronicle, lore pages, web of peoples, book and exports work as in every other world. Only what needs the hexmap is missing.
- NPC gods and the Director roll on short tables, in the app and on the [page to print](11-personas-objectives.md#at-the-table).

**As built**

| Part | How it works |
|---|---|
| Beginning | "At the table, on paper" on the home page. One step of set-up: who sits at the table, NPC gods, and whether to use gods, objectives and the table of events |
| Recording | Whoever leads the world records for everyone. Undo takes back up to 50 steps, one after the other, dice included |
| Dice | Two for power and two for the order. A tie asks for another roll. What stays empty, the app rolls |
| Actions | All 21 powers with the price of the age. Power can fall below zero if the group agrees |
| Without a price | Battle, an end (ruin, death, new masters, gone), an artifact that changes hands, or any sentence |
| Corrections | Player, price, name, place and story of an entry, or take it out. Something that is still needed cannot be taken out |
| Ages | The group ends an age between two rounds. Everyone then says which god they were, and the app works out the reward |
| Phones | Take over the seat of somebody at the table, or join as a new player. They read, tell stories and add photos |
| Map | One photo for each age, whole and up to 2,048 pixels wide |

- NPC gods: two dice and one table for each temperament. What is impossible or too expensive is passed over. At most three actions per turn.
- Events: from the second round of an age, 8 or more on two dice, 6 or more after a quiet round. A second roll says what happens.
- The app cannot see the drawn map. So there is no territory, no time slider and no picture of the map to save, and no "a thousand years later".
- Decisions: D-118 to D-122.

## M17: The world as a book

A designed book to print or save as PDF, made with the browser's print function like the page `/table`.

| Part | Content |
|---|---|
| Cover | Name, map, years, the gods who took part |
| The land | Map on a double page, names of regions, legend |
| Three ages | The chronicle as text by round, with stories set as quotations and a map of the world at the end of each age |
| Peoples | One section each: picture, origin, cities, orders, customs, relations |
| Heroes and treasures | Avatars with their deeds, artifacts with their journey |
| The web | Alliances, wars and descent |
| Epilogue | The last words of the gods |
| Index | Names with page references as far as browsers can do that, otherwise by chapter |

Before printing you choose the parts, the size (A4 or A5) and whether small events appear. Language as shown. Also available through the read-only link.

## M18: Exports

### Obsidian

A ZIP file with one note per people, city, order, avatar, artifact, place and round. Notes link to each other, carry their data as properties,
and contain pictures and map. Works in every program that reads Markdown.

### Foundry VTT

A ZIP file with the map without labels, hexes that fit Foundry's grid, journal entries for all lore pages, map pins for cities and places,
and avatars as pictures for tokens.

The target is Foundry 14 (D-102). You try the import on your own server, because it needs your login.

What the research showed (December 2026):

- **Form:** a small module with one *Adventure* pack. Its importer keeps the identifiers, so pins stay linked to their journal pages, and a
  second import updates the same things. "Import Data" for single documents breaks these links.
- **Grid:** `grid.size` is the distance between two parallel sides, so size = radius × √3. The map is drawn so that this is a whole number.
  Which of the four hex types fits depends on whether the corner of the map shows a whole or half a hex.
- **Pins:** x and y are the centre of the icon. Without padding they equal the pixels of the picture.
- **Avatars:** actors only survive in a pack that names a game system. We therefore ship avatars as pictures.
- **Identifiers:** exactly 16 letters and digits, always the same for the same thing.
- **Still to check in version 14:** the background picture moved from the scene into its levels, and packs are LevelDB folders. Before
  building, find out whether a pack can be written without LevelDB, for example by a small script inside the module.

## Tasks

| Task | Size |
|---|---|
| ✅ T-1300 Player list in the game header on narrow phones | S |
| ✅ T-1301 While you were away | S |
| ✅ T-1302 Story questions, 70 texts in two languages | M |
| ✅ T-1303 Web of peoples | M |
| ✅ T-1304 Images: upload, checks, storage, removal, privacy | L |
| ✅ T-1305 Images as tokens on the map and in lists | M |
| ✅ T-1306 Time-lapse as video | M |
| ✅ T-1401 Turns played by the server, seats without a person | M |
| ✅ T-1402 Weighing and choosing actions, six temperaments | L |
| ✅ T-1403 Set-up, handing over a seat, sentences in two languages | M |
| ✅ T-1404 Simulation and balance | M |
| ✅ T-1501 Tension, personalities, choice of events | M |
| ✅ T-1502 30 events with effects and texts | L |
| ✅ T-1503 Announcing, preventing, redirecting, using | L |
| ✅ T-1504 Simulation and balance | M |
| ✅ T-1601 Fates, changed land, reviewing in the set-up | L |
| ✅ T-1602 The time before: old chronicle and link between worlds | M |
| ✅ T-1701 Companion world without a hexmap | L |
| ✅ T-1702 Shared screen: dice, action, turn | L |
| ✅ T-1703 Tally sheet, objectives, photos of the map | M |
| ✅ T-1704 Tables for NPC gods and Director, also to print | M |
| T-1801 Book: layout, maps by age, chapters | L |
| T-1802 Choice of parts, A4 and A5, read-only link | M |
| T-1901 Obsidian | M |
| T-1902 Foundry VTT | L |

Every milestone also gets its tests, both languages, help texts, and a check for accessibility and phones.

## To check

1. **Uploads are the one legally delicate part.** Pictures from strangers on your server mean that you must react to reports. Uploads could
   therefore be switched off for the whole site in `deploy/.env`. Have the notes on privacy and terms checked before launch.
2. **NPC gods and Director are new rules of our own.** Their numbers come from simulations, not from games with people.
