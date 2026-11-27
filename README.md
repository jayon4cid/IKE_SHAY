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
| SPACE | Jump · double jump (coyote time + jump buffering) |
| SHIFT or J | Dash-slash (destroys shadow wisps and zombies) |
| TAB or Q | Swap twin |
| R | Restart |
| ENTER | Start |
| Gamepad | Stick/D-pad move · A jump · X/B/RB dash · Y/LB/Select swap · Start start/restart |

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
- 4 checkpoint lanterns — light one and it becomes your respawn point.
- 6 shadow wisps and the zombie horde — touch either and you're sent back; dash-slash destroys them.
- The run ends at a torii gate with a stats screen (time, scrolls, wisps, horde, deaths, final dusk).

## Audio

Zero assets: a tiny WebAudio synth generates jump, double jump, dash, slash, scroll, swap, lantern, death, and win sounds at runtime.

## Known draft limitations

- No separate attack button — the dash is the slash.
- No twin-specific abilities yet; the swap is positional.
- Skyline windows, smoke columns, and the helicopter from the doc are represented only by the dusk system and distant skyline blocks.
- Single course, no seed randomization yet.

## Verification

- Full game script syntax-checked with `node --check`.
- Headless smoke test (stubbed DOM/WebGL, real Three.js), 23 checks: 800+ simulated frames covering start → run → jump → double jump → dash → twin swap → zombie roam → void death → respawn → restart, with zero exceptions.
- Regression tests for the reported bugs: respawn places the twin above the platform surface (no more falling through / death-loop vanishing), moving-platform collision uses live positions, side pushout prevents entering pillar volumes, and twin visibility never toggles off while not invulnerable.
