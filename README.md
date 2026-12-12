# Ike & Shay — Day Zero

Two siblings, two blades, one way out. A single-file, third-person 3D action-platformer built on Three.js: twin swordsmen **Ike** (blue, katana) and **Shay** (red, twin blades) fight through the first night of the zombie outbreak toward an evac helicopter, with Contra-style relentless pressure and an arcade scoring loop.

Everything lives in `index.html`. The only dependency is Three.js r128 from a CDN — no build step, no image assets (all textures are drawn at runtime).

## Run it

```bash
npx serve .
# or just open index.html in a browser
```

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrows | Run |
| SPACE | Jump · double jump |
| **K** (or L) | **Slash** — aim-assisted arc, kills zombies, deflects spit |
| SHIFT or J | Dash (i-frames, also kills weak enemies) |
| TAB or Q | Swap twin — **tag-in** gives a free slash and keeps your combo |
| **E** (or K + TAB) | **Palindrome burst** when the BOND meter is full |
| **C** | **Ally AI** on / off — the twin you aren't controlling follows you and fights |
| N / G (title) | Nightmare mode (1 heart, faster horde) / **Easy assist** (5 hearts, slower horde) |
| M / V | Mute sound / **Calm FX** (less shake, flash and camera drift) |
| R | Restart |
| Gamepad | Stick/D-pad move · A jump · X slash · B/RB dash · Y/LB swap · RT burst · R3 ally on/off · Start |

## How it plays

**Easy to pick up.** Run, jump, press K. Slashes auto-aim at the nearest zombie, you have three hearts, getting hit knocks you back instead of ending the run, and your sibling follows you and fights at your side (**C** turns the ally AI off).

**Hard to master.**
- **Combo multiplier** (x1 → x8): chain kills inside 2.4 s. Taking a hit resets it.
- **Tag-in**: swapping mid-combo makes the other twin strike instantly. Alternate Ike's wide arc (range) and Shay's two fast cuts (speed) to keep chains alive.
- **BOND meter**: fills from kills, parries, supplies, and by standing back-to-back with your twin. At 100 press E for the **Palindrome** — both twins spin, a shockwave shreds everything nearby and you are briefly invulnerable.
- **Parry**: slash a spitter's projectile or time a slash into a brute's wind-up. Parries refund your dash, fill BOND, and brutes take double damage.
- **Enemies**: walkers (slow), runners (fast, fragile), brutes (2 hits, telegraphed ground slam), floaters (touch = hurt), spitter floaters (telegraphed projectile), **screamers** (keep their distance; a shriek sends every zombie nearby after you — kill them first) and the boss **Patient Zero** guarding the evac pad (10 HP, big slam you can parry, enrages at half health and calls the horde back).
- **Ranks**: S–D from score, supplies, max combo, time, and damage taken. Best score is saved locally. **Nightmare mode** is 1 heart, faster horde.

The night falls as you advance and collect supplies: afternoon haze → red dusk → midnight, driving the sky, fog, lights, burning skyline and window lights.

## Polish

- **Feel**: kill sounds climb in pitch with your combo, slashes pressed just before recovery ends are buffered, camera leans into your movement and pulls in during the Palindrome, gamepad rumble on hits/parries/burst, ground blood splats, a low-health vignette with heartbeat, an ambient wind bed.
- **Onboarding**: prompts appear when they matter (slash, tag-in, bond ready, parry) and stop once you've done each once (saved locally). Easy assist, Calm FX and mute are saved too.

## Design notes

- **Art bible**: furnace-orange horizon, violet night, cyan-blue Ike, hot-red Shay, grey-green horde. Three-step cel shading, smooth-normal ink outlines, fresnel rim light tinted per character, glow sprites for fire/eyes/blades, CSS vignette + scanlines + grain.
- **Siblings read as family**: same face, hair colour, build and matching scarves; Ike has spiky hair, hoodie, sheathed katana; Shay has a high ponytail, bomber jacket, two short blades; mirrored cheek bandages.
- **Burning city**: layered skyline, flanking towers with lit windows, smoke columns, a searchlight helicopter, drifting embers, wrecks/barricades/burning barrels on the platforms, shipping-container pillars, evac helipad with a beacon beam.
- `art/` holds *Mirrored Severance*, a p5.js generative piece about the twins that set the palette.

## Ally AI

The twin you aren't controlling follows you across the course and fights. It is on by default; **C** (pad R3) turns it off, and **TAB** swaps bodies — the twin you leave becomes the ally.

- **Same body, same rules** — the AI drives the ally through the same stick-and-jump controls and physics a player uses: it runs, jumps, double-jumps and dashes with the same limits.
- **Follows hop by hop** — it plans a route across the platforms (preferring several short hops), waits out a floater drifting across its jump, holds jump for full height and spends the double jump only when it would otherwise fall short. While you are mid-jump it already heads for the platform you are about to land on.
- **Times the moving platforms** — before a hop onto or off a mover it simulates the run-up and the jump against where the platform will be, and only goes if that run lands.
- **Keeps up when you sprint** — more than ~4 m behind it runs up to 40% faster on solid ground and dashes across level gaps.
- **Fights** — it slashes the zombie or floater nearest you (then nearest itself) on foot or out of the air, never along a path that ends over the void, and swings at anything adjacent while its dash recharges.
- **No penalty** — a hit or a fall doesn't cost you a heart or send you back: the ally dissolves and re-forms beside you. It also re-forms if it is left more than ~32 m behind, stalls on one platform, or is stuck waiting on a mover while you are far ahead. If *you* are sent back to a flare, the ally comes with you.
- **Lights flares** — either twin lights a flare it passes; the respawn point only ever moves forward.
- The HUD shows `· SHAY ALLY AI` next to the twin in control, and the win screen shows the ally's share of the kills, e.g. `SLAIN 11 (10 BY ALLY)`.

## Physics

- **Frame-rate independent** — the simulation runs in equal substeps of at most 1/120 s, so jump arcs, dash distance and collisions match at 30–240 Hz, and a slow frame no longer drops the game into slow motion. Hit-stop scales the step, not the clock.
- **Platformer arc** — rising keeps the original gravity; falling is 1.5× stronger with a brief float across the apex.
- **Variable jump height** — let go during the rise for a short hop. A buffered tap that was already released still gets the full jump.
- **Dash-jump** — jump pressed mid-dash fires the moment the dash ends. A dash with no direction held goes the way the twin is facing.
- **Moving platforms carry momentum** — jumping or walking off a mover keeps its velocity, so a straight-up hop lands back on it.
- **Crowd spacing** — the horde spreads around its target instead of merging into one body, and never respawns on top of a twin.
- **Gamepad stick** — rescaled radial dead zone: gentle diagonals move, and near-axis input keeps its angle.

## Verification

```bash
cd tests && npm install && npm test
```

`tests/physics.test.js` runs the real game script headlessly (real Three.js r128, stubbed DOM/WebGL/2D canvas) and drives it with real key events and a stubbed gamepad. Its 45 checks cover frame-rate independence (30–240 fps, no slow motion at 20 fps), short hop / buffered jump / dash-jump, neutral dash direction, moving-platform hops, jump and double-jump reach, idle-twin recovery after a void fall, one-heart floater contact, the victory screen, slashed zombies, horde spacing and respawns, the HUD after a restart, the stick dead zone, **combat** (slash kill + combo, tag-in keeps the combo, bond burst, parrying a spit projectile, hearts and downs, brute wind-up parry, screamer shriek, boss enrage/summon/death, easy assist, mute/calm toggles, one-shot tutorial prompts, slash buffering), the **ally AI** (follows along all 17 course legs with and without live hazards, fights the start zone and the horde, re-forms after a fall, switches off with C, survives a body swap, keeps up with a scripted player running the whole course, lights flares without moving the respawn point backwards, shows its share of the kills on the win screen, never passes its catch-up speed to you on a swap) and long random-input soaks at steady and jittery frame rates. `node physics.test.js --compare old.html` prints an older build's results alongside.

Plus:

- `node --check` on the extracted game script.
- Headless Chromium (Playwright, real Three.js) runs: zero page errors across title → play → slash/tag/burst → hit → void fall → parry → random-input soak → evac win → restart, with `window.NT.debug` assertions on score, combo, hearts, bond, ally state and enemy state.
