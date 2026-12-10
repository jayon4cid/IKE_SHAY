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
| N (title) | Toggle Nightmare mode |
| R | Restart |
| Gamepad | Stick/D-pad move · A jump · X slash · B/RB dash · Y/LB swap · RT burst · Start |

## How it plays

**Easy to pick up.** Run, jump, press K. Slashes auto-aim at the nearest zombie, you have three hearts, getting hit knocks you back instead of ending the run, and your sibling follows you and swings at anything that gets close.

**Hard to master.**
- **Combo multiplier** (x1 → x8): chain kills inside 2.4 s. Taking a hit resets it.
- **Tag-in**: swapping mid-combo makes the other twin strike instantly. Alternate Ike's wide arc (range) and Shay's two fast cuts (speed) to keep chains alive.
- **BOND meter**: fills from kills, parries, supplies, and by standing back-to-back with your twin. At 100 press E for the **Palindrome** — both twins spin, a shockwave shreds everything nearby and you are briefly invulnerable.
- **Parry**: slash a spitter's projectile or time a slash into a brute's wind-up. Parries refund your dash, fill BOND, and brutes take double damage.
- **Enemies**: walkers (slow), runners (fast, fragile), brutes (2 hits, telegraphed ground slam), floaters (touch = hurt), spitter floaters (telegraphed projectile).
- **Ranks**: S–D from score, supplies, max combo, time, and damage taken. Best score is saved locally. **Nightmare mode** is 1 heart, faster horde.

The night falls as you advance and collect supplies: afternoon haze → red dusk → midnight, driving the sky, fog, lights, burning skyline and window lights.

## Design notes

- **Art bible**: furnace-orange horizon, violet night, cyan-blue Ike, hot-red Shay, grey-green horde. Three-step cel shading, smooth-normal ink outlines, fresnel rim light tinted per character, glow sprites for fire/eyes/blades, CSS vignette + scanlines + grain.
- **Siblings read as family**: same face, hair colour, build and matching scarves; Ike has spiky hair, hoodie, sheathed katana; Shay has a high ponytail, bomber jacket, two short blades; mirrored cheek bandages.
- **Burning city**: layered skyline, flanking towers with lit windows, smoke columns, a searchlight helicopter, drifting embers, wrecks/barricades/burning barrels on the platforms, shipping-container pillars, evac helipad with a beacon beam.
- `art/` holds *Mirrored Severance*, a p5.js generative piece about the twins that set the palette.

## Verification

- `node --check` on the extracted game script.
- Headless Chromium (Playwright, real Three.js) runs: zero page errors across title → play → slash/tag/burst → hit → void fall → parry → random-input soak → evac win → restart, with `window.NT.debug` assertions on score, combo, hearts, bond and enemy state.
