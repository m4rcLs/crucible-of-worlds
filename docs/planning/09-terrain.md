# Terrain, climate and alignment

## At a glance

Every hex has three independent values:

| Value | Number | Shown as | Changed by |
|---|---|---|---|
| **Terrain** | exactly one of 26 | the tile itself | Shape Land, Catastrophe |
| **Climate** | exactly one of 8 | an effect over the tile | Shape Climate, Catastrophe |
| **Alignment** | a number, normally 0 | dark veins or light over the tile | Purify and Corrupt Land |

Rivers, waterfalls, landmarks and names lie on top as additional features.

![Sample in the clean look](samples/map-clean.jpg)

![Sample in the atlas look](samples/map-atlas.jpg)

The animated, interactive version is [samples/tiles.html](samples/tiles.html). It sets the direction for the final artwork.

## Tiles

The model is the hand-drawn maps in the rulebook. All drawings are our own; nothing is copied. What we take over is the way of drawing:

- **A continuous landscape instead of separate tiles.** Symbols cross hex borders, so mountains become ranges and trees become closed forests. Nothing stops at the edge of a hex.
- **Coasts** are irregular ink lines with several contour lines running parallel in the water.
- **Forests** are densely packed round treetops. **Mountains** are jagged, with one hatched side. **Plains** stay almost empty.
- **The hex grid** is only a fine dotted line and can be switched off. When choosing a target, the hexes are always clearly visible.
- **Two looks at launch** with the same drawings: *clean* with soft watercolour, *atlas* as brown ink on parchment. Every player chooses for themselves.
- Each terrain is recognisable by its symbol alone, so it also works in the atlas look and with colour vision deficiency.
- The arrangement is random but fixed per world, so a map always looks the same for everyone and after every reload.

### The 26 terrains

| Terrain | German | Symbol | Traits |
|---|---|---|---|
| Sea | Meer | scattered waves, moving | water |
| Coast | Küste | contour lines and dotted shallows | water |
| Lake | See | shore with inner contour lines | water |
| Coral reef | Korallenriff | branching corals | water, fantasy |
| Grassland | Grasland | a few small tufts | fertile |
| Steppe | Steppe | many short horizontal lines | open |
| Forest | Wald | densely packed round treetops | fertile, cover |
| Jungle | Dschungel | palms | cover, rough |
| Enchanted forest | Zauberwald | trees with spiral crowns | cover, fantasy |
| Giant mushrooms | Riesenpilze | mushrooms | cover, fantasy |
| Swamp | Sumpf | reeds on ground lines, low mounds | rough |
| Hills | Hügel | rounded hills | high |
| Wooded hills | Waldhügel | hills with trees | high, cover |
| Mountains | Gebirge | jagged peaks | high, rough |
| High peaks | Hochgebirge | snow-capped peaks | high, impassable |
| Volcano | Vulkan | cone with lava and smoke | high, impassable |
| Canyon | Schlucht | winding gorge with a river | rough |
| Chasm | Abgrund | jagged black rift | impassable |
| Desert | Wüste | dunes with dots | barren, open |
| Salt flats | Salzebene | large cracked plates | barren, open |
| Wasteland | Ödland | cracked ground | barren |
| Ash land | Aschland | dead trees | barren |
| Tundra | Tundra | low mounds and dots | open |
| Glacier | Gletscher | ice front | barren, rough |
| Crystal fields | Kristallfelder | crystals | rough, fantasy |
| Floating islands | Schwebende Inseln | small islands that rise and sink | high, fantasy |

Traits link terrain with rules: *high* gives the defender the quick battle bonus for high ground, the others are used by the basic logic and the optional rules below.

## Climate

| Climate | German | Animated effect |
|---|---|---|
| Temperate | Gemäßigt | none |
| Heat | Hitze | rising, shimmering air |
| Drought | Dürre | cracked ground, dust drifting past |
| Rain | Regen | falling rain, dark clouds, rings where drops land |
| Fog | Nebel | banks of fog drifting through each other |
| Frost | Frost | ice crystals that glint now and then |
| Snow | Schnee | falling flakes swaying in the wind |
| Storm | Sturm | driving rain, dark clouds, occasional lightning |

**Neighbouring hexes with the same climate form one zone.** The effect runs across the hexes without a visible border inside, and only the outer edge is marked.
A zone can be named, for example "The Endless Rain". Selecting it shows its size and history.

## Alignment

One scale from chaotic to lawful. It replaces good and evil from the rulebook:

| Value | Alignment |
|---|---|
| −2 or lower | **Chaotic** |
| −1 to +1 | **Neutral** |
| +2 or higher | **Lawful** |

- **Corrupt** moves one step towards chaotic, **Purify** one step towards lawful.
- As in the rulebook, the value has no limit. A race starts at −1, 0 or +1 and is therefore always neutral at first.

### Who has an alignment

| Object | Start value | Changed by |
|---|---|---|
| Land | 0 | Purify and Corrupt Land |
| Race, city | race: chosen; city: from its race | Purify and Corrupt, as in the rulebook |
| Order, army | from its race | Purify and Corrupt at the cost for a city |
| Avatar | chosen: −2, 0 or +2 | Purify and Corrupt at the cost for a city |

- **Event** can move the alignment of its target one step instead of its usual effect.
- **Behaviour:** after certain deeds the app suggests a step, for example towards chaotic after breaking an alliance or ruining a city, towards lawful after founding an alliance
  or sparing a defeated avatar. It costs nothing. The GM confirms it, or the group by vote. Nothing changes without confirmation.
- After it is created, everything has its own value. If a race becomes chaotic, a city can stay lawful, which makes for good stories.

### Corrupted and purified land on the map

| Level | Value | Corrupted | Purified |
|---|---|---|---|
| 1 | ±1 | thin veins | a few rising lights |
| 2 | ±2 | branching veins, dark haze | more lights, golden glow |
| 3 | ±3 and beyond | thick veins reaching into neighbouring hexes, rising smoke | many bright lights |

The veins pulse slowly, and small lights travel through them. Even at level 3 the terrain underneath must stay recognisable.
Veins connect neighbouring corrupted hexes into one network. Beyond level 3 the look stays the same, and the hex panel shows the exact value.

## Forbidding terrains and climates

- Before the start, the **GM** marks terrains and climates as allowed or forbidden. Without a GM, the **group votes**, as with races.
- Forbidden ones do not appear in the generated map and cannot be created by any action. In the action panel they are hidden, and a note lists them.
- The default terrain and default climate must be allowed.
- An imported world keeps what it contains. Players just cannot create more of it.
- **Quick selection:** everything, realistic (no fantasy terrains), or the lobby's own choice.

## Rules

### Basic logic, always on

| Rule | Exception |
|---|---|
| No city on sea, reef, chasm or volcano | the player gives a reason, such as "city of the merfolk" |
| Armies cannot enter impassable terrain | the player gives a reason, such as "through the dwarven tunnels" |
| Armies cross sea only if their race has an advance for seafaring | the player gives a reason |

A reason is recorded in the chronicle, and others can object as usual. The app never blocks a good idea for good.

### Optional rules

Each rule can be switched on individually. All are **off** by default, because the rulebook does not have them. The values are starting values for playtesting.

| Rule | Effect |
|---|---|
| Fertile land | Cities on fertile terrain grow by themselves after 2 rounds instead of 3, on barren terrain not at all |
| Hard marching | Marches through rough terrain take 1 round longer |
| Home ground | +1 in battle on the terrain where the army's race began |
| Cover | +1 for the defender in terrain with cover |
| Harsh climate | No growth by itself in drought, frost and storm. Ships do not sail through storm |
| Fog of war | Attacks in fog: a tie is rerolled instead of going to the defender |
| Tainted ground | On corrupted land from level 2, chaotic armies and avatars get +1 and lawful ones −1. On purified land the other way round |
| Clash of values | An avatar leading an army of the opposite alignment gives −1. Commanding an order of the opposite alignment to its race costs +1 |
| Spreading land | Every 3 rounds, land at level 3 spreads one step to one random neighbouring hex |

Tooltips and the battle preview always name the rule behind a bonus.

## Animation

Everything runs in the browser on canvas, without videos or extra downloads.

| Topic | Approach |
|---|---|
| Structure | The landscape is drawn once and kept as an image. Only waves, smoke and effects are redrawn, up to 30 times per second |
| Large maps | Only zones on screen are animated. When zoomed far out, effects become simpler |
| Pace | Calm and steady, so that the map stays the focus. Rain and snow fall slowly |
| Weak devices | If the frame rate drops, the app reduces the number of particles, then switches to still effects |
| Battery | Pauses when the tab is in the background |
| Player's choice | Full, reduced or still. Starts still if the system asks for reduced motion |
| Lightning | One soft flash every few seconds at most, limited to the zone, never flickering |
| Same for everyone | Effects are decoration only. They never carry information that is not also in the hex panel |

**Checked with the sample:** 126 hexes with seven climate zones, corruption and purified land run at the intended 30 frames per second in the app's browser on your computer.
Tablets and the full 2,400 hexes have not been tested. That is why a speed test on a tablet comes first in M3 (T-314). If canvas is too slow there, only the effects layer moves to WebGL.

## Technical notes

- Symbols are placed by a random generator with the world's seed and drawn from back to front across all hexes.
- After a change, only the affected hexes and their neighbours are redrawn.
- Zones of climate and corruption are found by grouping neighbouring hexes, with soft outer edges.
- Climate and alignment layers can be hidden separately. The hex panel always names all three values in text.
