# Ninja Twins — Dusk Run

A single-file, playable build of *Mirrored Ember*: two bodies grown from one seed, running a dusk-lit course toward a torii gate while the first-day horde shambles in.

Everything lives in `index.html`. The only dependency is Three.js from a CDN — no build step, no assets.

## Run it

```bash
npx serve .
# or just open index.html in a browser
```

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrows | Run |
| SPACE | Jump · double jump — hold for full height, tap for a short hop (coyote time + jump buffering) |
| SHIFT or J | Dash-slash (destroys shadow wisps and zombies) |
| TAB or Q | Swap twin |
| C | Ally AI on / off (the twin you aren't controlling follows you and fights) |
| R | Restart |
| ENTER | Start |
| Gamepad | Stick/D-pad move · A jump · X/B/RB dash · Y/LB/Select swap · R3 ally on/off · Start start/restart |

8BitDo controllers: set the pad to PC/XInput or Switch mode (most browsers expose both as a standard gamepad); the mapping above follows the standard layout.

## How the philosophy doc maps to the game

- **One genome, two bodies** — Ao (blue, ponytail) and Aka (red) are both assembled from the same `buildTwin()` at ~1.75 m: mirrored katana at the hips, headband tails, flat toon colors, ink outlines via absolute-width inverted hulls. Same seed, different poses.
- **The palindrome stance** — park both twins together while idle and they take the doc's back-to-back stance, facing out in opposite directions.
- **The city is the clock** — the dusk parameter. Each of the 14 scrolls collected drags the sun lower and lerps one value through the entire palette: sky gradient, fog, sun color, hemisphere and directional light.
- **The horde is a crowd system** — 11 parametric zombies in everyday clothes (shirts, ties, hoodies) with uneven reaching arms and lolling heads. They roam their platform, chase the nearest twin, and dissolve when slashed — pressure, never defeat. The last stretch before the torii is a continuous horde that reshuffles in from both edges.
- **Cloth carries the motion** — headband tails and the ponytail sway on layered sine wind, tuned to read calm rather than flapping.
- **Ink outlines, flat committed color** — every form gets an inverted-hull outline (vertex-normal offset, so thin blades and tails keep a clean 1.4 cm line without z-fighting); materials are unshaded toon flats with one moving light.

## The course

- ~20 platforms with contrasting top surfaces: static hops, moving platforms (X and Z), a three-pillar sequence, and a long descent.
- 4 checkpoint lanterns — light one (either twin can) and it becomes your respawn point. The respawn point only moves forward: lighting a lantern behind the one you last lit doesn't send you back to it.
- 6 shadow wisps and the zombie horde — touch either and that twin is sent back to the checkpoint (and you take control of it); dash-slash destroys them.
- The run ends at a torii gate with a stats screen (time, scrolls, wisps, horde, deaths, final dusk).

## Ally AI

The twin you aren't controlling isn't dead weight any more: it follows you across the course and dash-slashes the zombies and wisps near either of you. It is on by default; **C** (pad R3) turns it off, and **TAB** swaps bodies as before — the twin you leave becomes the ally.

- **Same body, same rules** — the AI drives the ally through the same stick-and-jump controls and physics a player uses. It runs, jumps, double-jumps and dashes with the same limits.
- **Follows hop by hop** — it plans a route across the platforms (preferring several short hops to one long one), waits out a wisp drifting across its jump, steers clear of zombies when it lands, holds jump for full height, and spends the double jump only when it would otherwise fall short. While you are mid-jump it already heads for the platform you are about to land on.
- **Times the moving platforms by playing the hop out first** — before a hop onto or off a mover it simulates the run-up and the jump against where the platform will be, and only goes if that run lands; at the lip it checks once more and backs off if the platform turned.
- **Keeps up when you sprint** — more than ~4 m behind, it runs up to 40% faster on solid ground (never on a mover, and never in a fight), dashes across level gaps and along big platforms, and dashes in mid-air when a simulated run of the dash and the rest of the hop still lands where it is headed.
- **Fights** — it slashes the zombie or wisp that is nearest you (then nearest itself), on foot or out of the air, and only along paths that end over ground (or, on a small platform with a zombie right on top of it, close enough to double-jump back), so it never slashes itself off a ledge. Coming down beside a zombie, it slashes before it lands. If the horde closes in while the slash recharges, it steps away from all of them. On a moving platform it dodges instead of fighting.
- **No penalty** — a hit or a fall doesn't count as a death for the ally and doesn't send you back: it dissolves and re-forms beside you. It also re-forms beside you if it is left more than ~32 m behind, stalls on one platform, or is still waiting on a moving platform or a wisp while you are more than ~14 m ahead. If *you* are sent back to a checkpoint, the ally comes with you.
- **Lights lanterns** — it lights a lantern it passes, just as you do (see the course notes for how the respawn point moves).
- The HUD shows `· AKA ALLY AI` next to the twin in control, and the win screen shows the ally's share of each kill total, e.g. `HORDE SLAIN — 11 (10 BY ALLY)`.

## Physics

- **Frame-rate independent** — the simulation runs in equal substeps of at most 1/120 s, so jump arcs, dash distance and collisions match at 30, 60, 144 or 240 Hz, and a slow frame no longer drops the game into slow motion.
- **Platformer arc** — rising keeps the original gravity, so every jump keeps its height and reach; falling is 1.5× stronger with a brief float across the apex, so jumps land snappier and feel less floaty.
- **Variable jump height** — let go of jump during the rise for a short hop. A buffered tap that was already released when the jump fires still gets the full jump.
- **Dash-jump** — jump pressed mid-dash fires the moment the dash ends. A dash with no direction held goes the way the twin is facing.
- **Moving platforms carry momentum** — jumping or walking off a mover keeps its velocity, so a straight-up hop lands back on it.
- **Wall contact** only stops motion into the wall; sliding along a face keeps its speed.
- **Crowd spacing** — the horde spreads around its target instead of merging into one body, and never respawns on top of a twin.
- **Gamepad stick** — rescaled radial dead zone: gentle diagonals move, and near-axis input keeps its angle.

## Audio

Zero assets: a tiny WebAudio synth generates jump, double jump, dash, slash, scroll, swap, lantern, death, and win sounds at runtime.

## Known draft limitations

- The ally is a follower, not a second player: it goes where you go and never ahead. On a full sprint it still trails by several metres (in the scripted whole-course run, ~8.5 m on average, down from ~12 m). When it just misses a moving platform while you are far ahead, it dissolves and re-forms beside you instead of catching up on foot.
- No separate attack button — the dash is the slash.
- No twin-specific abilities yet; the swap is positional.
- Skyline windows, smoke columns, and the helicopter from the doc are represented only by the dusk system and distant skyline blocks.
- Single course, no seed randomization yet.

## Verification

```bash
cd tests && npm install && npm test
```

`tests/physics.test.js` runs the real game script headlessly (real Three.js r128, stubbed DOM/WebGL) and drives it with real key events and a stubbed gamepad. Its 33 checks cover frame-rate independence (30–240 fps, no slow motion at 20 fps), short hop / buffered jump / dash-jump, neutral dash direction, moving-platform hops, jump and double-jump reach (never below the original build's), the idle-twin death loops, the victory screen, slashed zombies, horde spacing and respawns, the HUD after a restart, the stick dead zone, the ally AI (it follows the leader along all 17 course legs with and without live hazards, fights the start-zone zombies and the horde, re-forms without a death after a fall, switches off with C, survives a body swap, keeps up with a scripted player running the whole course in real controls, lights lanterns without moving the respawn point backwards, shows its share of the kills on the win screen, and never passes its catch-up speed to you on a swap), and long random-input soaks (with the ally on) at steady and jittery frame rates. `node physics.test.js --compare old.html` prints an older build's results alongside.

Earlier checks, from the first draft:

- Full game script syntax-checked with `node --check`.
- Headless smoke test (stubbed DOM/WebGL, real Three.js), 23 checks: 800+ simulated frames covering start → run → jump → double jump → dash → twin swap → zombie roam → void death → respawn → restart, with zero exceptions.
- Regression tests for the reported bugs: respawn places the twin above the platform surface (no more falling through / death-loop vanishing), moving-platform collision uses live positions, side pushout prevents entering pillar volumes, and twin visibility never toggles off while not invulnerable.
