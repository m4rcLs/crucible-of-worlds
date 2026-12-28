# Crucible of Worlds: project plan

A browser game for up to eight players who, as gods, shape a world together on a hexmap. It is based on the
rules of *Dawn of Worlds* (N. Bob Pesall, 2005). No accounts, no installation, and no need to know the rules.

**Status:** plan approved. Milestones M0 to M8, battles with orders (M9) and the house rules (M10) are built; what is left before going online is in the [roadmap](08-roadmap.md#status).

## Goals

1. **Playable without the rulebook.** The app knows costs, limits and requirements, rolls the dice and explains itself.
2. **Join by link.** No login. A lobby can be left and resumed at any time, on any device.
3. **Live or over weeks.** The same game works for one evening together and for a turn a day.
4. **The history is the reward.** Every action becomes part of a chronicle that can be read, replayed and exported.
5. **Adaptable.** Rulebook values are the defaults. Every cost, limit and requirement can be changed before the start.

## Not planned

Accounts, matchmaking with strangers, native mobile apps, real-time combat, AI-generated content.

## Documents

| Document | Content |
|---|---|
| [01-decisions.md](01-decisions.md) | What you decided, and details to check |
| [02-rules.md](02-rules.md) | The Dawn of Worlds rules as the app applies them, and gaps in the rulebook |
| [03-features.md](03-features.md) | Feature list with the release each feature belongs to |
| [04-rule-extensions.md](04-rule-extensions.md) | Rules that are ours: palette, races, pending actions, settings, city size, avatars, artifacts, house rules |
| [05-battles.md](05-battles.md) | Quick battle, duels and the optional HellMarch mode |
| [06-architecture.md](06-architecture.md) | Technology, data model, sync, security, hosting |
| [07-ui.md](07-ui.md) | Screens, interaction, rule help, languages, accessibility |
| [08-roadmap.md](08-roadmap.md) | Milestones and tasks |
| [09-terrain.md](09-terrain.md) | Tiles, climate, corruption, alignment, and their optional rules |
| [10-names.md](10-names.md) | Name suggestions and naming styles |
| [11-personas-objectives.md](11-personas-objectives.md) | God personas and bonus objectives: reasons, numbers, how the app does it |
| [12-next-features.md](12-next-features.md) | M12 to M18: images, NPC gods, Director, companion for the table, book, exports |
| [13-playtest-feedback.md](13-playtest-feedback.md) | What the first play test brought up, what was done and what is open |
| [table-rules.md](../table-rules.md) | Rules for personas and objectives, playable at the table without the app |

## Terms

| Term | Meaning |
|---|---|
| Lobby | One group and its world, from set-up to archive |
| Seat | A player's place in a lobby, belonging to one god |
| Host | Created the lobby and manages it. Has no extra say in the game |
| GM | Optional game master who can overrule and correct, and also plays a god |
| Palette | What the group wants in its world and what it rules out, agreed before the start |
| Area | The hexes covered by one purchase of an area power (the rulebook's "1 inch") |
| Pending action | A paid action that only takes effect in a later round |
