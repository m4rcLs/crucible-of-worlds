# God personas and bonus objectives

Design for milestone M10. The rules themselves, with all gods and objectives, are in [table-rules.md](../table-rules.md).
They work without the app, and the app uses the same ones. This document holds the reasons, the numbers and how the app does it.

**Status:** built, as two options of a world that are off by default. The numbers have not been tried in a real game yet.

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
- **Honouring your own god** hardly pays: three marks bring about 2 power, while most actions that give them cost 2 to 10.
  The exception is an avatar's deed for 1 power, which is limited by "once per turn".
- **Long ages** still push the gods towards 10: with eight rounds the average is 6 to 10. That is acceptable, because it applies to everyone.
- **Objectives** bring at most one reward per turn. If half of all turns fulfil one, that is about 1.5 power per round on top of the usual 7.

What to watch when trying it out: Volath, Zorya and the gods of the Second Age may come away with too little, Cyrion with too much in a warlike group.

## In the app

Both parts are separate options of a world, off by default: "Secret gods" and "Bonus objectives". They can be switched when setting up a world.
Marks and rewards are lists in `src/lib/engine/gods.ts` and `goals.ts`, and a test compares them with [table-rules.md](../table-rules.md).

### On the screen

| What | Where |
|---|---|
| Choosing between two gods | A dialog at the start of an age. Closing it is allowed; without a choice, the first god counts when the round ends |
| Own god, marks of all ten gods, scale | Tab "Gods" beside the map |
| Which gods an action would honour | Above the button that carries out the action |
| Objectives | Above the list of powers. Those the current turn fulfils are highlighted and can be claimed |
| Prophecies | Tab "Gods" in the Third Age |
| Reveal | In the dialog that opens a new age, and in one of its own at the end |
| Epilogue | A page of its own in the world book, one god after the other. The lead can skip somebody |

### Settled while building

- Claiming an objective ends the free undo of the turn, because it uncovers a new card.
- The ground a world starts with does not count for "Endless land". Otherwise its grassland would be the largest landscape from the beginning.
- "Island chain": the two islands are at most four hexes apart. "Into the unknown": at least a tenth of width plus height of the map, but never less than four hexes.
- "Boom" accepts a new building if growing cities are switched off.
- Power from gods and objectives comes with the next dice and is not cut by the limit on saved power.
- Prophecies are marked as "come true" by any player after a question. Whoever disagrees says so in the chat; there is no vote.
- Continuing a finished world discards what is left of the epilogue.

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

Every player's browser receives the complete state of the world and every event. A god stored there could be read by anyone with a little skill.
The public state therefore only says which *places* of a shuffled pile a player drew. The order of the pile comes from a secret number per world, which
stays in the table `secret` on the server, like the choice between the two gods. Each player only receives their own gods, and the reveal is the first
public event about it. The read-only link and exports contain nothing secret. HellMarch orders (M9) can use the same mechanism.

### Further points

- Marks belong to the state of the world, so an undo or a rollback takes them back as well.
- The order of a pile is fixed on the server, so an undo cannot be used to look through it.
- Whoever joins late draws from the remaining gods, if there are any. Gods of removed players are not replaced.
- A world with only one player can use the objectives. A god persona works too, but without the guessing.

## At the table

The page `/table` holds the rules, one list per age, the tables for NPC gods and events (M16) and the tally sheet, in both languages.
It prints on seven pages of A4.
An ordinary deck of 52 cards and three dice are enough, so there are no printable cards of our own (D-94).
The lists come from the same data as the game, and a test compares their names and numbers with [table-rules.md](../table-rules.md).

## Not taken over

A vote for the most inspiring creation (+3 power) and titles for three fulfilled objectives: both bring back a winner.
Free naming as a reward: naming is already free in the app.
A few of the earlier objective ideas are left out because they overlap with others, such as the fall of an empire or a betrayal within an order.

## Still open

1. Try the numbers in a real game, at the table or in the app: marks of all ten gods and objectives fulfilled per age (T-1002).
2. Adjust marks, scale and rewards if needed, in the lists and in [table-rules.md](../table-rules.md) together.
