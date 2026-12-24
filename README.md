# Anarchaeology: Theory

How Anarchy Online's combat numbers work, measured in game. Served at https://anarchaeology.github.io/theory/, one
section of [Anarchaeology](https://anarchaeology.github.io/).

Plain static files, no build step.

| File | What it is |
|---|---|
| `index.html` | the section's front page: one row per page, and the section's one footer. A new page needs its row here and its lines in `llms.txt` |
| `ar-multiplier.html`, `ar-multiplier.js` | "Attack rating and damage": every measured profession's damage multiplier against AR on one chart, with the old number's straight line for each |
| `data/ar-multiplier.json` | the one data file behind that page |
| `img/prof/<id>.png` | the game's profession icons, all 14, by the data file's `id`: each measured curve ends in its own |
| `hit-chance.html`, `hit-chance.js` | "Hit chance": every result against AR over defense, on the measured formula's curve for each of the defender's slider settings, with the linear formula's line for each, and a calculator |
| `data/hit-chance.json` | the one data file behind that page |
| `crit.html`, `crit.js` | "Crit chance": every result against the hit formula, on the measured formula's line for each Critical Increase, with Critical Increase alone beside each, and a calculator |
| `data/crit.json` | the one data file behind that page |
| `nano-chance.html`, `nano-chance.js` | "Nano land chance": every result against nano skill over nano resist, on the measured formula's curve for each of the target's slider settings, and a calculator |
| `data/nano-chance.json` | the one data file behind that page |
| `mob-bar.html`, `mob-bar.js` | "Mob agg/def bar": every bar the mobs sent inside 0 to 150 against the mob's level over the level on top of its hate list, on the rule's line for each count on the list, and a calculator |
| `data/mob-bar.json` | the one data file behind that page |
| `mob-damage.html`, `mob-damage.js` | "Mob weapon damage": the boost to a mob's AR, worked back from each hit, against the mob's level over the level on top of its hate list, on the formula's line for each count on the list; every step of a hit, and a calculator for the boost |
| `data/mob-damage.json` | the one data file behind that page |
| `mercs.html`, `mercs.js` | "The Mercenaries": a card each for Ian Warr, Peter Lee, Ris Lee, Patricia Johnson and Nelly Johnson: their stats, attacks, buffs, heals and procs, with what's assumed marked |
| `data/mercs.json` | the one data file behind that page |
| `img/mercs/<id>.png` | the icon beside each merc's name, by the data file's `id`: an item of theirs (Blood Bat 165130, Heavy Notum Tank Armor 165213, Fancy Stethoscopic Glasses 165177, Pain of Patricia 168675, Nelly Johnsons Little Black Dress 165214) |
| `llms.txt` | for AI agents: the pages and the data files, and that the results are in the data files rather than the pages' text (served at `/theory/llms.txt`); every page's head links it |
| `theory.css` | the look, shared by every page here (the site's colors and typefaces) |
| `tools/ExportArMultiplier.cs`, `tools/ExportHitChance.cs`, `tools/ExportCrit.cs`, `tools/ExportNanoChance.cs`, `tools/ExportMobBar.cs`, `tools/ExportMobDamage.cs` | write the data files from a theorycrafter checkout, all but `data/mercs.json` |

To look at the pages on your own PC, serve this folder with any static web server (the chart page loads its data
file, which a page opened straight from disk can't do):

```
python -m http.server 8138
```

then open http://localhost:8138/. The header's logo and its Anarchaeology link point at the site's root (`/`), so they only show and
work when the whole site is served together; the icon comes from the live site.

## The data files

All but the last are written by a tool and never edited by hand. `data/mercs.json` is written by hand.

### `data/ar-multiplier.json`

```
cd tools
dotnet run ExportArMultiplier.cs -- "PATH\TO\ao-theorycrafter" "..\data\ar-multiplier.json"
```

It reads two tables from the theorycrafter (`MeasuredArCurves.cs` and `ProfScale` in `DpmCalculator.cs`) and nothing
else, so the page shows the same curves the app uses. Needs the .NET 10 SDK.

```
{
  "updated": "2026-11-10",              the day the file was written
  "sourceCommit": "64081e9",            the theorycrafter commit the tables were read at
  "softCap": { "ar": 1000, "multiplier": 3.5, "arPerPoint": 400 },
  "professions": [
    { "id": "doctor", "name": "Doctor", "old": 0.10, "points": [[1028, 3.52419], [1128, 3.57258], ...] },
    { "id": "agent", "name": "Agent", "old": 0.39, "points": [] },
    ...
  ]
}
```

- `old`: the profession's old number, the figure in common use before these readings: the multiplier's gain per 400 AR
  past the soft cap, as a straight line. The pages call these "the old numbers".
- `points`: the measured curve as `[AR, multiplier]` pairs in AR order, joined point to point from the soft cap. Empty
  for a profession that hasn't been measured; the page lists it with its old number and doesn't draw it.

The comparison under the chart runs to AR 3,500, past where the readings stop. Past a profession's last reading it
carries the curve on at the climb of its last stretch, as the theorycrafter does (`curveAt` in `ar-multiplier.js`):
from the last reading back to the latest one at least 200 AR under it. Those figures are marked with an asterisk. The chart and the tables stop at the last reading.

More readings, or a newly measured profession, are a change to this file only: the chart, the buttons, the comparison
and the tables are all built from it. The words under "What the readings show" are written by hand in
`ar-multiplier.html`.

The file holds results only. Nothing about the tests (characters, weapons, logs) is in it or on the page.

### `data/hit-chance.json`

```
cd tools
dotnet run ExportHitChance.cs -- "PATH\TO\ao-theorycrafter" "..\data\hit-chance.json"
```

It reads the hit lab's results (`HitData/curve/steps.tsv`) and keeps only the numbers.

```
{
  "updated": "2026-11-10",
  "sourceCommit": "64081e9",
  "results": [
    { "ar": 133, "def": 1000, "slider": 0, "attackerSlider": 0, "swings": 2346, "landed": 588 },
    ...
  ]
}
```

- One entry per result: an attacker's AR against a defender's defense, with the defender's slider (`slider`, from
  -100 at full defensive to 100 at full aggressive) and the attacker's own, and how many swings were made and landed.
- The page works out the rest: AR over defense, the share that landed and its 95% range.

More results are a change to this file only. The two formulas the page draws, the measured one and the linear one in common use, are
written in `hit-chance.js`; the slider settings' names and colors are there too (`SLIDERS`).

### `data/crit.json`

```
cd tools
dotnet run ExportCrit.cs -- "PATH\TO\ao-theorycrafter" "..\data\crit.json"
```

It reads every hit lab plan that gives its characters' Critical Increase (`HitData/<plan>.json`, for that alone) and
that plan's results (`HitData/<plan>/steps.tsv`), and keeps only the numbers. Results it leaves out are named in the
tool (`leftOut`): so far the crit test's one result at Critical Increase 21.

```
{
  "updated": "2026-11-11",
  "sourceCommit": "c7f8bd2",
  "results": [
    { "ar": 133, "def": 1000, "slider": -100, "critIncrease": 7, "landed": 73, "crits": 8 },
    ...
  ]
}
```

- One entry per result: an attacker's AR against a defender's defense, with the defender's slider, the attacker's
  Critical Increase, how many swings landed and how many of those crit.
- The page works out the rest: the hit formula, the share that crit and its 95% range, and how well the measured formula
  fits the results (under "The results").

More results, from a plan already read or a new one, are a change to this file only. The two figures the page draws,
the measured formula and Critical Increase alone, are written in `crit.js`; each Critical Increase's color is there too
(`COLORS`).

### `data/nano-chance.json`

```
cd tools
dotnet run ExportNanoChance.cs -- "PATH\TO\ao-theorycrafter" "..\data\nano-chance.json"
```

It reads the hit lab's nano test (`HitData/nano/steps.tsv`) and keeps only the numbers.

```
{
  "updated": "2026-11-26",
  "sourceCommit": "efa8c82",
  "results": [
    { "skill": 36, "resist": 1300, "slider": -100, "casterSlider": -100, "casts": 572, "landed": 26 },
    ...
  ]
}
```

- One entry per result: a caster's nano skill against a target's nano resist, with the target's slider (`slider`) and
  the caster's own, and how many casts were made and landed.
- The page works out the rest: nano skill over nano resist, the share that landed and its 95% range, and how well the
  measured formula fits the results (under "The results").

More results are a change to this file only. The measured formula the page draws is written in `nano-chance.js`; its
one number set from the results is `FLAT` there, and the page says it from that wherever it states it. The slider
settings' names and colors are there too (`SLIDERS`), the same as the hit chance page's.

### `data/mob-bar.json`

```
cd tools
dotnet run ExportMobBar.cs -- "PATH\TO\ao-theorycrafter" "..\data\mob-bar.json"
```

It reads the mob lab's tests (`HitData/mob-bar/tests.tsv` and `readings.tsv`) and keeps each bar that fits the rule
with the members the capture shows: a fight's opening bar, which doesn't follow the rule, is left out, as is one that
fits only with more on the mob's list than the capture shows.

```
{
  "updated": "2026-12-10",
  "sourceCommit": "…",
  "tests": [ "a level 220 and its level 10 attack pet on a Smooth Snake (level 4)", ... ],
  "readings": [
    { "test": 0, "t": 64.5, "mob": "Smooth Snake", "mobLevel": 4, "members": [{ "level": 220, "player": true }, { "level": 10, "player": false }], "counted": 2, "onTop": 10, "bar": 22 },
    ...
  ]
}
```

- `tests`: each test's setup in a line, by level; a reading's `test` is its place in this list.
- One entry per bar: the mob and its level, those on its list by then by level (`player` false for a pet or another
  mob), how many of them counted, the level on top (`onTop`, null with nobody on top) and the bar. Who was on top
  isn't in the game's traffic, nor quite who counts: they're the rule's values the bar matched, for who was on the list.

The chart draws the bars inside 0 to 150: one at a bound fits nearly any count and any level on top, so it's in the
table; but with one alone on the list there's no case to choose, and those are on the chart too. A bar more than 30
levels under or 50 over the one on top is left off the chart too (out there the rule is flat), and kept in the table.

More bars are a change to this file only. The rule the page draws is written in `mob-bar.js` (`PER_MEMBER`,
`PER_LEVEL`, `MOST`), and the count colors there too (`COLORS`).

### `data/mob-damage.json`

```
cd tools
dotnet run ExportMobDamage.cs -- "PATH\TO\ao-theorycrafter" "..\data\mob-damage.json"
```

It reads the measured hits (`HitData/mob-damage/hits.tsv`), works each out again by the formula and stops if one doesn't
come to what the table says. Hits it leaves out by name are in the tool (`leftOut`).

```
{
  "updated": "2026-12-17",
  "sourceCommit": "df3bb2b",
  "hits": [
    { "mob": "Trash King", "mobLevel": 145, "skill": 692, "aao": 0, "min": 304, "max": 449, "critBonus": 219, "added": 0, "weapon": null, "mbs": null, "targets": 2, "onTop": 151, "ac": 5205, "reflect": 0, "early": false, "boost": 2, "ar": 705, "hit": "smallest", "seen": 840, "formula": 840 },
    ...
  ]
}
```

- One entry per hit: the mob, its level, its weapon skill (a best guess that fits the boost pattern, checked by
  measurement for twelve of the mobs; null for a hit at an AR scaling cap, which can't show it) and AAO; its attack's
  own `min`, `max` and `critBonus`, before AR; `added`, damage added by buffs or taken off by debuffs; the weapon it
  holds where that matters, and its `mbs` where that's the cap (null otherwise).
- `targets`: how many were on its hate list; `onTop`: the level of the one on top, which is the one hit; that one's `ac`
  to this damage and `reflect` percent. `targets` and `boost` are null where the count wasn't noted: hits at the mob's AR
  scaling cap, where it makes no difference.
- `early`: a fight's first moments, when the boost isn't the formula's yet. `boost` and `ar` are then what the hit
  showed, and `formula` is null: these hits don't check the formula, and the page leaves them out of its count.
- `boost` and `ar` by the formula, `hit` (a `crit` or the `smallest` of a normal hit's range), and the damage `seen` and
  by the `formula`.

The page works a hit's boost back from its damage (`boostOf` in `mob-damage.js`). The chart leaves out a hit that can't
tell one percent from the next (its AR capped, or a percent worth under 5 damage), one from a fight's first moments, and
one past the chart's edges; the table has them all.

More hits are a change to this file only. The page's steps are written in `mob-damage.html`, and again in
`mob-damage.js` (`rule`, `sizeAt`).

### `data/mercs.json`

Written by hand from the fights' results. Set `updated` when it changes.

```
{
  "updated": "2026-12-24",
  "mercs": [
    {
      "id": "ian-warr", "name": "Ian Warr", "level": 300, "health": 4668172,
      "inits": { "melee": 2610, ... }, "skills": { "martialArts": 1738, "oneHandBlunt": 2400 }, "swingsPerMinute": 50,
      "evadeClsC": 2000, ..., "ac": { "melee": 10720, ... }, "assumed": ["nanoResist", "resists"],
      "attacks": [...], "buffs": [...], "procs": [...], "area": [...], "crits": [...], "landed": [...], "shots": [...],
      "acCrits": [...]
    },
    ...
  ],
  "procTests": [...],
  "warrTests": { "proc": [...], "area": [...] },
  "nanoPoolTests": { "emptied": [...], "refill": [...], "chances": [...] },
  "evadeTests": [...]
}
```

- One entry per merc. Its `id` is its card's in `mercs.html`, which holds the words around its tables; `mercs.js` fills the
  rest in. The cards start open and can be closed; a link to `mercs.html#<id>` goes to that one, and opens it.
- `health` and `ac` are with what the merc wears, as a player meets them.
- `assumed` names the stats that weren't measured on that merc, which the page stars; `ac` there means every AC, and
  `ac.projectile` that one. `skills` are before the boost, and `oneHandBlunt` is an estimate. `swingsPerMinute` is
  worked out from the attacks, inits and agg/def bar, not counted.
- `attacks`: the damage range at QL 300, before AR, and the chance of a proc on a landed hit. `aoid` is its QL 400 item's,
  which the page links at the merc's level, or that of the weapon it holds, which has an `mbs`. `speedAssumed` stars its
  `attack` and `recharge`. `instead` is a weapon it holds in some fights in place of the one before it,
  with the merc's `health` and `meleeInit` when it does; the page shows those with the weapon before it.
- `buffs`: how many of the `chances` to cast each took, and the percent of the time it was `up`, above and below 90% of the
  merc's health, leaving out the time Accumulator procs or GTH kept its nano empty. The page shows the ones below.
- `area`: the nanos that land on everyone within `meters`.
- `resists`: percents, added up from what the items behind its attacks list. `holds` is stuns, roots, snares and charms, and
  `drains` is Deprive and Ransack.
- `heal` (the Johnsons): what it heals, and for each of the `fights`, how many `attackers` she had, how many times she healed
  herself (`casts`) and the `minutes` she was `below` that percent of her health, up to any GTH.
- `crits`: one entry per size of crit, with what made it and how many `times` it was seen. `landed`: swings at a tank whose
  Evade-ClsC and AAD come to `def`, or null where that wasn't noted (the kicks and punches beside a Blood Bat show it).
  `shots`: a player's swings and shots at the merc, by the `evade` they check and whether Zen Master was up. The page shows
  none of the three, only how close the crits are to the formula (`critOf` in `mercs.js`).
- `nukes` (Peter Lee): nukes cast on him, the percent of his Nano Resist each `checks`, the caster's Matter Creation (`skill`)
  and whether Zen Master was up. Left out: casts within 2 seconds of it starting or ending, and one resisted 5 seconds before
  it landed, since it seems to count from the start of its 5 second cast.
- `acCrits`: the crits behind each AC: its size on the merc (`crit`) and on the Punching Bag (`bagCrit`), what an Abolish nano
  had `drained`, and what the merc's absorb took off (`absorbed`). The AC is 750 + `drained` + 10 × (`bagCrit` − `crit` −
  `absorbed`), to the nearest of the four sizes the mercs' ACs come in. The pistols' `bagCrit`, fire and projectile, is less
  than was seen, by the add damage they had lost since.
- `procTests`: procs landed on tanks of different Nano Resist. `listed` is how many Spiritual Disharmonies the attacks'
  listed chances give for that many hits, by how many each attack landed, and `checked` how many of those a Nano Resist
  check would let land by the nano land chance formula, at full defensive and Ian Warr's Matter Creation, 10,350.
- `warrTests`: Ian Warr's proc and area nanos on tanks of different Nano Resist (null where it wasn't noted). `checks` is the
  percent of the target's Nano Resist the nano is against.
- `nanoPoolTests`: what draining a merc's nano does. `emptied`: how many Accumulator procs, and how much nano, it took to empty
  a full pool. `refill`: once it was empty, how many of the next procs `drained` some, by the time since the one before.
  `chances`: how many of its chances to cast it took below 90% health, by the state of the `pool`. Ian Warr's (once) and Patricia
  Johnson's were emptied by GTH. Two of the three not taken with no Accumulator yet came right after a GTH.
- `evadeTests`: what each merc's `shots` give for each evade and for all three as one number, with the 95% range.

## Chart colors

**The attack rating chart.** Each of the 14 professions has one fixed color, `--p-<id>` in `theory.css`, which
`ar-multiplier.js` takes by the profession's id; one it doesn't know draws in gray. The light theme has them as they are.
In the dark theme five are lightened, their hue kept, so that every one clears 3:1 against the chart's surface:

| | Light, on `#ffffff` | Dark, on `#162024` |
|---|---|---|
| Adventurer | `#544443` | `#796867` (lightened) |
| Agent | `#5475a5` | `#5475a5` |
| Bureaucrat | `#555582` | `#676796` (lightened) |
| Doctor | `#c62828` | `#cb2e2d` (lightened) |
| Enforcer | `#ba4637` | `#ba4637` |
| Engineer | `#767e87` | `#767e87` |
| Fixer | `#2b69dc` | `#2b69dc` |
| Keeper | `#0e8c04` | `#0e8c04` |
| Martial Artist | `#b7783e` | `#b7783e` |
| Meta-Physicist | `#026842` | `#227a52` (lightened) |
| Nano-Technician | `#429b84` | `#429b84` |
| Shade | `#3d99a5` | `#3d99a5` |
| Soldier | `#9b8455` | `#9b8455` |
| Trader | `#8f487e` | `#9a5289` (lightened) |

Fourteen colors can't all be told apart from one another: past six, no set passes the dataviz palette check
(colorblind separation of 8 or more, normal-vision separation of 15 or more) on every pair, and a few of these pairs are
close: Doctor and Enforcer, Martial Artist and Soldier, Nano-Technician and Shade, and for red-green colorblind readers
Doctor and Keeper. So a curve isn't told by its color alone: each is named at its end, the hover names every curve under
the pointer, and the buttons and tables put the name beside the color.

**The hit chance chart.** One color per defender's slider setting, `--s-*` in `theory.css` (`SLIDERS` in
`hit-chance.js`), the same hue in both themes. The five were picked so that every pair passes the check, since any two
curves can cross:

| | Light, on `#ffffff` | Dark, on `#162024` |
|---|---|---|
| `--s-purple` | `#6635a3` | `#8758c9` |
| `--s-pink` (full aggressive) | `#c94779` | `#e05c8c` |
| `--s-cyan` (full defensive) | `#1aa1c9` | `#179fc7` |
| `--s-green` | `#09672e` | `#0a7e3a` |
| `--s-gold` (neutral) | `#b18e15` | `#af8c11` |

```
node validate_palette.js "#6635a3,#c94779,#1aa1c9,#09672e,#b18e15" --mode light --surface "#ffffff" --pairs all
node validate_palette.js "#8758c9,#e05c8c,#179fc7,#0a7e3a,#af8c11" --mode dark --surface "#162024" --pairs all
```

**The nano land chance chart.** The hit chance chart's colors, for the target's slider settings (`SLIDERS` in
`nano-chance.js`).

**The mob agg/def bar chart.** One color per count on the mob's list, from the same five (`COLORS` in `mob-bar.js`):
1 is `--s-cyan` to 5 `--s-green`. More than five draw in gray.

**The mob weapon damage chart.** The same colors for the same counts (`COLORS` in `mob-damage.js`). Its lines go past
five, so each is also numbered where it reaches the top.

**The crit chart.** One color per Critical Increase, from the same five (`COLORS` in `crit.js`): 2 is `--s-cyan` and 7
`--s-pink`. One with no color there draws in gray.

Anarchy Online belongs to Funcom. This is a fan site, not affiliated with Funcom.
