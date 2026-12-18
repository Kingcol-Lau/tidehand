# tidehand

[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Kingcol-Lau/tidehand/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Kingcol-Lau/tidehand/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

Entry for the make.fun bounty: https://make.fun/bounty/best-card-game-20261218-0000

**TIDEHAND — every card you play feeds the tide to the suit that beats
yours. 288 card forms (48 cards x 6 finishes), 4 suits, 12 rivals, 24 relics, 12 tables, 12 combos, 18 medals,
365 daily tides, 1 champion.**

A 1v1 card duel on a sunlit table. Four suits chase each other in a
cycle (Ember ▲ beats Leaf ● beats Star ★ beats Wave ◆ beats Ember).
The table always has a **tide suit**: cards of that suit cost 1 less
and hit for +4 — but the moment you play one, the tide shifts to the
suit that beats yours, arming your rival. Every play rewrites the
table for both sides, so the order you play your hand is the game.

The rival's next card is face-up as an **intent card**: play a suit
that beats it and its power is halved (COUNTERED!). Read the intent,
ride the tide, then hand the tide to your enemy on purpose. Chain
ordered suit sequences to fire one of **12 combos** for bonus damage,
block, cards or energy — the arpeggio tells you it landed. Win a
bout, draft 1 of 3 relics (24 in all: Tideglass, Golden Hand, Tide
Anchor, Last Lantern…), and climb the full **12-rival ladder** across
12 tables with rising skill and life (36 → 90), from Pip the Dealer
through champion Captain Undertow (bout 6) to the First Dealer;
take the title, then keep climbing the rematch half of the ladder. Prefer a fair fight? The **daily tide** deals everyone the
same seed each day — 365 shared duels a year. Every card face is a
painted suit scene (volcano, worldtree, constellation, wave curl)
with rarity frames (common / rare / epic / crown); rivals have
portraits that grow sterner up the ladder. Hover any card for a
damage preview (power, cost, counter, where the tide goes next);
played cards fly as ghost cards with trails and impact rings, the
tide banner pulses and a TIDE → pill narrates every shift. Life
totals, energy pips, block, score, relic icons, floating damage,
particles and win / loss screens with a full stat wall are all on
the table. Each of the 12 tables bends one rule (hot felt tide +6,
counters cut to 1/3 or 1/4, deeper between-bout healing, a deep-house
tide +8 at the end…), every rival has a play style (aggressive /
defensive / trickster / tempo) telegraphed in the draft screen, and
24 relics reshape the run. First-bout coach
hints teach the loop in three lines. Balance is simulation-tuned
across five policies (400 seeded runs each, in tests/run.mjs):
greedy 41.8%, tide-rider 43.3%, counter-aware 37.8%, defensive
27.3%, random 6.0% champion rate — decisions matter, no single line
dominates.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
# or just open game/index.html in a browser
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

Mouse, or keyboard: 1-5 play a card, E end turn, Enter start,
C keep climbing after a win, D daily tide (title screen),
R restart, M mute. `?seed=N` reproducible duel, `?shot=cover|title|win|loss|draft`
screenshot poses. Zero network, zero build, original art drawn in
code, WebAudio synth sounds (suit-pitched chimes, counter bells,
combo arpeggios — press M to mute). MIT license. Screenshots are
real renders of the game code.
