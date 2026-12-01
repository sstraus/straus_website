# Mars Rover: plan

**Title:** "Mars Rover". **Slug:** `mars-rover`. Status: prototype in `lab/proto/mars-rover/`.

Boss (2026-09-28): "Using our framework, a game like Tiny Wings and Alto's Odyssey called Mars
Rover: a rover runs on broken Martian terrain, with catchy physics, and the only thing you can do is
jump at the right point so you do not hit the next bump badly."

The shared brief `lab/proto/README.md` applies in full (quality bar, loader standard, links, pause
on hidden, no sound, crisp renderer). The README's exception for games applies: a game whose keys
are its controls teaches them ("Tap or press space to jump").

## The game

- **One action: jump.** Tap anywhere, click, or press space. Only while at least two wheels touch
  the ground; nothing happens in the air. No throttle, no steering, no tilt control.
- **The rover drives itself** at a target speed that rises with distance. Gravity does the rest:
  downhill it gains speed, uphill it loses it (the Tiny Wings engine).
- **The skill is where you jump.** Jump on a crest and you fly over the next ridge and land on its
  far slope, falling along the ground: a clean landing, and the slope pushes you faster. Jump too
  early or too late and you land on the rising face of the next bump, nose first: a hard hit that
  damages the hull, or a body strike that ends the run.
- **Landing grade** comes out of the physics, not out of a timing window: the angle between chassis
  and ground at touchdown, and the speed along the ground normal. Perfect / good / hard / crash.
- **Hull** 100 %. Hard landings cost hull by severity, perfect landings build a streak and a
  short speed boost. Hull 0 or a body strike ends the run. Score = distance; best is remembered.
- **A sol passes as you drive:** butterscotch day, a blue sunset (real: Martian dust scatters blue
  light forward), night with stars and Phobos and Deimos, dawn. Alto's Odyssey is the reference for
  the atmosphere; the rendering stays a PBR product render per the README.

## Physics (pure, tested, `physics.js`)

2D rigid chassis with three suspended wheels (the rocker-bogie is drawn from the wheel heights),
raycast-style suspension along the body's own axis, spring + damper + bump stop, traction limited by
friction, Mars gravity, a (negligible, and shown to be) aerodynamic drag, fixed substeps. Real rover
sizes (Perseverance), game speeds (about 300× the real one, said so in the essay).

## Modules

Pure (node --test): `terrain.js` (seeded infinite profile: long hills, ridges, craters, a flat
start, difficulty ramp, slope bounded), `physics.js`, `game.js` (grading, hull, score, streak, the
sol cycle), `story.js` (coach sentence ≤ 72 chars). Rendering: `main.js`, `rover-model.js`,
`world.js` (terrain chunks, rocks, sky, far mesas, dust), `post.js`, `ui.js`, `index.html`,
`style.css`. Hub card appended to `lab/experiments.js` (open: false, seed 16 × 97 + 13 = 1565) and
a `marsRover` sketch in `lab/lib/sketches.js`.

## Acceptance

- Playable on a 390×844 phone (tap) and desktop (click / space), 60 fps target.
- Every README rule met; `node --test lab/proto/mars-rover/ lab/hub.test.js tests/lab/` passes.
- Every Mars number in the essay verified against NASA/JPL and cited.
