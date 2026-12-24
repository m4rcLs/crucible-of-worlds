# God personas and bonus objectives

Design for milestone M10. The rules themselves, with all gods and objectives, are in [table-rules.md](../table-rules.md).
They work without the app, and the app will use the same ones. This document holds the reasons, the numbers and what the app needs.

**Status:** draft for you to try out. Nothing of it is built.

## What the design brief gave us

Taken over: the 30 gods with name, category and domain, the secret role per age, scoring no matter who caused an event, about half of the
objectives without a prerequisite, and your own examples (longest range, biggest peninsula, artifact series, catastrophe on an own creation …).

What had to be solved:

| Problem in the brief | Solution |
|---|---|
| Power is worth nothing after the Third Age | The gods give sentences of an epilogue instead (D-85) |
| Some triggers happen almost every turn, others hardly ever | Marks of 1 to 3 per god, at most once per turn, and a scale with diminishing returns |
| Naming and telling stories cost nothing and could be repeated endlessly | Naming only counts for something created in the same turn, a legend only for an action of the same turn, and there is one open prophecy per player |
| Several gods had nearly the same trigger | Clear division, see below |
| Counting would give away who plays which god | All ten gods of the age are counted, openly |
| "Unexpected twist", "monumental deed" and the like cannot be counted | Replaced by events that everyone can see |
| Cards would have to be printed | One ordinary deck: ♦ gods, ♥ simple, ♠ responsive objectives |

### Triggers that differ from the brief

| God | Brief | Now | Why |
|---|---|---|---|
| Zephyra | Any climate | Rain, fog, frost, snow, storm | Scored too often |
| Namaris (1st) | Any changed terrain | Only barren, sunken or corrupted land | Same as Kharun |
| Kharun (1st) | Terrain or climate significantly altered | Something a player had already shaped is changed | Same as Namaris |
| Thalyn, Eidolon | Both score advances | Craft for one, magic and knowledge for the other | Overlap |
| Drevar | Event or twist | Also catastrophe, battle, duel, failed action | Often got nothing |
| Cyrion | Also raised armies | Only war, battle and duel | Scored too often |
| Zorya | Large-scale destruction | Catastrophe, or a city ruined or occupied | Countable |
| Erynd | Turns against creator or leader | Three concrete cases | Countable |

## The numbers

Tested with a rough simulation: 1,500 games per case, players who spend their power on randomly weighted actions, with different tastes per game.
How often each action is chosen is **an assumption**, not measured in real games. The values show whether a god is hopeless or unbeatable, no more.

Average power per god in one age of five rounds with four players:

| | Lowest | Typical | Highest |
|---|---|---|---|
| First Age | 5.4 (Volath, Sylann) | 6 to 7 | 7.3 (Celthys) |
| Second Age | 4.1 (Ashael) | 4 to 6 | 6.0 (Veyra) |
| Third Age, as marks on the same scale | 5.1 (Zorya) | 5 to 7 | 8.2 (Cyrion) |

- **Without the scale**, simply adding up to 10, nearly every god reached the maximum in an age of eight rounds. The secret goal would not have mattered.
- **Feeding your own god** hardly pays: three marks bring about 2 power, while most actions that give them cost 2 to 10.
  The exception is an avatar's deed for 1 power, which is limited by "once per turn".
- **Long ages** still push the gods towards 10: with eight rounds the average is 6 to 10. That is acceptable, because it applies to everyone.
- **Objectives** bring at most one reward per turn. If half of all turns fulfil one, that is about 1.5 power per round on top of the usual 7.

What to watch when trying it out: Volath, Zorya and the gods of the Second Age may come away with too little, Cyrion with too much in a warlike group.

## In the app

Both parts are separate options of a world, off by default. Values, scale and the texts of gods and objectives are data, so they can be adjusted
without touching the logic. HTML and other markup is never allowed in them.

### What the app can recognise

| | Recognised by itself | Needs one more detail from the player |
|---|---|---|
| **Gods, First Age** | all ten | – |
| **Gods, Second Age** | Kaelos, Varkesh, Lunara, Miradine, Seraphyne, Drevar | Thalyn, Ashael, Eidolon, Veyra |
| **Gods, Third Age** | Cyrion, Zorya, Namaris, Orrin, Erynd, Thalor, Elume, Kharun | Draegor, Iskanna |

The missing details are small:

1. **Advance:** craft, or magic and knowledge.
2. **Free commands and events:** an optional subject such as custom, art, festival, trade.
3. **Story:** an optional "refers to" with another creation (Veyra).
4. **Prophecy:** a list with one open entry per player, and "this has come true", which the others can contradict.

### Objectives

`auto`: the app sees by itself that it is fulfilled. `confirm`: the app checks the action, and the player confirms the meaning.
The other players can object as with any action.

| Age | auto | confirm |
|---|---|---|
| First | ♥A ♥2 ♥3 ♥5 ♥6 ♥7 ♥8 ♥9 ♥10 ♥Q ♠2 ♠3 ♠6 ♠J ♠Q ♠K | ♥4 ♥J ♥K ♠A ♠4 ♠5 ♠7 ♠8 ♠9 ♠10 |
| Second | ♥A ♥2 ♥5 ♥6 ♥7 ♥8 ♥J ♥Q ♥K ♠A ♠6 ♠7 ♠8 ♠J | ♥3 ♥4 ♥9 ♥10 ♠2 ♠3 ♠4 ♠5 ♠9 ♠10 ♠Q ♠K |
| Third | ♥2 ♥3 ♥4 ♥7 ♥J ♥Q ♠A ♠2 ♠5 ♠6 ♠7 ♠8 | ♥A ♥5 ♥6 ♥8 ♥9 ♥10 ♥K ♠3 ♠4 ♠9 ♠10 ♠J ♠Q ♠K |

### Secrecy

Today every player's browser receives the complete state of the world and every event. A god stored there could be read by anyone with a little skill.
Secret gods therefore stay in a separate table on the server. Each player only receives their own, and the reveal is the first public event about it.
The same applies to exports, the read-only link and backups given to others. HellMarch orders (M9) need the same mechanism, so it is built once.

### Further points

- Marks are counted from the chronicle. After an undo or a rollback, they are simply counted again.
- Objectives drawn after an undo must not change, otherwise players could look through the pile. The order of a pile is fixed at the start of an age, on the server.
- Whoever joins late draws from the remaining gods, if there are any. Gods of removed players are not replaced.
- The epilogue becomes a page of its own in the world book.
- A world with only one player can use the objectives. A god persona works too, but without the guessing.

## Not taken over

A vote for the most inspiring creation (+3 power) and titles for three fulfilled objectives: both bring back a winner.
Free naming as a reward: naming is already free in the app.
A few of the earlier objective ideas are left out because they overlap with others, such as the fall of an empire or a betrayal within an order.

## Before building

1. Play one round at the table with [table-rules.md](../table-rules.md).
2. Write down the marks of all ten gods and the objectives fulfilled per age.
3. Adjust marks, scale and rewards, then start with T-1003 (T-1002 is this trial).
