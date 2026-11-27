# Ninja Twins — Dusk Run

A single-file, first-draft playable build of *Mirrored Ember*: two bodies grown from one seed, running a dusk-lit course toward a torii gate.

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
| SHIFT or J | Dash-slash (destroys shadow wisps) |
| TAB or Q | Swap twin |
| R | Restart |
| ENTER | Start |

## How the philosophy doc maps to the game

- **One genome, two bodies** — Ao (blue, ponytail) and Aka (red) are both assembled from the same `buildTwin()` at ~1.75 m: mirrored katana at the hips, headband tails, flat toon colors, ink outlines via inverted hulls. Same seed, different poses.
- **The palindrome stance** — park both twins together while idle and they take the doc's back-to-back stance, facing out in opposite directions.
- **The city is the clock** — the dusk parameter. Each of the 14 scrolls collected drags the sun lower and lerps one value through the entire palette: sky gradient, fog, sun color, hemisphere and directional light.
- **Cloth carries the motion** — headband tails and the ponytail sway on layered sine wind, tuned to read calm rather than flapping.
- **Ink outlines, flat committed color** — every form gets an inverted-hull outline; materials are unshaded toon flats with one moving light.

## The course

- ~20 platforms: static hops, moving platforms (X and Z), a three-pillar sequence, and a long descent.
- 4 checkpoint lanterns — light one and it becomes your respawn point.
- 6 shadow wisps — touch one and you're sent back; dash-slash through one and it's destroyed.
- The run ends at a torii gate with a stats screen (time, scrolls, wisps, deaths, final dusk).

## Audio

Zero assets: a tiny WebAudio synth generates jump, double jump, dash, scroll, swap, lantern, death, and win sounds at runtime.

## Known draft limitations

- No separate attack button — the dash is the slash.
- No twin-specific abilities yet; the swap is positional.
- The horde, skyline windows, smoke, and helicopter from the doc are represented only by the dusk system and distant skyline blocks.
- Single course, no seed randomization yet.

## Verification

- Full game script syntax-checked with `node --check`.
- Headless smoke test: stubbed DOM/WebGL with real Three.js, simulating 700+ frames of gameplay (start → run → jump → double jump → dash → twin swap → wisp contact → restart) with zero exceptions; HUD timer and state advance correctly.
