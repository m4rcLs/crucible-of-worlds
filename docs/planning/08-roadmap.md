# Roadmap

Size: **S** small, **M** medium, **L** large. These compare tasks with each other and are not time estimates.
Every milestone ends with something that can be tried out.

```mermaid
flowchart LR
  M0[M0 Foundation] --> M1[M1 Engine] --> M4[M4 Powers]
  M0 --> M2[M2 Lobby] --> M3[M3 Set-up and map] --> M4
  M1 --> M3
  M4 --> M5[M5 Conflict] --> M6[M6 Help and lore] --> M7[M7 Avatars] --> M8[M8 Launch 1.0]
  M8 --> M9[M9 HellMarch] --> M11[M11 Tactical map]
  M8 --> M10[M10 House rules]
```

## Before the start

- [x] Choose the name: Crucible of Worlds (D-55)
- [ ] Create the private GitHub repository
- [ ] Point `worlds.m4rcls.de` to the VM
- [ ] Approve this plan

## M0: Foundation

**Result:** an empty bilingual page runs at `worlds.m4rcls.de`.

- [ ] T-001 Set up SvelteKit, TypeScript, linting, formatting, Git and AGPL-3.0 licence **S**
- [ ] T-002 Vitest and Playwright, automatic checks on every change **S**
- [ ] T-003 Paraglide with English and German, language switch **S**
- [ ] T-004 Tailwind, Bits UI, basic colours and fonts, light and dark **M**
- [ ] T-005 SQLite with Drizzle, migrations at start-up **S**
- [ ] T-006 Container image, compose file, site configuration for the existing nginx **S**
- [ ] T-007 Nightly backup, tested restore, health endpoint **S**

## M1: Rules engine

**Result:** a whole game can be played in tests, without an interface.

- [ ] T-101 `decide`, `evolve`, `explain`, event types with versions **M**
- [ ] T-102 Settings schema with all rulebook defaults **M**
- [ ] T-103 Rounds, power, low-power bonus, initiative, turns **M**
- [ ] T-104 Ages, years, age vote, game end and reopening **M**
- [ ] T-105 Cost calculation as an itemised list with modifiers **S**
- [ ] T-106 Pending actions: declare, speed up, complete, fail **M**
- [ ] T-107 Votes in general, coin flip, GM decision **M**
- [ ] T-108 Undo and rollback **M**
- [ ] T-109 Tests with random games, and all examples from the rulebook **M**

**Done when:** replaying any random game gives exactly the same state.

## M2: Lobby and live sync

**Result:** several people join by link, see each other live and can resume later.

- [ ] T-201 Create a lobby, invitation link, QR code, short code **M**
- [ ] T-202 Seats, tokens, cookie, rejoin link, reissue **M**
- [ ] T-203 Lobby service with a queue per lobby, saving and snapshots **L**
- [ ] T-204 Event stream with catching up after a lost connection **M**
- [ ] T-205 Presence, ready check, start **S**
- [ ] T-206 Host tools, handover, voting in a new host **M**
- [ ] T-207 "My worlds" in this browser **S**
- [ ] T-208 Late joining and taking over a seat **S**

**Done when:** four browsers survive a server restart without losing an action.

## M3: Set-up and map

**Result:** a group agrees on its world, generates it and can explore it.

- [ ] T-301 Clickable designs of the main screens for approval **M**
- [ ] T-302 Hex library: coordinates, neighbours, areas, distance, paths **S**
- [ ] T-303 Canvas renderer with cached layers, pan, zoom, touch **L**
- [ ] T-314 Speed test: effects on a large map on a real tablet, decide canvas or WebGL for the effects **S**
- [ ] T-304 Draw the continuous landscape with 26 terrains and coastlines **L**
- [ ] T-312 Animated climate zones, corruption and purified land, animation levels **L**
- [ ] T-313 Clean and atlas look, rivers, icons, labels **M**
- [ ] T-305 Generator with seed and settings **M**
- [ ] T-306 Templates **S**
- [ ] T-307 Set-up with live preview, default terrain and climate, matching area size **M**
- [ ] T-308 Hex panel, layers, keyboard cursor **M**
- [ ] T-309 Palette: turns, last entries, discussion, agreement **M**
- [ ] T-310 Race list with presets, decision by GM or vote **M**
- [ ] T-315 Name generator, style file format, automatic tests, blocklist **M**
- [ ] T-316 Name field with three suggestions and style picker with live examples **M**
- [ ] T-311 Allow or forbid terrains and climates, defaults, by GM or vote **S**

**Done when:** the large map moves smoothly on a mid-range tablet with effects switched on.

## M4: Powers

**Result:** the first complete game through all three ages, still without battles.

- [ ] T-401 Action panel, target selection, preview, confirmation **L**
- [ ] T-402 Shape Land, including rivers, landmarks and larger radius **M**
- [ ] T-403 Shape Climate, Purify and Corrupt Land **S**
- [ ] T-404 Create Race from the race list with pooled points and markup, custom races, Create Subrace **M**
- [ ] T-405 Command Race: cities, territory, relations, free text **M**
- [ ] T-406 Command City: buildings, wonders, armies **M**
- [ ] T-407 Advance, Purify and Corrupt for all objects, inherited alignment, suggested shifts **M**
- [ ] T-415 Write 24 naming styles and the patterns in English and German **L**
- [ ] T-416 Suggestions in all actions, matching race, object and lobby option **S**
- [ ] T-414 Basic logic for terrain with reasons **S**
- [ ] T-408 Create and Command Order, surcharges, presence check **M**
- [ ] T-409 Create, Command and Resurrect Avatar, immortal deeds **M**
- [ ] T-410 Event, Catastrophe, wiping out **M**
- [ ] T-411 Artifacts as descriptions with place and provenance **S**
- [ ] T-412 Round display, dice animation, end-of-turn bar, new age **M**
- [ ] T-413 Advanced settings in the set-up, saving and loading them **M**

**Done when:** a test group finishes a game with the paper rules beside it and finds no unexplained deviation.

## M5: Conflict and consensus

**Result:** complete rulebook game.

- [ ] T-501 March and attack as pending actions, display on the map **M**
- [ ] T-502 Battle interface, quick battle, several armies, tiredness **M**
- [ ] T-503 Suggest, discuss and settle bonuses **M**
- [ ] T-504 Outcomes: scatter, reform, destroy, occupy or ruin a city **M**
- [ ] T-505 Vote interface, objections with reference to the palette, GM tools **M**
- [ ] T-506 Interface for undo and rollback **S**
- [ ] T-507 Skipping, turn timer **S**

## M6: Help, chronicle and lore

**Result:** someone who does not know the rules can play along.

- [ ] T-601 Glossary texts in English and German, own wording **L**
- [ ] T-602 Tooltips, automatic linking of terms, reasons for locks **M**
- [ ] T-603 "What can I do now?" **M**
- [ ] T-604 Introduction, age explanations, practice world **M**
- [ ] T-605 Chronicle with filters, stories and comments **M**
- [ ] T-606 Lore pages with links and map references **M**
- [ ] T-607 Time slider and statistics **M**
- [ ] T-608 Chat with mute **S**

**Done when:** three people without prior knowledge play five rounds and need no outside help.

## M7: Avatars and duels

**Result:** avatars grow, carry artifacts and fight each other.

- [ ] T-701 Profile editor with form, calling, tier, strengths and weaknesses **M**
- [ ] T-702 Conditions, boons and banes, levels **M**
- [ ] T-703 Artifacts with bonuses, equipping, looting **M**
- [ ] T-704 Duels with interface, report and the winner's choice **M**
- [ ] T-705 City size and growth **S**
- [ ] T-707 Optional terrain, climate and alignment rules **M**
- [ ] T-706 Simulations and playtest, set the starting values **M**

## M8: Public launch (release 1.0)

**Result:** the game is online.

- [ ] T-801 Browser push with a choice of events **M**
- [ ] T-802 Discord webhook **S**
- [ ] T-803 Exports: PNG, Markdown, JSON **M**
- [ ] T-804 Import as a starting map **S**
- [ ] T-805 Read-only link **S**
- [ ] T-806 Limits, content security policy, report function **M**
- [ ] T-807 Automatic deletion with advance notice **S**
- [ ] T-808 Privacy, imprint, credits, link to the source code; open the repository **S**
- [ ] T-809 Phone layout **M**
- [ ] T-812 Have naming styles checked by people who know the languages, where possible **S**
- [ ] T-810 Accessibility, load and security check **M**
- [ ] T-811 Operations guide: update, backup, restore **S**

**Done when:** all checks have passed and a public test round over several days went well.

## M9: HellMarch, loose mode

**Result:** armies can fight out their battles in detail. The rules work in the background and are not explained on the site (D-68).

- [ ] T-901 Units, troop types unlocked by advances, raising an army **M**
- [ ] T-902 Dice, advantages, archers, morale, casualties **L**
- [ ] T-903 Orders in secret, initiative, resolution **L**
- [ ] T-904 Heroes and monstrous avatars in battle **M**
- [ ] T-905 Battle screen with report, asynchronous play **L**
- [ ] T-906 Return to the world, finishing early as a quick battle **S**
- [ ] T-907 Odds before choosing, results in simple words **M**
- [ ] T-908 Resolve at once at 0 rounds, simulations of the starting values **M**

## M10: House rules

- [ ] T-1001 Design round with you on personas and objectives **S**
- [ ] T-1002 God personas **M**
- [ ] T-1003 Bonus objectives **M**

## M11: HellMarch, tactical map

- [ ] T-1101 Detailed plan of its own **M**
- [ ] T-1102 Battlefield from the world hex, movement, facing, formations **L**
- [ ] T-1103 Ranges, line of sight, terrain **L**
- [ ] T-1104 Artillery, walls and sieges **L**

## Largest risks

| Risk | Response |
|---|---|
| An author objects after launch (accepted, D-52) | Own wording and names from the beginning. HellMarch can be switched off as a module |
| Free-form rules are hard to automate | Structured effects for the common cases, free text with objection for everything else |
| Too much text input slows the game down | Only names are required, and three are always suggested. Stories can be added later, also by others |
| Naming styles come across as caricature | Descriptions of sound instead of clichés, checks before launch (T-812) |
| The agreement phase delays the start | Presets, short lists, skipping. Target for a live group: 15 minutes |
| Animated effects are too slow on tablets | Test before building (T-314), fewer particles, WebGL for the effects, still mode |
| Asynchronous games fall asleep | Push, Discord, skipping, optional timer |
| Invented numbers do not work | Simulations and a playtest before M7 and M9 are finished. All values adjustable |
| HellMarch grows out of hand | Three separate stages: quick battle, loose, tactical |
