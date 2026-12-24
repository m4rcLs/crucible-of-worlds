# Battles

There are three ways to resolve a conflict. All of them deliver the same result, so the rest of the game does not need to know which was used.

| Mode | When | Release |
|---|---|---|
| Quick battle | Default, rulebook | 1.0 |
| Duel | Avatar against avatar, if avatar statistics are on | 1.0 |
| HellMarch | Army against army, if selected in the lobby | M9, tactical map M11 |

**Result of every battle:** winner, state of each army (ready, tired, scattered, destroyed), fate of the avatars, artifacts taken, and a report for the chronicle.

## Before the battle

1. An army is ordered to attack through Command Race, Command Order or an avatar.
2. The attack is pending for 1 round (see [pending actions](04-rule-extensions.md#pending-actions)).
3. On completion, the app gathers everyone involved:
   - No defending army: the city falls. The attacker chooses to occupy or ruin it (D-39).
   - Defending army present: battle in the selected mode.

## Quick battle

Both sides roll 2d6 and add their bonuses. The higher total wins. **The defender wins ties** (D-19).

| Bonus | Value | Suggested by the app when |
|---|---:|---|
| Useful technology | +1 each | the civilisation or city has an advance marked as military |
| High ground | +1 | the defender stands on *high* terrain and the attacker comes from lower ground |
| Wall | +1 | the defended city has one |
| Terrain or weather | +1 | an army has an advance that suits the hex, or an [optional rule](09-terrain.md#optional-rules) applies |
| Tiredness | −1 per battle | the army already fought in the same sequence |

Either side can propose adding or removing a bonus. If the other side does not agree, the GM or a vote decides. Only then are the dice rolled.

Chance that the attacker wins, depending on the difference in bonuses:

| Difference | −3 | −2 | −1 | 0 | +1 | +2 | +3 | +4 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Quick battle, 2d6 | 16 % | 24 % | 34 % | 44 % | 56 % | 66 % | 76 % | 84 % |

**Several armies:** each pairing is rolled separately. The attacker's armies fight in the order the attacker chooses.

**Afterwards:** the losing army is scattered. Scattered armies cannot act or defend. Their owner can reform them with Command City
or Command Race at half the normal cost, rounded up (D-58). The winner can pay the creation cost on the spot to destroy the army for good.

## Duels

Available when avatar statistics are on. Starts when an avatar challenges another in the same or a neighbouring hex, or when two avatars meet in a battle.

**3d6 + level + modifiers, highest total wins, defender wins ties.**

| Modifier | Value |
|---|---|
| Strength that applies | +1 each |
| Own weakness that applies | −1 each |
| Boon / bane | +1 / −1 each |
| Equipped artifact that applies | +1, or −1 if cursed |
| Army support | +1 if only this side has an army in the hex |

All modifiers together are limited to ±5, so that level and dice keep their weight. Chance that the challenger wins:

| Difference | −4 | −2 | 0 | +2 | +4 | +6 | +8 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Duel, 3d6 | 14 % | 28 % | 45 % | 64 % | 79 % | 90 % | 96 % |

A heroic avatar at level 2 has about a 14 % chance against a monstrous one at level 4 that also has two more advantages. Allies, boons and artifacts matter.

**Result by margin (D-50):**

| Margin | Result |
|---|---|
| 0–2 | The loser is driven off to a neighbouring hex |
| 3 or more | The winner decides: **spare**, **wound** (a bane for 2 rounds) or **slay** |

Spared and wounded avatars also retreat. In every case from a margin of 3, the winner may take one artifact, or all of them from a slain avatar.
If the winner is absent, the skipping rules apply and the loser is spared. Slain avatars can be resurrected.

## HellMarch mode

Based on *HellMarch, Volume 1* by AlchemicRaker (version 1.3). It was written for role-playing groups, so some parts are adapted.

**Its rules are implemented but never shown (D-68).** The site has no HellMarch tables, glossary or rule explanations. This document describes only our adaptation.
The working notes on the mechanics are in `docs/private/hellmarch-notes.md`, which Git ignores.
In the app the mode is called "Battles with orders" and is off by default.

### From the world to the battlefield

| Dawn of Worlds | HellMarch |
|---|---|
| Army | 12 to 28 troop figures, depending on city size and buildings |
| Technologies | Unlock troop types |
| Avatar | Hero with hit dice according to level and calling. Leads a unit |
| Monstrous avatar | A creature with hit dice equal to its level. Can have breath or fear |
| Hill, wall, forest | Advantages, cover, no charging |
| Scattered, destroyed | Result of morale and casualties |

**Raising an army.** The owner divides the budget into units of at least 4 figures. Light infantry is always available.

| Type | Unlocked by an advance such as | Share at most (D-51) |
|---|---|---:|
| Light infantry | none | 100 % |
| Archers | archery, hunting | 50 % |
| Medium infantry | bronze, smithing | 75 % |
| Heavy infantry | steel, armour smithing | 40 % |
| Polearms | formations, warfare | 50 % |
| Light / medium / heavy cavalry | horses, plus the matching armour | 40 % in total |

Shares instead of point values are deliberate. HellMarch advises against balancing with points, and an army should reflect the region it comes from.
Players can also accept a composition suggested by the app.
When an advance is granted, its owner can say which troops it brings. Otherwise the app goes by words in its name.

### A battle round, loose mode

There is no battlefield. Each unit receives an order, and both sides choose in secret at the same time. This also works asynchronously.

| Order | What players read |
|---|---|
| Charge | Strong attack. Risky, and impossible uphill or in rough terrain |
| Hold | Stand firm. Good for archers |
| Shoot | Ranged attack |
| Flank | Attack from the side. Slower, but strong if nobody blocks it |
| Guard | Protect another unit from charges and flanking |
| Rally | Brings a scattered unit back |
| Withdraw | Leaves the battle in good order |

Sequence:

1. **Initiative.** At the start both leaders roll 2d6 plus level. The side with initiative keeps it until one of its units fails a morale check.
2. **Orders** are revealed. Where they conflict, the side with initiative goes first.
3. **Heroes** act: attack a unit, challenge to a duel, or lead.
4. **Ranged attacks**, both sides at the same time.
5. **Melee**, both sides at the same time.
6. **Morale**, then check for the end of the battle.

### What players see

- **Before choosing:** an estimate for each order in words and as a bar: "good chance, heavy losses likely". The browser works it out by playing the round many times.
  It only uses what the player can see, never the opponent's secret orders.
- **Afterwards:** what happened, in one sentence per unit, with losses and dice. "The archers fell 5 riders. The rest of the riders fled."
- **Never:** tables, formulas or names of rules.

### End and return to the world

- The battle ends when one side has no units left that can fight, withdraws, or when the round limit is reached. In that case the defender has held.
- **Limit (D-51):** 1 to 6 rounds, default 6. At **0** there are no orders: the app plays the whole battle at once with the same dice and units.
- Half of the casualties recover. The rest is missing until the army is reinforced in a city.
  Reinforcing is the same order as reforming a scattered army and costs the same. Elsewhere, an army reforms with at least half its size.
- An army that withdraws completely in good order is not scattered. Defenders then move to a neighbouring hex.
- The losing army is scattered, the winner can pay to destroy it, exactly as in a quick battle.
- With both sides' consent, a running battle can be finished as a quick battle at any time.
- If a player is absent, the battle follows the lobby's skipping rules. Units without orders hold.
  Host or GM can go on without the orders of someone who is absent. The chronicle records it.
- Reasons that help a side can be changed until the first round is fought. Both sides then have to give their orders again.

### Tactical map (M11)

Movement, facing, formations, ranges, terrain, artillery and structures on a separate battlefield. It uses the same units, dice and morale.
Only the choice of orders changes, so M9 is not thrown away. How to make it understandable without showing rules is part of its own plan.
