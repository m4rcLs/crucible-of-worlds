# Crucible of Worlds

A browser game for up to eight players who, as gods, shape a world together: land, climate, peoples, cities, avatars and
wars, over three ages. At the end you have a map and a chronicle for your next campaign.

- **No account.** Create a world, send the link, play. A private link brings you back on any device.
- **At your pace.** One evening together or a turn a day. Everything is saved.
- **No rulebook needed.** The app calculates costs, rolls the dice, shows what is possible and explains every term.
- **Optional extras.** Growing cities, avatars with levels, battles with secret orders, secret gods to play, and open objectives for extra power.
- **At the table, too.** Play on paper with a drawn map and real dice, and let one screen keep power, actions and the chronicle.
- **English and German**, light and dark, two map styles, usable by keyboard and on phones.

## Development

Needs Node 26 and pnpm 12.

```bash
pnpm install
pnpm dev                # http://localhost:5173, data goes to ./data
```

| Command                     | What it does                                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| `pnpm check`                | Types                                                                                               |
| `pnpm lint` / `pnpm format` | Style                                                                                               |
| `pnpm test`                 | Rules engine, texts, names and server                                                               |
| `pnpm build`                | Finished app in `build/`                                                                            |
| `pnpm test:e2e`             | Browser tests against the finished app. First time: `pnpm exec playwright install chromium firefox` |
| `pnpm db:generate`          | New migration after a change to `src/lib/server/schema.ts`                                          |

| Folder           | Content                                                             |
| ---------------- | ------------------------------------------------------------------- |
| `src/lib/engine` | All rules, without interface or database code. Events in, state out |
| `src/lib/server` | Worlds, database, notifications, deletion                           |
| `src/lib/map`    | Drawing the map                                                     |
| `src/lib/names`  | Name suggestions in 24 styles                                       |
| `messages`       | All texts                                                           |
| `deploy`         | Container, compose file, nginx                                      |
| `docs/planning`  | Decisions, rules and plan                                           |

Running your own server: [docs/operations.md](docs/operations.md).

## Credits and licence

Free software under the [GNU AGPL 3.0](LICENSE). If you run a changed version for others, you have to offer them its source
code; set `SOURCE_URL` for that.

An independent project, inspired by the ideas of other authors. They are named on the credits page of the app.
