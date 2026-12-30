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

## Status

M0 to M10 are built and tested on the development machine (24 December 2026), except for the open steps below. Before release 1.0 goes online, these steps are left.
They need you, other people or the real server:

| What | Why it is open |
|---|---|
| Private GitHub repository, DNS, certificate, `deploy/.env` | Only you can do this. Steps in [operations.md](../operations.md) |
| Imprint and privacy notice | Fill in your details and have the texts checked |
| Push messages and Discord on the live site | Tested with stand-ins only, because they need a public address |
| T-314 Speed on a real tablet | Needs the device |
| T-706 Playtest of avatars | Values are calculated, see below, but not yet played by a group |
| M9 Playtest of battles with orders | Values are simulated, see below, but not yet played by a group |
| T-812 Naming styles | Needs people who know the languages |
| Test rounds with people for M4 and M6 | The conditions under "Done when" speak of real groups |

### Different from the plan

- **T-301:** no separate designs for approval. You asked to hold questions until everything was built, so the finished screens are the proposal.
- **T-004:** no Bits UI. The browser's own dialogs do the same job with less code.
- **T-706:** duels were calculated exactly. The attacker wins 45 % at equal level, 55 % with a lead of 1, 64 % with 2, 72 % with 3
  and 79 % with 4. A clear victory, where the winner decides, happens in 28 %, 36 %, 45 %, 55 % and 64 %.
- **T-908:** simulated with both sides choosing sensibly. The attacker wins about half of the battles between equal armies and about 80 % with
  20 against 16 troops. Trained troops and archers beat light infantry of the same number in about 90 %. A wall lowers the attacker's chance
  to about 20 %. A leader of level 6 raises it to about 65 %, a dragon of that level to about 90 %. The tests check these ranges.
- **T-907:** the browser works out the estimates, not the server. Everything they need is public, and the opponent's orders never reach the browser.
- **T-904:** heroes cannot be hit by ordinary troops. A lost duel or the loss of the whole unit wounds them for two rounds.
- **T-810 load:** 100 worlds with 400 connected players on two CPU threads: 3,000 commands in 30 seconds, none failed, 95 % answered
  within 4 ms, about 310 MB of memory (`node scripts/load.mjs`).
- **T-007 restore:** tried on a real container, including a crash. `deploy/compose.yaml` and `deploy/nginx.conf` are untested, because podman-compose
  and nginx are not installed on the development machine.
- **Language files:** development and build use the same layout, otherwise a build breaks a running development server.
- **Added:** removing a player's name also erases it from the stored history.

## Before the start

- [x] Choose the name: Crucible of Worlds (D-55)
- [ ] Create the private GitHub repository
- [ ] Point `worlds.m4rcls.de` to the VM
- [x] Approve this plan (24 December 2026)

## M0: Foundation

**Result:** an empty bilingual page runs at `worlds.m4rcls.de`.

- [x] T-001 Set up SvelteKit, TypeScript, linting, formatting, Git and AGPL-3.0 licence **S**
- [x] T-002 Vitest and Playwright, automatic checks on every change **S**
- [x] T-003 Paraglide with English and German, language switch **S**
- [x] T-004 Tailwind, Bits UI, basic colours and fonts, light and dark **M**
- [x] T-005 SQLite with Drizzle, migrations at start-up **S**
- [x] T-006 Container image, compose file, site configuration for the existing nginx **S**
- [x] T-007 Nightly backup, tested restore, health endpoint **S**

## M1: Rules engine

**Result:** a whole game can be played in tests, without an interface.

- [x] T-101 `decide`, `evolve`, `explain`, event types with versions **M**
- [x] T-102 Settings schema with all rulebook defaults **M**
- [x] T-103 Rounds, power, low-power bonus, initiative, turns **M**
- [x] T-104 Ages, years, age vote, game end and reopening **M**
- [x] T-105 Cost calculation as an itemised list with modifiers **S**
- [x] T-106 Pending actions: declare, speed up, complete, fail **M**
- [x] T-107 Votes in general, coin flip, GM decision **M**
- [x] T-108 Undo and rollback **M**
- [x] T-109 Tests with random games, and all examples from the rulebook **M**

**Done when:** replaying any random game gives exactly the same state.

## M2: Lobby and live sync

**Result:** several people join by link, see each other live and can resume later.

- [x] T-201 Create a lobby, invitation link, QR code, short code **M**
- [x] T-202 Seats, tokens, cookie, rejoin link, reissue **M**
- [x] T-203 Lobby service with a queue per lobby, saving and snapshots **L**
- [x] T-204 Event stream with catching up after a lost connection **M**
- [x] T-205 Presence, ready check, start **S**
- [x] T-206 Host tools, handover, voting in a new host **M**
- [x] T-207 "My worlds" in this browser **S**
- [x] T-208 Late joining and taking over a seat **S**

**Done when:** four browsers survive a server restart without losing an action.

## M3: Set-up and map

**Result:** a group agrees on its world, generates it and can explore it.

- [ ] T-301 Clickable designs of the main screens for approval **M**
- [x] T-302 Hex library: coordinates, neighbours, areas, distance, paths **S**
- [x] T-303 Canvas renderer with cached layers, pan, zoom, touch **L**
- [ ] T-314 Speed test: effects on a large map on a real tablet, decide canvas or WebGL for the effects **S**
- [x] T-304 Draw the continuous landscape with 26 terrains and coastlines **L**
- [x] T-312 Animated climate zones, corruption and purified land, animation levels **L**
- [x] T-313 Clean and atlas look, rivers, icons, labels **M**
- [x] T-305 Generator with seed and settings **M**
- [x] T-306 Templates **S**
- [x] T-307 Set-up with live preview, default terrain and climate, matching area size **M**
- [x] T-308 Hex panel, layers, keyboard cursor **M**
- [x] T-309 Palette: turns, last entries, discussion, agreement **M**
- [x] T-310 Race list with presets, decision by GM or vote **M**
- [x] T-315 Name generator, style file format, automatic tests, blocklist **M**
- [x] T-316 Name field with three suggestions and style picker with live examples **M**
- [x] T-311 Allow or forbid terrains and climates, defaults, by GM or vote **S**

**Done when:** the large map moves smoothly on a mid-range tablet with effects switched on.

## M4: Powers

**Result:** the first complete game through all three ages, still without battles.

- [x] T-401 Action panel, target selection, preview, confirmation **L**
- [x] T-402 Shape Land, including rivers, landmarks and larger radius **M**
- [x] T-403 Shape Climate, Purify and Corrupt Land **S**
- [x] T-404 Create Race from the race list with pooled points and markup, custom races, Create Subrace **M**
- [x] T-405 Command Race: cities, territory, relations, free text **M**
- [x] T-406 Command City: buildings, wonders, armies **M**
- [x] T-407 Advance, Purify and Corrupt for all objects, inherited alignment, suggested shifts **M**
- [x] T-415 Write 24 naming styles and the patterns in English and German **L**
- [x] T-416 Suggestions in all actions, matching race, object and lobby option **S**
- [x] T-414 Basic logic for terrain with reasons **S**
- [x] T-408 Create and Command Order, surcharges, presence check **M**
- [x] T-409 Create, Command and Resurrect Avatar, immortal deeds **M**
- [x] T-410 Event, Catastrophe, wiping out **M**
- [x] T-411 Artifacts as descriptions with place and provenance **S**
- [x] T-412 Round display, dice animation, end-of-turn bar, new age **M**
- [x] T-413 Advanced settings in the set-up, saving and loading them **M**

**Done when:** a test group finishes a game with the paper rules beside it and finds no unexplained deviation.

## M5: Conflict and consensus

**Result:** complete rulebook game.

- [x] T-501 March and attack as pending actions, display on the map **M**
- [x] T-502 Battle interface, quick battle, several armies, tiredness **M**
- [x] T-503 Suggest, discuss and settle bonuses **M**
- [x] T-504 Outcomes: scatter, reform, destroy, occupy or ruin a city **M**
- [x] T-505 Vote interface, objections with reference to the palette, GM tools **M**
- [x] T-506 Interface for undo and rollback **S**
- [x] T-507 Skipping, turn timer **S**

## M6: Help, chronicle and lore

**Result:** someone who does not know the rules can play along.

- [x] T-601 Glossary texts in English and German, own wording **L**
- [x] T-602 Tooltips, automatic linking of terms, reasons for locks **M**
- [x] T-603 "What can I do now?" **M**
- [x] T-604 Introduction, age explanations, practice world **M**
- [x] T-605 Chronicle with filters, stories and comments **M**
- [x] T-606 Lore pages with links and map references **M**
- [x] T-607 Time slider and statistics **M**
- [x] T-608 Chat with mute **S**

**Done when:** three people without prior knowledge play five rounds and need no outside help.

## M7: Avatars and duels

**Result:** avatars grow, carry artifacts and fight each other.

- [x] T-701 Profile editor with form, calling, tier, strengths and weaknesses **M**
- [x] T-702 Conditions, boons and banes, levels **M**
- [x] T-703 Artifacts with bonuses, equipping, looting **M**
- [x] T-704 Duels with interface, report and the winner's choice **M**
- [x] T-705 City size and growth **S**
- [x] T-707 Optional terrain, climate and alignment rules **M**
- [ ] T-706 Simulations and playtest, set the starting values **M**

## M8: Public launch (release 1.0)

**Result:** the game is online.

- [x] T-801 Browser push with a choice of events **M**
- [x] T-802 Discord webhook **S**
- [x] T-803 Exports: PNG, Markdown, JSON **M**
- [x] T-804 Import as a starting map **S**
- [x] T-805 Read-only link **S**
- [x] T-806 Limits, content security policy, report function **M**
- [x] T-807 Automatic deletion with advance notice **S**
- [ ] T-808 Privacy, imprint, credits, link to the source code; open the repository **S** (pages and link are done, opening the repository is left)
- [x] T-809 Phone layout **M**
- [ ] T-812 Have naming styles checked by people who know the languages, where possible **S**
- [x] T-810 Accessibility, load and security check **M**
- [x] T-811 Operations guide: update, backup, restore **S**

**Done when:** all checks have passed and a public test round over several days went well.

## M9: HellMarch, loose mode

**Result:** armies can fight out their battles in detail. The rules work in the background and are not explained on the site (D-68).

- [x] T-901 Units, troop types unlocked by advances, raising an army **M**
- [x] T-902 Dice, advantages, archers, morale, casualties **L**
- [x] T-903 Orders in secret, initiative, resolution **L**
- [x] T-904 Heroes and monstrous avatars in battle **M**
- [x] T-905 Battle screen with report, asynchronous play **L**
- [x] T-906 Return to the world, finishing early as a quick battle **S**
- [x] T-907 Odds before choosing, results in simple words **M**
- [x] T-908 Resolve at once at 0 rounds, simulations of the starting values **M**

## M10: House rules

Design: [11-personas-objectives.md](11-personas-objectives.md)

- [x] T-1001 Design round with you on personas and objectives **S**
- [ ] T-1002 Trial round at the table, adjust the numbers **S**
- [x] T-1003 Secret data per player on the server (also for M9) **M**
- [x] T-1004 Missing details in the actions: kind of advance, subject, reference, prophecy **M**
- [x] T-1005 God personas: drawing, counting, reveal, epilogue **L**
- [x] T-1006 Bonus objectives: piles, row, recognition, reward **L**
- [x] T-1007 Texts in English and German **S**
- [x] T-1008 A page to print for the table, `/table`, instead of printable cards: rules, one list per age, tally sheet, for any deck of 52 cards **S**

## Public statistics

- [x] T-1201 Count worlds, sums that only grow, leave out practice worlds **M**
- [x] T-1202 Public page with charts in English and German **M**
- [x] T-1203 Privacy notice **S**

## M12 to M18: next features

Approved on 24 December 2026. Design and tasks: [12-next-features.md](12-next-features.md). They come before M11.

- [x] M12: while you were away, story questions, web of peoples, pictures, time-lapse, player list on phones
- [x] M13: NPC gods
- [x] M14: Director
- [x] M15: a thousand years later
- [ ] M16: companion at the table
- [ ] M17: the world as a book
- [ ] M18: exports for Obsidian and Foundry VTT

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
