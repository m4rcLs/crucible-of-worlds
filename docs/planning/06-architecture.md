# Architecture

## Overview

```mermaid
flowchart LR
  subgraph Browser
    UI[Svelte UI] --> E1[Rules engine<br/>preview only]
    UI --> MAP[Canvas map]
  end
  UI -- "commands (POST)" --> NG[nginx]
  NG --> KIT
  KIT -- "events (SSE)" --> NG --> UI
  subgraph Server [SvelteKit, one process]
    KIT[Endpoints] --> LOB[Lobby service<br/>one queue per lobby]
    LOB --> E2[Rules engine]
    LOB --> DB[(SQLite)]
    LOB --> OUT[Push and Discord]
  end
```

Three ideas carry the design:

1. **One rules engine in plain TypeScript**, without Svelte, database or network. The server uses it to decide, the browser to preview costs and explain locks.
2. **The history is the data.** Every change is stored as an event. The world is the sum of its events. This provides chronicle, time slider, undo, rollback and resuming from the same mechanism.
3. **The server decides.** The browser sends intentions, never results. Dice are rolled only on the server.

## Technology

Versions checked on 24 December 2026.

| Part | Choice | Why |
|---|---|---|
| Framework | SvelteKit 3.7, Svelte 5.63, TypeScript | Your requirement. SvelteKit 3 needs Node 22.17+, TypeScript 6 and Vite 8 |
| Runtime | Node 26 LTS, `adapter-node` | Current long-term version |
| Database | SQLite through `better-sqlite3` 13, schema and migrations with Drizzle | Decision D-26. Fast, one file, simple backup |
| Live updates | Server-Sent Events plus normal POST requests | See below |
| Validation | Valibot | Small, same schemas for browser and server |
| Languages | Paraglide JS 3 | Missing or misspelled keys fail the build |
| Interface | Tailwind CSS 4, the browser's own `<dialog>` | Accessible dialogs without a fixed look. Bits UI was planned but turned out not to be needed |
| Map | Canvas 2D, own small hex library | See below |
| Generator | `simplex-noise` 4 with seed | Same seed, same world |
| Push | `web-push` 4 | Standard protocol without an external provider account |
| Tests | Vitest 5, Playwright 1.66 | Engine, components, several browsers in one lobby |

### Why SSE instead of WebSockets

The game is turn-based: few, small messages, mostly from server to browser. SSE needs no custom server next to SvelteKit, runs through nginx
as ordinary HTTP and reconnects by itself. The browser reports the last event it received, and the server sends the rest.

SvelteKit's own `query.live` is not used: it is still experimental and, according to its documentation, may skip intermediate values.
We need every event in order.

### Why Canvas instead of SVG or WebGL

2,400 hexes with terrain, icons, rivers and labels mean over 10,000 SVG elements, which gets slow on tablets.
WebGL for everything would be more than this needs. Canvas is enough if the landscape is drawn once and only the [animated effects](09-terrain.md#animation) are redrawn. It also produces the PNG export.
If the tablet test shows that the effects are too slow, only their layer moves to WebGL.
The drawback is accessibility: screen readers do not see a canvas. That is why there is a keyboard cursor and a hex panel as real HTML.

## Rules engine

```
decide(state, command, context) → events | rejection with reason
evolve(state, event)            → new state
explain(state, seat)            → possible actions, costs, locks
```

- `context` supplies time and dice, so tests can set both.
- Events contain **results**, such as the numbers rolled, and are never recalculated.
- Costs are computed in one place as a list of items (base, surcharge, modifier). The same list appears in the tooltip.
- Quick battles and duels are in `battle.ts`. Battles with orders have their pure calculation in `field.ts` and their effects on the world in `war.ts`.
- Orders in battle are secret like the gods: the server keeps them in its own table, and the public event only says that orders were given.
  They become public with the report of the round.
- NPC gods think outside the engine, in `src/lib/npc/`, and only on the server. What they decide goes through `decide` like the command of a player,
  so they cannot break a rule, and a replay never asks them again.
- The Director is part of the engine: `director.ts` decides when and what, and takes the answers, `fates.ts` holds the 30 events with their places
  and effects. It acts at the start and the end of a round. Its memory is the optional field `director` of the world, which older worlds do not have.
- `legacy.ts` in the engine rolls what became of an old world, wears down names and changes the land from a seed. The result is the optional field
  `before` of the new world. The browser reads the old world or its export and packs it (`content/before.ts`), without names of players. The server
  checks everything again and trusts none of it. The old chronicle is no part of the state but lies in the table `past`, with a link to the old
  world that ends when that world is deleted.
  Names for what it brings come from outside through `context.invent`, so the engine still imports nothing but itself.
- Companion worlds have the optional field `paper` and no map. Their commands are in `paper.ts`. Of all other commands they only know those about
  seats, settings, stories and undoing. Things in them have the hex -1 and, if somebody said so, a place in words (`where`).
- A correction is an event of its own (`fix`). `mend.ts` puts entry and correction together, in the browser for reading and on the server for the
  next correction. The state is changed at once, so nobody has to calculate it again.
- The tables for NPC gods and events at the table are in `src/lib/npc/rolls.ts`. The app and the page to print read the same lists.
- Settings belong to the start event. Old lobbies therefore keep their values when defaults change later.
- Events carry a version. Older ones are converted when loading.

### Undo and rollback

Undoing adds an event stating that a range of events no longer counts. Nothing is deleted, and the chronicle hides the undone part.
What the group takes back leaves one line in the chronicle: who objected, why, and what it was. Undoing something of one's own leaves none.
The browsers receive the world as it is afterwards and keep every part that has not changed, so nothing is loaded anew.
Allowed without consent: your own events since the start of your turn, until a die is rolled or somebody else has acted on them.

## Data model

```mermaid
erDiagram
  LOBBY ||--o{ SEAT : has
  LOBBY ||--o{ EVENT : has
  LOBBY ||--o{ SNAPSHOT : has
  LOBBY ||--o{ CHAT_MESSAGE : has
  LOBBY ||--o| WEBHOOK : has
  LOBBY ||--o{ SECRET : has
  SEAT ||--o{ PUSH_SUBSCRIPTION : has
  EVENT ||--o{ COMMENT : receives
```

| Table | Main fields |
|---|---|
| `lobby` | id, short code, name, status (waiting, palette, races, map, running, finished), language, host, locked, engine version, last activity, hash of the read-only link |
| `seat` | id, lobby, name, colour, symbol, role (player, GM), token hash, language, joined in round, removed at |
| `event` | lobby + sequence number (key), type, version, data as JSON, seat, age, round, time |
| `snapshot` | lobby, sequence number, complete state as JSON |
| `chat_message` | id, lobby, seat, text, time, hidden |
| `comment` | id, lobby, event, seat, text, time |
| `push_subscription` | seat, address, keys, selected events |
| `webhook` | lobby, address (encrypted), selected events |
| `tally` | lobby, sequence number, what the world adds to the public statistics as JSON |
| `secret` | lobby, seat (empty for the world), key, value. Never part of the public state, see [secret gods](11-personas-objectives.md#secrecy) |

A snapshot is saved at the end of every round, so loading never has to replay the whole history.

### Game state (excerpt)

| Object | Fields |
|---|---|
| Game | age, round, year, turn order, active seat, settings, palette, race list, allowed terrains and climates |
| God | power, low-power count, statistics |
| Hex | terrain, climate, alignment, features, last shaped by |
| River | chain of neighbouring hexes, name |
| Race | kind, name, naming style, parent race, creators, alignment, territory, advances, relations |
| City | hex, race, name, level, alignment, buildings, advances, last army raised |
| Order | race, creator, religious or not, location, alignment |
| Army | home city, hex, alignment, state, tiredness, later units |
| Avatar | creator, hex, profile, alignment, deeds this turn, alive |
| Artifact | place, bonus, provenance |
| Pending action | command, owner, due round, supporters |
| Vote | subject, eligible seats, ballots, result |
| Companion | marks of the ten gods, whether the table of events is used |
| Gods, objectives | places drawn from a hidden pile, marks of the ten gods, open objectives, power due with the next dice |

## A command from start to finish

1. The browser previews the action with the engine and shows cost and effect.
2. It sends the command with a unique ID and the last known sequence number.
3. The server checks the token, then queues the command for this lobby. Commands within a lobby never run in parallel.
4. The engine decides. Events are stored in one transaction.
5. All connected browsers receive the events. Push and Discord follow afterwards and never block the game.
6. Repeated commands with the same ID have no effect, so an unstable connection cannot cause double payments.

## Identity without login

- Every seat has a random 256-bit token. The database only holds its hash.
- In the browser it is stored in a cookie that scripts cannot read (`HttpOnly`, `Secure`, `SameSite=Lax`).
- The rejoin link carries the token after the `#`. That part is never sent in the page request and so does not end up in server logs.
- Whoever has the link has the seat. The app says so clearly and offers to renew the link.
- Reissuing a link invalidates the old one immediately.

## Security and abuse protection

| Risk | Measure |
|---|---|
| Mass creation of lobbies | Limits per IP address, held in memory only |
| Guessing lobbies | Long random addresses. Short codes only work until the start and are rate-limited |
| Malicious text | Text is always displayed as text. Lore uses a small Markdown subset without HTML. Strict content security policy |
| Server is tricked into calling internal addresses | Webhooks only to Discord's webhook address, push only to known push services |
| Manipulated world files | Size limit, full validation, no user content executed |
| Oversized content | Limits on text length, events per lobby and request size |
| Offensive content on a public site | Mute, remove, report function and contact address |

## Privacy and legal

To be checked before launch; this is not legal advice.

- Stored: chosen names, game content, chat, push addresses. No email, no tracking, no external fonts or scripts.
- Only necessary cookies, so probably no consent banner.
- Needed: privacy notice, imprint, contact for reports, credits, and a link to the source code (AGPL-3.0).
- Discord: the lobby shows that names and events are sent to Discord when a webhook is active.
- A player can have their name removed. Their contributions to the world stay, under a neutral name.
- Automatic deletion according to D-30. The notice appears in the lobby, by push and on Discord 30 days beforehand.

## Public statistics

The page `/statistics`, called the annals in the app, adds up all worlds. It contains counts only: no names, texts, links or anything still secret.

- **Counting:** the engine turns a world and its history into a tally (`tally.ts`). Undone events do not count. The result is stored per world and only counted again after something has happened there.
- **Refreshing:** at most every ten minutes, when someone opens the page. Other requests are let through between two worlds.
- **Sums:** when a world is deleted, its sums are added to those of all earlier deleted worlds. The highest sums ever shown are stored too, so taking back a round never lowers them.
- **Everything else** covers existing worlds only.
- **Which worlds:** those whose First Age has begun. Practice worlds are marked when they are created and never count.
- **Gods** count only once they have been revealed.

With very few worlds, the numbers practically describe a single one, although without its name.

## Hosting

```
VM
├─ nginx (already installed)   worlds.m4rcls.de, TLS, compression, limits
│    └─ forwards to 127.0.0.1:3000
└─ podman-compose
   └─ app        SvelteKit on Node 26, only reachable from the VM itself
        └─ volume: /data  (SQLite file, pictures, backups)
```

- **Exactly one app instance.** The lobby queues are held in memory. This is ample for many hundred parallel lobbies and keeps operations simple.
- **nginx:** the project supplies a ready site configuration: for the event stream, buffering off and a long read timeout, HTTP/2 on, and the visitor's address passed on for the limits. The certificate is set up the way you already do it on the VM.
- **Address:** `worlds.m4rcls.de` is set as the app's origin, so that SvelteKit's protection against foreign requests works behind the proxy.
- **Restart:** start through systemd after a reboot. On an update the server finishes running requests, and browsers reconnect automatically.
- **Backup:** nightly consistent and compressed copy of the database, 14 kept. Pictures lie beside it as files, named after their
  content, and stay for as long as a backup may need them (`files.ts`). A copy outside the VM is recommended and needs a destination from you.
- **Monitoring:** health endpoint, structured logs without tokens or chat text.

### Storage

Measured in December 2026 with whole worlds played by NPC gods and the pictures on the server (68 KB on average).

| World | Database | Pictures | With 14 backups |
|---|---|---|---|
| Small: 3 players, 18 rounds, 10 pictures | 0.6 MB | 0.7 MB | about 2 MB |
| Medium: 5 players, 24 rounds, 25 pictures | 1.2 MB | 1.7 MB | about 5 MB |
| Large: 7 players, 30 rounds, 50 pictures | 2.2 MB | 3.4 MB | about 8 MB |

Four fifths of a world are the changes stored with every event. They shrink to about a tenth in a backup.
The image of the program takes about 275 MB, of which 259 MB are Node and Debian.

## Project structure

```
src/
  lib/engine/      rules engine (no Svelte, no database)
  lib/map/         layout, renderer, looks, weather
  lib/names/       name generator and 24 styles
  lib/content/     glossary, sentences of the chronicle, longer pages
  lib/client/      connection, settings and state in the browser
  lib/components/  interface
  lib/server/      worlds, database, push, Discord, deletion
  routes/          pages and endpoints
  service-worker/  push messages, faster loading
messages/          interface texts, en.json and de.json
drizzle/           database migrations
deploy/            container, compose file, update script, nginx site configuration
e2e/               browser tests
scripts/           load test
docs/              planning and operations
```

A lint rule prevents `engine/` from importing anything outside its folder.

## Tests

| Level | Focus |
|---|---|
| Engine | Every power in every age, all worked examples from the rulebook, limits, bonuses |
| Properties | Random valid games: power never negative, replay gives the same state, undo restores exactly |
| Statistics | HellMarch simulations to check that the starting values lead to sensible battles |
| End to end | Several browsers in one lobby: join, play, lose the connection, resume |
| Languages | No missing texts, layout with long German words |
| Load | 100 lobbies with 4 players each on hardware comparable to the VM |
