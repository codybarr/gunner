# Design direction: the gun is the game

Title: **Gunner** (was the working title *Brass & Soot*).

A top-down, two-dimensional rogue-lite gun game in the ink & cel style. You climb a
procedural tower through hordes. You always start with the same plain pistol, and every
checkpoint lets you rebuild it from a random offer of three parts. You play it for its
**systems, parts and progression**, not for a story. Use this file to come up with and judge
feature ideas. For how to build them (performance budgets, conventions, art style), see
`AGENTS.md`; for the first build, see `docs/spike-plan.md`.

**Decided by the user (2026-12-06):**

* Top-down 2D, rogue-lite, survival gun game, in the same ink & cel style as Echoes.
* **Horde style, not bullet hell.** Many bodies, few enemy bullets.
* Procedural maps that you climb through.
* One basic pistol at the start of every run. At each checkpoint you modify it from a random
  pool of three parts of different types.
* Enough variety in parts that replaying is fun.
* After so many checkpoints, the part you select is unlocked for good.
* On death you "smith" your gun: you start the next run with part attachments you have
  unlocked.
* Unlocked parts don't appear in the next run, so runs keep offering new things.

Everything else in this file is a proposal that follows from those lines. Numbers are
starting points and all of them are tunable.

## The north star

> **Progression is the content, not the reward for finishing the content.**
>
> Every mechanic should give the player something to **discover**, something to **master**, or
> something to **pursue**.

Test every proposed feature against this. If a feature does none of the three, cut it or
rethink it. If it does two or three, it's a strong candidate.

The player should set their own goals ("I want to stamp the Lingerer", "I want to see what
the bell shot does with split rounds", "I want to reach the crown with the bare pistol")
instead of taking them from a quest log. The game never has to explain why they should care.
Its systems give them reasons to.

## The one idea: one gun, rebuilt every run

There is no arsenal, no second weapon, no character level and no stat screen. There is one
gun with eight slots. Every bit of power and every change in how you play comes from a part
in a slot. That keeps the game narrow and deep:

* **A run is the story of one gun.** It starts as the plain pistol and ends as something
  nobody else has built.
* **A part changes how you play, not how big a number is** (see "Parts should change how
  you play").
* **Parts combine.** A part does one simple thing to a shot, a bullet, a hit, a reload or
  your body. Play comes from what three or four simple things do together.
* **Dying is progress.** A run that ends at a proof bench leaves a stamped part behind, and
  the next run starts from a different gun.

## A run

```
smithy → floor 1 → bench → floor 2 → bench → floor 3 (boss) → PROOF bench → floor 4 → …
            ↑ horde rooms ↑                                        ↑ the pick here is kept for good
death, anywhere → smithy (fit stamped parts to the starting pistol) → new run
```

1. **A floor** is a small procedural map of big rooms (see "Procedural floors"). You enter a
   room, the doors shut, and a horde comes in waves from marked vents. Clear it and the
   doors open. The rooms form one path, and the stair up is in the last of them.
2. **The bench is the checkpoint.** It stands on the landing between two floors. Nothing
   attacks you there. It lays out **three parts, each for a different slot**. Take one, or
   take none and patch yourself up (heal 2 pips).
3. **Climb.** The next floor is larger, denser and brings new kinds of enemy.
4. **Every third bench is a proof bench** (see "Stamping"). The part you take there is yours
   for good.
5. **You die, or you reach the crown.** Either way you go to the smithy, fit the starting
   pistol from what you have stamped, and go again. A new run should start within five
   seconds of dying.

The player's kit is small on purpose, so the gun carries the variety:

| Verb | Default |
| --- | --- |
| Move | WASD, eight directions, no inertia to speak of. |
| Aim and fire | Mouse. The plain pistol is semi-automatic: one click, one shot. |
| Reload | R, or automatically when empty. Reserve ammo is unlimited: the magazine and the reload are the rhythm, not a resource to hoard. |
| Dash | Space. A short slide with a moment of safety, on a cooldown. It gets you out of a corner; it doesn't let you ignore the horde. |
| Life | 6 pips. A touch or a blast costs 1 (a boss blow 2), then a second of safety. |

There is no XP bar and no level-up mid-fight. This is the line between this game and a
"survivors" game: power arrives only at a bench, as one considered choice, and never as a
menu in the middle of a horde.

## Horde, not bullet hell

**Decided by the user (2026-12-06).** The threat is being surrounded, not reading a curtain
of bullets. Rules that keep it that way:

* **Bodies are the danger.** Most enemies hurt by touch. A room is lost by being cornered.
* **Enemy shots are rare, slow and aimed at the ground.** A ranged enemy marks where its
  shot will land before it lands. At most `enemies.maxProjectiles` (8) enemy projectiles
  exist at once, in the whole room.
* **Every attack that isn't a walk has a tell**: a vermilion mark on the ground (a circle, a
  line) and a wind-up pose, at least 0.6 s long. Vermilion means "this will hurt you" and is
  used for nothing else (see "Ink & cel in 2D").
* **Enemies hurt each other.** A blast or a charge doesn't care whose side it's on. Leading
  a Ramhorn through a pack of Drudges is the intended play.
* **Difficulty grows by count and mix, not by health.** A later floor has more bodies and
  nastier combinations. Enemy health climbs slowly, because a gun that can't kill a basic
  enemy in a few hits isn't fun.
* **Tune for a person.** A typical player with a sensible gun should clear the first act
  on most runs. Later acts ask for a build.

## The gun

### Slots

Eight slots, one part in each. Each slot answers **one question**, so parts in the same slot
compete with each other and parts in different slots combine.

| Slot | The verb it owns | Plain pistol |
| --- | --- | --- |
| **Barrel** | The form a shot takes: pellets, a ring blade, sawblades, rockets, a rail. | One bullet, straight. |
| **Action** | How it fires: spin-up, burst, charge, a beat, overdrive. | Once per click. |
| **Magazine** | The reload as an event: a grenade, a nova, a lightning discharge, a frost purge, a salvo. | 8 rounds, 1.1 s reload. |
| **Round** | The payload: fire, frost, splits, bomblets, singularities. | Damage, a little knockback. |
| **Muzzle** | What happens at the muzzle: a shockwave, a blast, a flame cone, a tesla bolt, a mortar. | Nothing. |
| **Sight** | Targeting: homing, paint, missile locks, called strikes, executions. | None. |
| **Grip** | The dash as a verb: a fire trail, a stomp, a blink, mines, a ring of shot. | A plain dash. |
| **Charm** | Company and auras: orbit saws, a lightning halo, a drone, a hive, the ghost gun. | None. |

Why these eight: they follow a bullet's life in order (trigger → magazine → barrel → muzzle →
hit), plus targeting (sight), the dash (grip) and the company you keep (charm). Every part owns
one loud verb you can see from across the room; percentages only ever ride along as costs. A new part
always has an obvious home, and two parts that would cancel each other out usually end up
in the same slot, where you can only have one.

* **One part per slot.** Taking a part for a filled slot **replaces** the old one, and the
  old one is gone for the run. Late benches are real choices: the Scattermouth that carried
  you for four floors, or the Organ Pipes on offer now.
* **The bench shows what a part replaces** and, plainly, what changes: "5 pellets → 1
  bullet", not a list of percentages.
* **Order is fixed.** Parts apply in slot order, so the same parts always make the same
  gun. Nothing depends on the order you found them in.

### The offer of three

**Decided by the user (2026-12-06):** three offers, of different types.

* An offer is **three parts from three different slots**.
* Never offered: a part already on the gun, and any part you fitted at the smithy for this
  run (see "Stamping").
* Empty slots count double when the slots are drawn, so early benches fill the gun out and
  late benches ask you to give something up.
* Within a slot, rarity is rolled by depth (below). A part you were shown and passed on
  this run comes up half as often.
* **Take none: patch up.** Heals 2 pips. A bench is never a dead stop.
* **Brass** (dropped by the horde) buys a reroll of the three. The first costs 15 and each
  one after costs more. Brass has no other use for now.
* Offers come from the run's seed, so the same seed gives the same benches.

### Rarity

Rarity says **how far a part bends the rules**, not how big its numbers are.

| Rarity | What it is | Share at floor 1 → floor 9 |
| --- | --- | --- |
| **Stock** | One clean change with a mild cost. You understand it in one shot. | 70% → 40% |
| **Tooled** | A new behaviour, with a real cost. A build can start here. | 25% → 40% |
| **Signed** | A maker's one-off. It changes what the gun *is*. Never offered on floor 1. | 5% → 20% |

A signed part must be recognisable the moment it is laid on the bench: a maker's mark, its
own sound, a brass-ruled card. One shared "you found something" signal doesn't do this.

### Parts should change how you play

Avoid a spreadsheet of small stat increases. No part is "+5% damage". A part should:

* **Do one thing you can see** in the first shot after fitting it.
* **Trade something away**, so it isn't simply better than the alternatives. Stock parts
  have mild costs; tooled and signed parts have costs you play around.
* **Not rank above the others in its slot.** Each opens a style of play.
* **Combine.** A part works on the same shared things as every other part (shots, bullets,
  hits, reloads, statuses), so it meets the others without special cases.

### How parts combine

Three layers, from cheapest to most authored:

1. **Bullets are data, and children inherit.** A bullet carries its own damage, pierce,
   bounces, element and flags. Anything a part spawns (a split, a fragment, a nova, the
   Second Hand's copy) is a real bullet that inherits the round and muzzle behaviour of the
   gun. So "split on hit" and "arc to neighbours" stack without either knowing about the
   other. A generation cap (a child of a child stops splitting) and a bullet cap keep it
   inside the frame budget.
2. **Statuses react.** Four statuses on enemies, each with one reaction:

   | Status | Does | Reacts |
   | --- | --- | --- |
   | **Burn** | Damage over time; a burning enemy that dies lights its neighbours. | **Quench:** chilling a burning enemy ends both in a steam burst that hurts everything near. |
   | **Chill** | Slows; four stacks freeze for 1.5 s; a frozen enemy shatters on death into chilling shards. | Shock on a frozen enemy jumps twice as far. |
   | **Shock** | The next hit on it arcs to two neighbours. | Arcs light burning ground. |
   | **Soot mark** | Takes +50%; homing and arcs prefer it; passes on when its bearer dies. | Any crit on a marked enemy spreads the mark. |

   The elements are spread across slots on purpose: fire comes from Cinder Rounds, the Flamer
   Nozzle, Cinder Heels and called strikes; frost from Rime Rounds and the Frost Purge;
   lightning from the Tesla Coil, Leyden Jar, Tesla Halo, Blink Coil, Mine Spurs and Strike
   Caller; paint from the Soot Painter and Lock-on Pod. So a burning, frozen, shocked horde is
   always a build away. Reactions are something you arrange from two slots, not something one
   part hands you.
3. **Hallmarks: named combinations.** Certain sets of parts strike a **hallmark**: a named
   bonus rule that exists only while all of them are on the gun (the runeword idea). The
   game doesn't list them. The first time you assemble one it is struck with its own sound
   and written in the smithy's ledger. Hallmarks are the game's **Knowledge** progression:
   a player who knows them reads a bench differently.

### Synergy examples

Written for illustration, not balanced.

* **Emergent, no special code: the shrapnel storm.** *Ripper* (a six-round sweeping burst) +
  *Seedshot* (every hit splits in three) + *Cluster Rounds* (a bullet that stops scatters
  bomblets). Children inherit, so every split ends in its own bomblets: one click carpets the
  front rank. The cost is real: a long beat of nothing after each burst, and weak splits
  against a single Bulwark.
* **A reaction you arrange: the quench engine.** *Flamer Nozzle* (a cone of fire every shot) +
  *Frost Purge* (a reload freezes everything within four tiles). Let them close, burn the
  crowd, then reload: every frozen, burning body bursts into steam. You fight at arm's length
  and walk at half speed while the purge runs.
* **A hallmark: Storm Front.** *Thunder Rail* (an instant beam through everything) + *Tesla
  Coil* (a chaining bolt every shot). Struck together, every body the rail pierces throws
  lightning to two neighbours: a corridor of Drudges lights up end to end. The rail is slow
  and the magazine small, so open flanks still bite.

### Starting parts (40)

One line each. *Cost in italics.* S = stock, T = tooled, G = signed. Names are ours.
Every part does something you can see from across the room: a beam, a bolt, a blade, a blast.

**Barrel: the form a shot takes**

| Part | | Does |
| --- | --- | --- |
| Buckmaw | S | Six pellets in a wide fan that hurl the front rank of the horde back. *Each pellet does 40%; range is short.* |
| Hookbore | S | Throws a spinning ring blade that carves out in a teardrop and comes home, cutting everything on both legs. *Fires 30% slower, and nothing flies straight any more.* |
| Sawmill | T | Launches heavy sawblades that grind through the horde and ricochet off walls three times. *Saws are slow, and the gun fires 40% slower.* |
| Rocket Rack | T | Every shot is a micro-rocket: it leaves slow, roars up to speed, swerves toward the horde and bursts on impact. *Each rocket uses two rounds, and a burst at your feet hurts you.* |
| Thunder Rail | G | Every shot is a rail: an instant beam that pierces everything to the wall. *Fires less than half as fast, from a magazine half the size.* |

**Action: how it fires**

| Part | | Does |
| --- | --- | --- |
| Gatling Crank | S | Hold to fire. The barrels spin up from a crawl to a roaring stream of lead in a second and a half. *Each round does 65%, and the stream sprays wider at full spin.* |
| Ripper | S | A click rips six rounds in a tenth of a second, sweeping across the horde in a fan. *Then a long beat of nothing.* |
| Capacitor Coil | T | Hold to charge for a second. A full charge looses a crackling rail beam: five times the damage, through everything. *A tap does 60%.* |
| Drumfire | T | The gun fires itself on a fast beat while you hold. Every fourth beat it also rings out twelve rounds all around you. *You don't choose the moment.* |
| Overdrive Boiler | G | Hold to fire; the gun heats as it fires. At full heat it roars into overdrive for 3 s: three times the rate, every round piercing. Then it vents a nova of steam and shot. *The vent locks the gun for a second.* |

**Magazine: the reload is an event**

| Part | | Does |
| --- | --- | --- |
| Grenade Mag | S | Reloading lobs the old magazine at the cursor as a grenade. The more rounds left in it, the bigger the blast. *The magazine is a quarter smaller.* |
| Kettle Drum | S | Every reload looses a ring of sixteen of your rounds all around you. *Reloads take 30% longer.* |
| Leyden Jar | T | Every round you fire charges the jar. Reloading discharges it: a bolt leaps to one enemy per round spent, and each bolt chains on twice. *Reloads take 20% longer.* |
| Frost Purge | T | Reloading vents liquid frost: everything within four tiles freezes solid. *Reloads take 50% longer, and you walk at half speed while they run.* |
| Salvo Magazine | G | Every reload launches a homing rocket for each round spent, up to twelve, and each one bursts. *Reloads take twice as long.* |

**Round: the payload**

| Part | | Does |
| --- | --- | --- |
| Cinder Rounds | S | Hits set enemies burning, and the burning die in a burst that lights their neighbours. *Less damage up front.* |
| Rime Rounds | S | Hits chill. Four stacks freeze solid, and the frozen shatter into ice shards. *Less knockback: they keep coming, slowly.* |
| Seedshot | T | Every hit splits the bullet into three that fly on and carry everything it carried. *Each split does 35%.* |
| Cluster Rounds | T | Wherever a bullet stops it bursts open, scattering four bomblets that each go off. *A direct hit does 25% less, and range is a fifth shorter.* |
| Singularity Rounds | G | Where a bullet stops it tears open a singularity that drags the horde into a knot for a second, then bursts. *Bullets do 30% less, and one shot opens one singularity at most.* |

**Muzzle: what happens at the muzzle**

| Part | | Does |
| --- | --- | --- |
| Concussion Bell | S | Every shot also booms out a shockwave cone that hurls back and staggers whatever stands close in front. *It shoves you back too.* |
| Blast Cap | S | Every bullet goes off in a blast where it stops: a wall, the end of its range, its last body. *Range is a third shorter. A blast at your feet hurts you.* |
| Flamer Nozzle | T | Every shot also roars out a cone of flame that sets alight everything it licks. *Bullets fly a fifth shorter.* |
| Tesla Coil | T | Every shot looses a bolt of lightning from the muzzle that chains through up to five enemies, shocking each. *Bullets do 20% less.* |
| Siege Mortar | G | Every third shot also lobs a mortar shell at the cursor, over walls and heads, landing in a huge blast. *A shell that lands at your feet hurts you, and your bullets fly a fifth shorter.* |

**Sight: targeting**

| Part | | Does |
| --- | --- | --- |
| Seeker Lens | S | Bullets hunt: they swerve hard into the nearest enemy, painted ones first. *Bullets fly 25% slower.* |
| Soot Painter | S | The three enemies nearest the cursor are painted: they take +50%, bullets and lightning go for them first, and the paint passes on when they die. *Unpainted enemies take 15% less.* |
| Lock-on Pod | T | Sweep the cursor over the horde to lock up to four enemies. Every fifth shot launches a rocket at each lock. *Bullets do 10% less.* |
| Strike Caller | T | While you fire, every 3 s the ground under the cursor is called in: a brass ring, then a lance of lightning from the sky that blasts it and leaves it burning. *Your own bullets do 15% less.* |
| Executioner's Leaf | G | Any hit kills an enemy under a quarter of its life, and the executed burst into six shards of your rounds. *Enemies above three quarters take half damage.* |

**Grip: the dash is a verb**

| Part | | Does |
| --- | --- | --- |
| Cinder Heels | S | Your dash runs a third longer and leaves a trail of burning ground behind it. *The dash comes back 20% slower.* |
| Thunder Stomp | S | Your dash lands in a stomp: a shockwave that hurls back and stuns everything within two and a half tiles. *The dash's moment of safety is halved.* |
| Blink Coil | T | Your dash is a blink: you vanish and reappear five tiles on, and lightning strikes everything along the line. *The dash comes back 30% slower.* |
| Mine Spurs | T | Every dash scatters three shock mines behind you. Anything that touches one sets it off in a crackling blast. *The dash comes back 25% slower.* |
| Storm Step | G | Your dash comes back twice as fast, and every dash fires a ring of twelve of your rounds. *The dash's moment of safety is a third as long.* |

**Charm: company and auras**

| Part | | Does |
| --- | --- | --- |
| Orbit Saws | S | Two sawblades circle you, grinding whatever they touch. *You walk 10% slower.* |
| Tesla Halo | S | Every 0.7 s lightning leaps from you to the two nearest enemies, and chains on once more. *One pip less of life.* |
| Clockwork Drone | T | A clockwork drone hovers at your shoulder and fires your own rounds at the nearest enemy, three times a second. *Your own shots do 15% less.* |
| Brass Hive | T | Every kill lets loose a clockwork bee that hunts the horde and stings through two bodies. Up to twelve fly at once. *Your own shots do 10% less.* |
| Second Hand | G | The ghost of your gun circles you and repeats every shot 0.4 s later at half damage. *Your own shots do 25% less.* |

**Hallmarks** (hidden until struck):

| Hallmark | Parts | Rule while struck |
| --- | --- | --- |
| Storm Front | Thunder Rail + Tesla Coil | Every enemy a rail pierces throws lightning to two of its neighbours. |
| Event Horizon | Singularity Rounds + Siege Mortar | Mortar shells tear open a singularity three times the size that drags in half the room, then bursts for triple. |
| Sawstorm | Sawmill + Orbit Saws | A fired saw that runs out of flight swings round and joins your orbit for 3 s: a whirling wall of blades. |
| Steam Engine | Flamer Nozzle + Rime Rounds | Steam bursts are twice the size and twice as hot. |
| Thunderdome | Tesla Halo + Thunder Stomp | Every stomp is also a ring of lightning: a bolt to every enemy within five tiles. |
| Hive Mind | Brass Hive + Soot Painter | Bees live twice as long, hunt painted enemies first, and paint everything they sting. |
| Overclock | Overdrive Boiler + Tesla Coil | In overdrive the coil throws a bolt with every round, chaining twice as far and twice as long. |

## Stamping: unlocking a part for good

**Decided by the user (2026-12-06):** after so many checkpoints you permanently unlock the
part you select; on death you smith your gun with what you've unlocked; unlocked parts don't
appear in the next run.

The proposal that makes that concrete:

* **Every third bench of a run is a proof bench** (benches 3, 6, 9: `meta.proofEvery = 3`,
  tunable, **the user's call**). It looks different (brass-ruled, a proof stamp on the
  block) and you can see it coming on the floor counter.
* **The part you take at a proof bench is stamped.** It goes on the gun like any other
  part, and it is also unlocked for good, saved at that moment. Dying on the next floor
  doesn't take it back.
* **A proof bench only offers parts you haven't stamped**, while any are left, so a proof
  is never wasted on something you own. Patching up instead of taking a part forfeits the
  stamp.
* The floor before a proof bench ends in the act's boss. A stamp is earned.
* A full climb of nine floors gives at most three stamps. Forty parts is at least fourteen
  good runs, and far more in practice. That's the long pursuit.

### The smithy

Where you land on death, and before the first run.

* **The plain pistol on the block, its eight slots, and a rack of every stamped part.**
  Click a part to fit it, click a slot to clear it. Unstamped parts show as empty outlines
  on the rack, grouped by slot, so you can see how much is still out there, not what.
* **Fitting limit.** The starting pistol carries at most `meta.fitCap` stamped parts: **2**
  at first, **+1 the first time you beat each act's boss**, to a maximum of **4** of the 8
  slots. At least half the gun is always found on the climb. (Tunable, the user's call.)
* **The ledger**: hallmarks struck, the best floor reached, each part's count of runs.
* One button: **Climb.**

### Fitted parts leave the pool

**A part you fit at the smithy is not offered at any bench in that run.** (It also can't
be, because it starts on the gun.) If you later replace it on the climb, it's still gone
for that run.

This is the engine of replay. The parts you know best are the ones you start with, so the
benches are made of parts you know less well. Your favourite build becomes the floor you
start from, not the thing you rebuild every run.

Read strictly, the user's line could also mean that *every* stamped part leaves the pool,
fitted or not. This file takes the narrower reading (only fitted parts leave) because the
strict one makes a stamped part you didn't fit unreachable for the whole run. See "Open
questions".

**When pools run thin.** With 40 parts and at most 4 fitted this doesn't happen yet, but
the rules must hold when it does (a proof bench late in a save, a slot with few parts):

1. A slot with nothing eligible is left out of the draw.
2. If fewer than three slots have something, the empty places are filled with a **temper**:
   one step up for a part already on the gun (more of its own effect, three steps at most).
3. A proof bench with nothing unstamped left to offer becomes a **master's bench**: it
   offers stamped parts as usual and its reward is undecided (see "Open questions").

## Six pillars

| Pillar | What it's for | Question to ask of an idea |
| --- | --- | --- |
| **Itemization** | Parts worth hunting for. | Is there a part here someone would run ten climbs to stamp? |
| **Progression** | Time spent feels like it matters. | What does the player have after this run that they didn't have before? |
| **Discovery** | Parts, hallmarks, reactions and rooms to uncover. | Is anything hidden, or does the UI just tell you? |
| **Build diversity** | Truly different ways to play. | Does this open a new way to shoot, or only make an old one better? |
| **Mastery** | Player skill counts alongside the gun. | Does a skilled player get more out of this than a careful one? |
| **Aspiration** | Always something just out of reach. | What can the player see now but not yet get? |

## Several kinds of progression

There is no character level. Run several kinds side by side, so stamping the last part
doesn't mean the game is used up:

* **The gun, this run**: what's in the eight slots. Lost on death.
* **Stamps**: parts unlocked for good.
* **The fitting limit**: how much of the gun you may bring.
* **The ledger**: hallmarks struck, the bestiary, the best floor.
* **Depth**: acts reached, bosses beaten, and what lies past the crown.
* **Knowledge**: which parts combine, which enemy to lead into which, where to stand. What
  the player learns, not what the save holds.

## Procedural floors

### What "climb" means

The setting is **the Flue**: a dead foundry built upward inside one enormous chimney. Each
floor is a level of it. You go up. The run's map is a column, and the floor counter is a
height. Mystery, not story: nobody explains the Flue, the benches or who signed the signed
parts.

A run is **nine floors in three acts**. An act has its own look, its own enemies added to
the mix, and a boss on its third floor.

| Act | Floors | Look | Adds |
| --- | --- | --- | --- |
| **The Ashpits** | 1-3 | Cold blue-grey stone, ash drifts, low vaults. | Drudges, Skitters, Ramhorns, Cinderpots. Boss: the Stoker. |
| **The Works** | 4-6 | Rust and warm iron, gantries, slag channels (ground that burns). | Bulwarks, Lobbers, Broodsacks. |
| **The Crown** | 7-9 | Pale brick, open sky through broken flue, wind. | Bellwethers, and every mix. |

### Layout: a single path, never a maze

**Decided by the user (2026-12-06): floors are one chain of rooms from the start to the
stair.** No side rooms, branches, dead ends or loops, and no labyrinth inside a room. You
always know which way is forward.

* A floor is a **chain**: start, then the horde rooms, then the stair room (4 rooms on
  floor 1, `floor.roomsBase + floor.roomsPerFloor × depth`, up to 6 on floor 9). Each room
  has one entrance and one exit (the start and the stair one door each); doors exist only on
  the path.
* **The path climbs.** Each next room is either above the last or onward to one side
  (right or left, chosen per floor), never back down or back across. Turns are allowed
  (`floor.turnChance`), but a room's edges never move backwards, so the chain reads as one
  direction and no room can touch any but its two neighbours. At most `floor.stepsMax` steps
  go each way, which keeps the floor inside 192 × 160 tiles.
* Rooms are joined by **short straight corridors**, one doorway (3 tiles) wide and
  `floor.gapMin`..`floor.gapMax` (2-6) tiles long.
* Each room is made by a **room generator** with parameters, not by a fixed template: open
  hall (sometimes with low walls), pillared hall, ring (a hall round a solid core), cross,
  and a cave arena (a rounded blob filling the room with rock clusters for cover). A
  generator plus a seed gives a room; five generators give floors that don't repeat.
* **Every room is one open space with obstacles as cover, never corridors.** No gap
  anywhere on the floor is narrower than 3 tiles, every room's floor is one connected area
  of at least half its interior, and nothing walkable lies outside the rooms and the
  corridors between consecutive rooms (all checked over 1,500 floors in `tests/floor.test.ts`).
* Rooms are **big**: 24 × 16 to 40 × 28 tiles. A horde needs space to be a horde, and
  kiting needs somewhere to go.
* The whole floor is one tile grid. Movement, bullets and the enemies' pathfinding all read
  it.

Room kinds:

| Kind | What happens |
| --- | --- |
| Start | Empty. A breath, and a look at the gun. |
| Horde | Doors shut. Two to four waves pour from marked vents. Doors open when it's clear. |
| Cache | The last horde room before the stair: a harder horde (`floor.cacheBudgetMult`), and a brass cache and a life pip when it clears, a breather before the stair fight. (This is the old optional side room's reward, moved onto the path; `side` stays in the `RoomKind` type but is never generated.) |
| Stair | The last room. On a boss floor it's the arena. The stair opens when it's clear and leads to the bench. |

### How difficulty scales

Each horde room has a **threat budget**: `floor.budgetBase + floor.budgetPerFloor × depth`,
split over its waves. Each enemy kind has a cost and a first floor. The spawner spends the
budget on a weighted mix.

* Depth raises the **budget** (more bodies), the **mix** (new kinds, nastier pairs), the
  number of waves and rooms, and the chance of a **slagged** enemy (an elite: larger, glows,
  drops more brass).
* Enemy health rises about 10% a floor. Count does the rest.
* The number alive at once is capped (`enemies.maxAlive`, 300 for now). The cap is the
  frame budget, and the spawner holds the rest of a wave back until there's room.
* The pace between waves is a breath of two seconds, not a break.

## Enemies

Eight kinds. Each has one job in the horde, one silhouette and one tell. The names are ours.

| Enemy | Job | Behaviour and tell | Cost |
| --- | --- | --- | --- |
| **Drudge** | The body of the horde. | Walks at you. Slow, a few hits to kill. No tell needed. | 1 |
| **Skitter** | Speed and numbers. | Small and fast, comes in packs of six to ten, weaves as it runs. One hit. | 0.5 |
| **Ramhorn** | Breaks your line. | Stops, lowers its head, a vermilion line shows its path for 0.7 s, then it charges. Tramples other enemies. Stunned for a second if it hits a wall. | 4 |
| **Cinderpot** | Punishes standing still, rewards aim. | Waddles up, swells with a growing vermilion ring, bursts. Shot dead, it bursts where it stands, and the blast burns the horde round it. | 3 |
| **Bulwark** | A wall that walks. | Slow, with a slag plate in front that stops bullets. Flank it, pierce it, or bounce a shot round it. | 5 |
| **Lobber** | The one that shoots. | Keeps its distance and lobs a slow clot that lands on a marked circle and leaves burning ground for a few seconds. It denies space, it doesn't snipe. | 4 |
| **Broodsack** | A clock on the room. | Roots near a vent and drops Skitters every few seconds until you kill it. | 6 |
| **Bellwether** | Makes everything else worse. | Hangs at the back and rings. Enemies inside its ring move 40% faster. Kill it first, if you can reach it. | 5 |

Only the Lobber makes projectiles, and the spawner limits how many Lobbers are alive.

### Boss of the first act: the Stoker

A furnace-keeper three tiles wide, in a round arena with six furnace doors in the wall.

* **It's a horde fight with a centre**, not a bullet pattern. The furnace doors open in
  turn and pour Drudges and Skitters. The Stoker is why you can't simply kite them.
* **Shovel:** it flings coals that land on marked circles and leave burning ground. They
  burn its own horde too.
* **Charge:** a long vermilion line, then it comes like a Ramhorn. If it hits the wall it
  staggers, and the glowing grate on its back is open for four seconds. Hits there do
  triple damage.
* **At half life** two doors stay open for good.
* It's a build check more than a reflex check. A gun with any answer to crowds makes it
  comfortable. The bare pistol can do it, slowly.

Then the stair, and the first proof bench.

## Ink & cel in 2D

The house style (see Echoes' README, "Art style: ink & cel"): flat or banded cel colour,
hard-edged forms, dark ink outlines, one bright accent, no PBR polish. In top-down 2D that
becomes:

* **Three-quarter top-down view.** Bodies are drawn as if seen from above and in front.
  They **never rotate**: they flip left or right. Only guns, bullets and marks rotate.
* **Two tones and a line.** Every body is a flat base colour, one hard-edged shade shape on
  the lower right (the light always comes from the upper left), and a dark ink outline of
  even weight. Metal gets one hard highlight. No gradients, no soft shadows, no glow.
  Things that rotate are drawn in one flat tone so the light never contradicts itself.
* **Hard edges everywhere.** Sprites are cut out, not blended. Shadows are hard flat
  ellipses under feet.
* **The world is muted, the bodies are dark.** Floors and walls are low-contrast banded
  colour from the act's palette. The horde is soot: near-black bodies with one pale mark
  each (a mask, a horn, a plate), so a kind is read by silhouette at a glance, 300 at a
  time.
* **One bright accent: brass.** The gun, your bullets, casings, the benches and the parts
  are brass gold. Brass on the screen is always yours or for you.
* **One signal colour: ember vermilion.** It means "this will hurt you" and nothing else:
  ground tells, a swelling Cinderpot, a Lobber's clot, burning ground. This is a rule of
  play as much as of art, and it breaks "one accent" on purpose (see "Open questions").
* **Juice is ink.** Hits flash the body to flat white for two frames. Kills leave an ink
  splat on the floor that stays for the room. Muzzle flashes are hard brass stars, one
  frame. The screen shakes on a budget.

### How it's drawn: three.js, one instanced batch, a sprite sheet baked at boot

**Recommended: three.js with an orthographic camera, drawing instanced quads from a sprite
sheet the game draws itself at boot with Canvas2D.**

* **All art is code**, as Echoes' assets are Blender scripts. At boot each sprite (a
  Drudge, a bullet, a part's icon) is drawn onto one sheet with Canvas2D paths: fill the
  base, fill the shade shape, stroke the ink. The ink and the bands are *in the sprite*.
  Ink width and palette are config values, and changing them redraws the sheet.
* **At run time everything that moves is one instanced draw call** per layer: a position,
  a flip or rotation, a sheet rectangle, a tint and a flash per instance, written into
  typed arrays that are allocated once. About eight draw calls for the whole frame: floor,
  splats, shadows and ground marks, bodies, bullets, particles.
* **No sorting and no blending.** Because edges are hard, sprites are alpha-tested and
  write depth, with depth taken from their y. The GPU sorts them. This is where the style
  pays for itself.
* **The floor is one mesh built when the floor is generated**: tiles, wall tops, and ink
  lines along every wall edge.
* **No post pass by default.** Echoes' ink is a depth-edge post pass because its world is
  3D. Here the ink is baked, so there is nothing for a post pass to find. One optional
  pass (paper grain, a hard vignette) can be measured later.

Why not the others:

* **Canvas2D throughout** is the fastest to write and outlines are one `stroke()`. But
  every sprite is a state change and a draw on the CPU, a white hit-flash needs a second
  copy of every sprite, and 300 enemies + 500 bullets + particles + splats leaves no
  headroom at 60 fps. Its best feature, easy outlined drawing, is kept by baking the sheet
  with it.
* **Raw WebGL2** would be as fast as three.js here, but we would write the boilerplate
  three already has, and lose the shared tooling.
* **Echoes' own 3D pipeline** (cel-patched materials, depth-edge ink) under an
  orthographic camera would share the most code, but it needs 3D assets and pays for
  lighting and a full-screen pass to draw what is, from above, a flat picture.

three.js keeps the dependencies, the tuning panel, the headless screenshot and bench
scripts and the agents' habits the same as Echoes.

### The frame budget

60 fps is a hard requirement (`AGENTS.md`). Targets for the worst room (300 enemies, 600
bullets, 1,000 particles), to be measured in the spike and then held:

| | Budget |
| --- | --- |
| Whole frame | ≤ 16.7 ms median, no regular spikes |
| Simulation (JS) | ≤ 4 ms |
| Render (GPU) | ≤ 4 ms |
| Draw calls | ≤ 16 |
| Allocations in the frame | none |

How the simulation stays inside it: every enemy, bullet, mark and pickup lives in typed
arrays of fixed size (no objects, no garbage). Enemies find you with one flow field per
room, recomputed a few times a second, not a path each. Neighbours are found with a spatial
hash. Splits, arcs and novas are capped per shot and by the size of the bullet pool. A
part that would need per-bullet, per-frame script is redesigned as a bullet flag.

## Sessions of every length

It's a browser game, so every session length has something worth doing:

| Session | Something worth doing |
| --- | --- |
| 5 minutes | One floor and one bench. |
| 15 minutes | An act: three floors, the boss, a proof bench, a stamp. |
| 40 minutes | A whole climb. |
| 1 hour | Three or four runs chasing one hallmark. |
| 100 hours | Every part stamped, every hallmark struck, whatever lies past the crown. |

Hundreds of hours don't need hundreds of hours of handmade content. They need **systems that
interact in enough interesting ways** to produce that much play. Forty parts in eight slots
is already more guns than anyone will build.

## Mystery, not story

No dialogue, no cutscenes, no quest markers. Atmosphere and a sense of place stay. Who
built the Flue, why the benches still work and whose names are on the signed parts are for
the player to piece together from what parts are called, what the rooms look like and what
the ledger fills in. Hallmarks are the model: nothing tells you they exist until you strike
one.

## Games to study for their mechanics

Take the mechanic, never the names, characters, guns, art or UI (see `AGENTS.md`).

| Game | Worth studying for |
| --- | --- |
| Enter the Gungeon | Room-by-room gunplay from above, the dodge, how a gun's feel is built. |
| Vampire Survivors, Brotato | Horde pacing, readable crowds, how many bodies a screen can hold. |
| Noita | Simple parts on a shared bullet model that interact in unplanned ways. |
| Diablo II | Runewords: named combinations of plain pieces. Uniques you recognise. |
| Hades | A choice of a few offers after every room; unlocks between runs that widen runs instead of only strengthening them. |
| Nuclear Throne | Speed, weight and screen shake; a run that restarts in seconds. |
| Slay the Spire | A choice of three; a run seed; "take none" as a real option. |
| Risk of Rain 2 | Items that stack into something absurd; difficulty that rises with time. |
| Path of Exile | A build made round one item. |
| Echoes (ours) | The house style and rules; the echo, which the Second Hand borrows. |

## Decided by the user (2026-12-06)

* **Proof bench every 3rd bench** (`meta.proofEvery = 3`).
* **Only parts fitted for this run leave its pools.** Stamped but unfitted parts can still be
  offered.
* **Fitting limit starts at 2**, growing to 4 of 8 from bosses (start with this, revisit after
  play).
* **Replace, don't stack:** one part per slot; a new part replaces the old.
* **Run length:** nine floors in three acts, as proposed. Whether there's an endless climb
  after the crown is still open; decide after playing.
* **Vermilion stays** as the one danger colour beside the brass accent.

* **Art direction: the mood of style mock B** ("neon soot, shonen action", `/mock/b`,
  `src/mock/b/NOTES.md`): anime cel, violet-black world, neon magenta/cyan/acid, brass for
  yours, vermilion only for tells, impact frames and sound-effect lettering, no blur or
  gradients. Decided 2026-12-06.
* **Floors are a single path, never a maze.** One chain of rooms from start to stair, no side
  branches or dead ends; you always know which way is forward. Decided 2026-12-06.

## Open questions (the user's call)

1. **Run end:** an endless climb or harder repeats after the crown?
2. **What a master's bench gives** once everything is stamped (a fifth fitting, a temper
   that lasts, looks for the gun).
3. **The setting and the title.** The Flue and soot hordes are proposals; the title is settled as "Gunner".
4. **Brass.** Proposed: rerolls only. A shop, or spending brass at the smithy, is a bigger
   meta game and a different one.
5. **Controller and touch.** Proposed: keyboard and mouse first; twin-stick later.
6. **Sound.** Echoes synthesises its sound. A gun game lives on its gun's sound, and it's
   out of the spike.

## Building these ideas

Ideas from this file still follow `AGENTS.md`. Splits, arcs, novas and blasts are per-frame
work. Measure them with `bun run bench`, use the fixed pools, and put every number in
`src/config.ts` so it shows in the tuning panel. Before anything expensive is built, give
the user the cost and a cheaper version.
