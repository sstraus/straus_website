# Antigrav: plan

An anti-gravity racing game in the spirit of the genre (1995 onwards), original ships, track and
art. A huge track in orbit: sweeping banked curves, a drop, a crest jump, a loop and a tunnel
through a ring station, over a planet. The player against three computer ships, chase camera.
Exploration only: not in `experiments.js`, the hub or the index. Orchestrator (2026-09-27): no
edit to `lab/lib/sketches.js` either, so the loader borrows the `scramjet` sketch (seed 13)
until an `antigrav` sketch is approved.

## Handling model (research)

No source documents the original games' formulas. Open re-implementations and forum
write-ups agree on the shape: hover as a damped spring per ship, direct yaw with smoothing,
lateral velocity bled off by a grip factor (so the ship drifts), airbrakes that add drag and
yaw on one side and lower the grip, wall scrapes. Velocity Zero (an open Godot racer)
simulates ships in **track space** (distance along the track plus sideways offset). I do the
same: it makes banking, loops and the racing line simple and testable.

## Physics (`physics.js`, pure, SI units)

The world is in orbit: free fall, no gravity. The track's magnetic field holds the ship down,
so the physics is honest about why loops work at any speed and why crests throw you off.

- State per ship: station s, lateral offset d, hover height h, their rates, heading ψ
  relative to the track tangent, yaw rate r.
- Track frame (T, N, U) with in-plane curvature κₙ and normal curvature κᵤ from the sampled
  track. Banking turns part of the curvature into κᵤ (press-down), as on a real banked curve.
- Hover: a·U = ω²(h₀ − h) − 2ζω·ḣ − κᵤ·v², with h₀ = 1.2 m, ω = 2π·1.3 Hz, ζ = 0.55, active
  up to 4 m; below h₀ the spring stiffens as (h₀/h)³ so the hull never grounds. Above that
  range only a weak pull (∝ 1/h²) brings the ship back: a crest with
  κᵤ·v² above ~180 m/s² launches it (a jump), a dip compresses the hover.
- Thrust: a = u·45 m/s² − c·v², c set for a top speed of 140 m/s (504 km/h). Speed pads add
  +35 m/s, which drag bleeds off.
- Yaw: the commanded yaw rate is steer·1.15 rad/s plus ±0.85 rad/s per airbrake, with a
  0.12 s lag (inertia). The velocity in the ship frame splits into forward and sideways
  parts; the sideways part decays at 3.5 /s (grip), 2.4 /s with an airbrake out (drift),
  half of the killed slip energy returns as forward speed. An airbrake adds drag 0.12·v. In the track frame the curvature appears as −κₙ·v² on d.
- Walls at |d| = 11 m minus the half width 2 m: the lateral speed reflects at 0.3, the speed
  drops with the impact, a continuous scrape costs friction and throws sparks.
- Ship to ship: overlapping boxes in (s, d) push apart and trade some speed.
- Fixed step 1/120 s.

## Weapons and shields (`items.js`, pure)

Boss (2026-09-27): shoot, shields, magnetic mines; "make the game smart, much more evolved and
fun". Glowing pickup pads give one random item if the ship holds none (one item at a time).
The draw is weighted by position, as in kart racers: the leader gets more shields and mines,
the last more bolts (tested).

- **Bolt:** flies along the track at 320 m/s with weak lateral homing and hits the first ship
  ahead within 1.5 s: speed ×0.5, thrust cut 0.6 s, yaw wobble.
- **Mine:** dropped behind, lives 25 s; a ship within 4 m is dragged for 1.8 s (−60 m/s² and a
  pull toward the mine), not stopped. The mine is used up. (Tuned so a hit costs 1.3–1.4 s.)
- **Shield:** a magnetic bubble for 4 s. It absorbs one bolt or one mine (the item is used up,
  the shield pops early). No speed cost.
- After any hit, 1.8 s immunity. Balance target (tested): one hit costs 1–2 s of race time.
- AI use (the "smart" part): shield when a bolt flies toward it or a mine lies on its line
  within 1 s; mine when a ship is 10–80 m behind on a similar line; bolt when a target is
  20–200 m ahead and within the homing reach; otherwise keep the item.

## Computer ships (`ai.js`, pure)

Three: with three, position 1–4 means something and the weapons always have a target ahead or
behind, while four ships stay inside the phone budget. A racing line per station: lateral
target toward the inside of the curvature ahead (smoothed), target speed √(a_lat/|κ|) with a
backward braking pass. Steering = PD on line and heading error, airbrake when the needed yaw
rate exceeds steering. A random error per track segment, difficulty Easy/Pro changes a_lat,
line tightness and the error. Items: see "Weapons and shields".

## Race (`race.js`, pure)

Countdown 3-2-1-GO (thrust locked before), 3 laps, lap times, best lap, positions by race
distance, finish screen with the order and the times.

## Track (`track.js`, pure)

Built like a turtle from pieces (turn, pitch, bank with eased ends), closed by a Hermite join,
resampled every 2 m. Done: start straight, a 90° right sweeper, a 600 m straight into a 100 m
drop, a 180° left hairpin banked 35° (r ≈ 100 m: needs an airbrake at speed), the pad straight,
a crest that launches above ~110 m/s, a 51 m loop shifted 38 m sideways, S-bends, a 90° left
sweeper, a climb, the 716 m station tunnel, a 180° left sweeper and a 221 m join. 6.8 km,
~55 s a lap. Tested: closure, spacing, orthonormal right-handed frames, 26 m clearance
everywhere, banks press down, loop, crest launch speed, pads on the deck, wrap-around.

## Input (`input.js`, its own module)

Boss (2026-09-27): **phones in landscape only.** In portrait the page shows a "turn your phone"
card over the paused scene; nothing else changes. Target frame: 844×390 landscape.
Left thumb: a horizontal steer strip in the bottom-left corner (position = steer) with the two
airbrake pads just above it. Right thumb: a vertical throttle strip at the right edge (height =
0–100 %, lift = 0) with the fire pad just left of it. Tiles along the top edge. Desktop: the
same controls with the mouse, plus silent keys (arrows, Q/E, space, wheel). Exposes
`{ throttle, steer, brakeL, brakeR, fire }`.

## Sound and music (`audio.js` + pure `mix.js`)

Web Audio with sfx and music buses, a mute and a music toggle in localStorage, starts after the
first gesture, stops when hidden. CC0 recordings only (Kenney, OpenGameArt): an engine loop
whose rate and filter follow thrust and speed (Doppler-ish pitch for passing AI, stereo pan),
airbrake, scrape, impact, pad, pickup, shot, explosion, mine, countdown, lap and finish. Music:
2–3 CC0 / CC-BY electronic tracks streamed through MediaElementSource with a crossfade,
credited in `audio/CREDITS.md` and the essay. Tests: gain maths and engine pitch.

## Scene (60 fps on a phone GPU)

- A fixed material set (one graph per family, colours as uniforms): track deck (dark metal,
  panel lines and grip texture in the shader), emissive edge strips and chevrons, energy
  walls (additive), truss, ship paint (clearcoat car paint + softbox env), canopy (clearcoat, no
  transmission), engine glow, planet, sky.
- Track as a few merged geometries from the samples: deck, rails, edge strips, walls, keel
  truss, plus instanced gantries with lights, pads and the start gantry.
- Space: a planet with atmosphere rim, night-side city lights and clouds, a sun with bloom, a
  starfield (one Points), a ring station with lit windows (instanced), far megastructure
  silhouettes.
- Effects: engine trails, instanced sparks and explosions, instanced speed lines, FOV kick,
  camera shake. Bloom on the emissive MRT only; no AO pass (budget); a light radial speed
  blur on the scene texture only at high speed. Native DPR, NeutralToneMapping.
- Views: chase (race), and an orbit view of the player's ship on the grid before the start
  (pan clamped).

## Files

`index.html`, `style.css`, `main.js`, `materials.js`, `space.js` (sky and space layers), `track-mesh.js`, `ship-model.js`,
`effects.js`, `post.js`, `ui.js`, `input.js`, `audio.js`; pure and tested:
`track.js`, `physics.js`, `items.js`, `ai.js`, `race.js`, `mix.js`, `story.js`.

## Progress (update after each step)

- [x] Research, PLAN.md, plan sent to the orchestrator
- [x] track.js + tests
- [x] physics.js + tests (14)
- [x] items.js + tests (10; a bolt costs 1.3 s, a mine 1.4 s)
- [x] ai.js + tests (7; Pro laps in ~50 s clean, Easy ~55 s)
- [x] race.js + tests, story.js + tests
- [x] audio files (9.0 MB, Opus + mp3) + audio/CREDITS.md
- [x] mix.js + tests, audio.js
- [x] input.js
- [x] materials, track-mesh, ship-model, effects, post (the sky lives in materials: baked once into a
  1024² HDR cube map at load, because the analytic planet and stars are too heavy per pixel on a
  phone; only the sun stays live and blooms)
- [x] ui.js, index.html, style.css, main.js (loader borrows `scramjet`)
- [x] Gates: node --check, node --test (57), eslint (no-undef, no-unused-vars, local flat config); RESULT sent to the orchestrator

## Round 2 (orchestrator, 2026-09-27): speed, ship, space, impacts, sound, review harness

Measured in round 1: 4.0 s load, 60 fps desktop WebGPU, 37 draws, 153k tris, 67 programs, 2 late
builds (ship shadow materials). Boss: "a lot of work left on the graphics, the ship, the impacts
and the ship's sound"; "even more sense of speed"; "a star backdrop with parallax".

- [x] Fixes: ship shadows compiled in precompile (ships receive shadows, so the shadow pass runs
  while they are the only thing drawn); item pads go dark for a while after a pickup; an expiring
  mine fizzles; keys pass through while the essay is open; fewer programs (shared materials).
- [x] Speed (priority 0): a lower camera, FOV 70° → 95° with speed, a punch on every pad;
  near-field posts and lights at short spacing; radial blur and edge streaks by speed in post;
  high-frequency vibration at top speed; wind dust past the camera; exhaust trails stretch.
- [x] Ship: a flat delta hull with a sharp nose, pods, fins and intakes; panel lines, a livery
  with stripes and a race number; clearcoat; a tinted canopy; thin nozzles with a hot core and
  a plume that grows with thrust; a hover glow on the deck; roll and pitch; moving airbrake flaps.
- [x] Track: panel seams, skid marks, wear, a roughness pattern, streaks of the chase lights;
  racing-line lights, chevrons on the bends, scrolling boost pads, billboards and holograms;
  energy walls that flash where a ship touches them; distance haze.
- [x] Space (`space.js`): layered depth. A baked far layer (Milky Way, nebulae, galaxies), star
  shells at several distances (parallax), dust and small rocks near the track; set pieces: the
  planet (lit side toward the sun, no blown-out white) with rings and a moon, a shipyard with
  blinking beacons, far track sections with light trails, a gas giant; a sun flare with ghosts,
  a planet rim light on the ship; meteors and far traffic.
- [x] Impacts: wall sparks, a scrape trail, a wall flash, shake by hit speed, a chromatic kick;
  bump sparks; a bolt explosion with a shockwave ring, debris and a flash; a mine EMP ring and a
  crackle on the hull; a hex shield bubble.
- [x] Sound: a layered engine (hum, whine with thrust and speed, turbine with speed), wind by
  speed, airbrake hiss, a boost whoosh, scrape and impacts by strength, AI pass-by doppler.
- [x] Review harness: `?autopilot`, `window.__antigrav.review` (jump, give, fire, hitWall,
  sectionNames), `perf.frameMsP95` over 5 s.
- [x] Gates: node --check, node --test (60), eslint; a node smoke test builds the track, ships,
  effects and space. Not checked in a browser (orchestrator reviews). RESULT sent.

## Round 3 (orchestrator review, 2026-09-27): trails, controls, giant, glare, station, camera, ship, impacts, perf

Measured before (orchestrator, WebGPU 1440×900): p95 21 ms, 53 draws, 209k tris, 94 programs.

- [x] Plumes: short additive cones with a hot blue-white core, gone within about a ship length;
  one thin faint ribbon from the centre nozzle instead of three opaque beams.
- [x] Touch controls only on coarse pointers; a compact top HUD below 480 px of height.
- [x] Gas giant: a lit sphere with a terminator, turbulent bands, a storm oval, limb darkening and
  a warm rim. The "debris cards" were the planet's night-side city blobs: now small, sparse lights.
- [x] Glare: a smaller, dimmer flare; god rays clamped; the sun occluded by deck, station and
  torus proxies; a rougher deck.
- [x] Station hull: 6×4 m plates with seams, small sparse windows in deck rows, low emissive.
- [x] Camera: kept inside the deck volume; no gantries or boards over the drop, hairpin, crest,
  loop or tunnel.
- [x] Ship: a flat, low wedge with sharp chines, pods blended into the hull, a low canopy,
  creased normals, the race number on the pod tops.
- [x] Impacts: sparks, rings and fireballs move with the ship (they were left behind in the
  world at 120 m/s), a bigger bolt fireball, a wall flash.
- [x] Perf: every InstancedMesh compiled its own vertex program (three puts small instance
  arrays in a per-mesh uniform buffer); forcing the attribute path plus single-pass transparents
  and disposing the bake and PMREM passes: 94 → 62 programs.
- [x] WebGL fix: GLSL pow() of a slightly negative base is NaN, which the bloom spread over the
  whole frame (black screen on the fallback); every pow(1 − x) is clamped.
- [x] Gates: node --check, node --test (60), eslint; checked in a browser on WebGPU and WebGL 2.

## Round 4 (orchestrator, 2026-09-27): deck tone, shadow, speed, sparks, livery, rivals

- [x] Deck: darker blue-grey plates, a weak specular (0.06) and no metal, blue-grey lane dashes.
  Measured deck patch (mean sRGB, same jump points): start 130 → 68, finish 97 → 39, esses 98 →
  66, crest 37,85,108 → 7,26,37.
- [x] Shadow: partial (intensity 0.55) and soft (radius 4): no black hole under the ship.
- [x] Speed: streaks from cruising speed (240 thin lanes), a stronger radial blur, posts every
  8 m, a 20° FOV punch on pads that decays slower.
- [x] Sparks: small (5 cm), hot, stretched by their velocity as seen from the camera (they were
  stretched by the world velocity, 110 m/s, into 1.6 m cards). The chase camera keeps 2.6 m
  from the barriers.
- [x] Livery: two-tone (the team colour on the body, a dark shade on the pods), a white
  pinstripe, the number on the pods, neon chines and a glowing underside in the team colour.
- [x] Rivals: a pilot more than 60 m ahead of the player lowers its top speed, by up to 10 % at
  300 m (tested); the player and the pilots behind are never slowed.
- [x] Desktop: the pads stay, at 70 % size and low opacity in the corners; full on hover.
- [x] Gates: node --check, node --test (61), eslint; checked in a browser on WebGPU and WebGL 2.

## Round 5 (orchestrator and Boss, 2026-09-27): impacts, streaks, flying off, track, ship

- [x] Contact between ships: separated along the smaller overlap, so a rear-end touch never
  snaps the ships sideways; the one behind is held to the speed of the one in front, which never
  gains. Each ship without a shield pays speed (4 % + 1.2 % per m/s of closing speed, at most
  20 %), 0.25 s of thrust and a wobble; a side hit knocks the nose away. One bump per contact
  (0.6 s cooldown). Tested: rear-end, shield, cooldown, nose-to-tail.
- [x] Streaks and radial blur radiate from the vanishing point of the motion (the player's
  velocity projected on screen, eased, clamped to the middle 70 %), not from the screen centre;
  only over near geometry, never in the sky.
- [x] Flying off: above the wall top (3.3 m) the wall does not stop a ship; past the rail it is
  off: no field, grip, steering, pads, items or mine pull. After 1.5 s it is put back centred
  where it left, at 56 m/s, and its race distance loses the run it flew: about 3.3 s at racing
  speed (measured). The grip in the air drops like the steering (35 %), so a jump keeps its
  drift. The wall height lives in track.js for both the physics and the mesh. Tested.
- [x] Track: a `roll` piece field; two corkscrews (a left roll into a second loop on the back
  straight, a right roll on the climb) and a second loop. Lap 6.8 → 7.2 km; the join gap 221 →
  200 m. The bank takes the short way round between samples (a 360° bank next to 0 spun the deck
  inside one sample). Tested: both loops invert, both corkscrews invert and come back level with
  no push, and the deck frame never turns more than 6° between samples.
- [x] Ship: no bubble canopy, round jet cans or tile grid. A faceted low canopy flows into a
  sharp dorsal ridge; flat slot nozzles and slot plumes; taller raked fins; an arrow livery (team
  colour forward, a dark shade on the rear flanks, a white pinstripe on the raked edge) with raked
  panel seams.
- [x] Rivals fade within 4–6.5 m of the camera (a side-by-side rival is about 8 m away).
- [x] Races (3 laps, pro): autopilot 1, 3, 2, player 4th, spread 1.33 s (171.01–172.33 s), no
  fly-off, never stuck, max height 21.5 m. Synthetic keys 1, 2, 3, player 4th, spread 1.40 s
  (170.68–172.08 s), the player flew off once and came back, the rivals never did, never stuck.
- [x] Perf at load 24: WebGPU 60 fps, p95 19 ms, 48 draws, 202k tris, 62 programs; WebGL 2 the
  same (p95 19.2 ms); no console errors.
- [x] Bump: a moment of lost grip (0.35 s at 25 %) so the shove carries; sparks at the contact and a camera jolt, no chromatic flash; review.bump() forces one. Tested.
- [x] Gates: node --check, node --test (76 here, 248 lab-wide), eslint.

## Round 6 (Boss via orchestrator, 2026-09-27): engine sound

- [x] The player's engine is synthesized in `engine-sound.js`: sines and filtered noise only, no
  recorded loop (the Kenney `engine` and `thrust` loops and the sawtooth hum/whine are gone).
  Turbine whine f and 2.01 f (150 Hz at rest to about 1.1 kHz flat out, smooth), blade air as
  narrow noise at 2 f, a sub sine and a noise rumble with the thrust, a 100/200 Hz field hum, an
  air rush rising with speed. One engine bus (0.3) into a gentle compressor; every parameter
  glides (setTargetAtTime, 50 ms). Rival Doppler softened (c = 700 m/s, ±100 m/s → 0.875–1.17)
  and smoothed (250 ms). Tested in mix.test.js: smooth rising pitch, rumble on thrust, wind on
  speed, headroom (layer gains sum ≤ 1), gentle Doppler.
- [x] Offline render of 0 → 139 m/s at full throttle (real physics), 10 s: peak −11.4 dBFS, RMS
  −21.9 → −21.3 dB, spectral centroid 302 → 2517 Hz.
