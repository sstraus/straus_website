# Lab prototypes

This folder holds the prototypes for the new straus.it virtual lab. Each prototype is one
interactive 3D experiment. Boss chooses the directions from here. The chosen ones then move to
`lab/<name>/` with a card in `lab/index.html`, a sitemap entry and a version bump.

Status on 2026-09-27: every prototype except `tennis-racket` was built by GPT-6 Sol agents
that worked without visual feedback, and Boss rejected most of the results. From now on, all
agents run on Claude Opus 5.5. This file is the shared brief for them.

**Target (Boss, 2026-09-27):** how things really work. Very technical, very advanced technology
that people use or hear about but cannot understand (a chip fab, a reactor, inertial
navigation). Classroom curiosities (a magnet in a copper tube, a cloud chamber) are rejected.
Each bench is one story with one surprise inside a spectacular object you can open, not an
"A vs B" diagram.

## Quality bar (not negotiable)

- **Reference level:** <https://sael.net/plane-of-focus/>. The goal is an end-user "wow": a
  physical diorama that a non-engineer understands in 10 seconds and wants to touch.
- **Best existing prototype:** `../tennis-racket/`. Boss called it "much better". Match its level
  or exceed it.
- **Very high quality rendering.** "No pseudo-vector junk made of 5 nodes." Think product
  render, not diagram:
  - Geometry: bevelled edges, no faceted curves, and real sub-parts (screws, fins, gaskets,
    labels, cables).
  - Materials: PBR with procedural surface detail (brushed metal, clearcoat, copper, glass
    transmission, concrete and plaster grain).
  - Lighting: HDR environment, soft contact shadows, AO, and a key and rim light that shapes
    the forms.
- **Technically correct.** The installation, the parts and their connections are what a
  specialist would build. Every pipe and cable is routed and supported. Nothing floats in the
  air.
- **Readable.** One story on screen at a time. At most 3 labels visible. Everything else
  appears on tap/hover, in the exploded view or in the essay.

## UX rules

- **Mobile first.** Design for a 390×844 portrait phone, then scale up to desktop.
  - Touch gestures: tap = tooltip (what hover does on desktop); second tap or a card button =
    fly to the part and open its spec card; one-finger drag = main gesture or orbit;
    pinch = zoom; double-tap = focus.
  - Controls sit in a compact bottom sheet within thumb reach, with touch targets of at
    least 44 px.
  - **Show no keyboard hints anywhere.** Shortcuts can stay on desktop, but they are silent.
    Exception (Boss, 2026-09-27): a game whose keys are its controls, such as antigrav,
    teaches them.
- **One main gesture** per experiment, a few presets, 3 metric tiles and one live sentence
  that explains what happens now.
- **Direct manipulation:**
  - hover or tap tooltips with live numbers on the objects;
  - click to fly the camera to a part, with a spec card;
  - free zoom;
  - **free pan** (Boss: "only rotate, no way to move it, a big limit"). Never set
    `enablePan = false`. Desktop: right-drag (and ctrl/shift + left-drag) pans. Phone:
    two-finger drag pans (`touches.TWO = THREE.TOUCH.DOLLY_PAN`). `screenSpacePanning = true`.
    Clamp `controls.target` to a box around the bench, so the model cannot be lost. Presets,
    double-tap and "reset" bring the target back;
  - a cutaway OR an exploded view that shows the inside (one is required, not both).
- **Loading is part of the show.**
  - Show nothing half-rendered before the loader.
  - **Standard look: the ferrofluid loader** (Boss: "much better than the others' progress,
    use it as the standard"). A coloured pen line drawing of the bench draws itself while the
    shaders compile, with one plain-words label and a thin bar below. Then it hands off to the
    rendered scene with no blank frame. The drawing is the bench's own hub sketch
    (`lab/lib/sketches.js`), so the index card and the loader match. Use the shared module
    `lab/lib/intro.js` (see "Loader standard" below) and do not build a local loader.
    Parts that assemble after the hand-off are optional.
  - Leave no blank frame and no flash between the loader and the scene (see "Warm-up" below).
  - Boss: "it takes very long and there is no evidence of progress, people close the page".
    Something alive within 1 s, the bar moves at least every 0.5 s (compile per group with
    `compileAsync` and yield a frame between steps), scene ready within about 6 s on a laptop.
    Log each load phase with `performance.now()` and report the timings.
- **Pause when hidden.** On `visibilitychange` (hidden), call
  `renderer.setAnimationLoop(null)` and stop the simulation. On return, reset the clock so
  `dt` does not jump.
- **Back and follow links (Boss: a standard for every page).** Every bench and the hub carry
  "← Lab" and a clearly visible "Follow for more" X button, from the shared
  `lab/lib/links.js` + `lab/lib/links.css`: put `<nav id="lab-links"></nav>` in the layout
  (always visible, on the phone too, not hidden in the essay), link the CSS and import the
  module. Do not write local copies of these links.
- **Style: site accents only.** JetBrains Mono for numbers and labels, the site palette and a
  light glass UI. No Mac terminal windows.
- **Sound: trial FAILED** (Boss: "obscene and unreal"), removed. Do not add sound anywhere
  without his request (exception: `battle-dice`, Boss, 2026-12-26: CC0 recordings, one per contact).
  Root cause: pure oscillators and noise with guessed parameters, for events that make no sound
  (a phosphor hit, marbles in a vacuum). If sound returns, use a hybrid: CC0 recordings driven
  by the simulation, and only on benches where the sound physically exists.
  The old trial rule, kept for history: procedural Web Audio only, no audio files. Quiet and
  tasteful. It starts after the first user gesture, has a remembered mute toggle, stops when the
  tab is hidden, and lives in its own module. Browsers block audio before a gesture, so the
  loader is silent and sound starts on the first tap. Extend it to the other prototypes only if
  Boss likes the trial.
- **Text:** English copy, short and human. A `?` essay carries the honest physics: what is
  modelled, what is simplified, and the real history.

## Common visual style (baseline from `../tennis-racket/`)

All prototypes share one look. Start from these values and change them only with a reason
that the scene needs (for example a daylight exterior). Copy the code, do not import across
prototype folders.

- **Crisp, not light.** Boss (2026-09-27): the image must be sharp and saturated, not blurry
  and washed out. Performance is secondary; do not trade sharpness for speed.
  - Pixel ratio = `window.devicePixelRatio` (native). Never cap it and never drop it at runtime.
  - `NeutralToneMapping`, exposure about 1.0. ACES desaturates and flattens the highlights.
  - No depth of field at rest. A light DOF is allowed only during a fly-to or a close-up.
  - Bloom only on real emitters (emissive MRT, see Post), never on the whole scene.
  - Fog light or absent. The subject must stand out clearly from the backdrop.
- **Renderer** (`../tennis-racket/main.js:64-69`, adjusted by the rules above): native pixel ratio,
  `NeutralToneMapping`, `PCFShadowMap`, shadow maps 2048 or more.
- **Backdrop** (`main.js:73`): a vertical gradient `backgroundNode` from `#141d2c` (top) to
  `#05070b` (bottom). The object floats in a dark studio. There is no flat black and no visible
  horizon line.
- **Environment** (`main.js:108-110`): `RoomEnvironment` through `PMREMGenerator` (blur 0.04),
  `environmentIntensity` 0.22. It adds reflections only; the lights shape the forms.
- **Lights** (`court.js:203-235`):
  - hemisphere `0x2a3d5c` / `0x07090d`, 0.5;
  - warm key spot, 420, cone 0.3, the only shadow caster (2048 map, bias −0.0002,
    normalBias 0.02);
  - cool rim spot `0xd6e4ff`, 320, from the opposite side;
  - soft fill `0xbcd4ff`, 90, from behind the camera, so the front is never a silhouette.
- **Post** (`post.js`): a normal pre-pass → GTAO (resolution scale 0.5, radius 0.6) fed into
  the main pass with `builtinAOContext`; bloom on an emissive MRT output only, with the strength
  set per prototype (a glowing filament needs more than a tennis court). No DOF at rest.
- **Materials:** `MeshPhysicalNodeMaterial` with clearcoat for painted or lacquered parts,
  `MeshStandardNodeMaterial` with high roughness (0.85–0.95) for matte surfaces, and
  metalness 0.6–0.75 with roughness 0.4–0.45 for steel. Every surface gets a procedural
  detail (noise, grain or brushing). A flat colour is a defect.
- **UI** (`style.css:1-14` and the rules below them):
  - site palette variables `--bg #0d1117`, `--blue #58a6ff`, `--link #79c0ff`,
    `--green #3fb950`, `--orange #ffa657`, `--red #f85149`, `--purple #d2a8ff`;
  - glass panels `rgba(20,26,36,0.42)` with blur;
  - Inter for text, JetBrains Mono for numbers;
  - a segmented control with a white "on" pill;
  - a title with the link → blue → purple gradient.
- **Colour meaning,** the same in every prototype: blue/cyan = cold or low energy,
  orange/red = hot or high energy, green = good or efficient, purple = quantum or special.

## Techniques that work (from the agents' feedback, 2026-09-27)

- **Phone framing:** fit the model with its width and height, then `camera.setViewOffset` to the
  free band between the top tiles and the bottom sheet (`../ferrofluid/main.js`, framing code). A
  fixed distance factor does not work.
- **Unlit and additive materials:** set `mrtNode` explicitly, or their glow leaks into bloom and AO.
- **Reflections:** `envMapIntensity` has no effect without `material.envMap`; `scene.environment`
  alone is not enough. Hero materials (chrome, liquid) get their own envMap.
- **Warm-up, more:** keep lights always in the scene and fade them with intensity 0, never with
  `visible`. Run every compute kernel once during the warm-up, or the first use stalls.
- **Cutaway:** a `ClippingGroup` wedge (`clipIntersection = true`) plus separate section-cap
  meshes that turn with the plane.
- **Picking:** raycast simple pick volumes on layer 1 (`raycaster.layers.set(1)`), or an analytic
  plane for a displaced surface. Never raycast a detailed or GPU-displaced mesh.
- **Cables:** sample the curve and lift each sample onto the surface. Catmull-Rom overshoot
  pushes cables into the plate.
- **Canvas textures** (panels, labels): `await document.fonts.load(...)` before you draw them.
- **Instanced sprites:** set `mesh.count` to the slots in use.
- **Copy as logic:** keep the screenplay in a pure `story.js` and test it (sentences of 72
  characters or less, a banned-jargon list), as in `double-slit/`.
- **Headless smoke build:** build the scene graph in Node against `/tmp/tp/package` to catch
  import errors, NaN geometry and collisions. It does not compile shaders: only the parent's
  browser check does.
- **Tests** live next to the code as `*.test.js` in the prototype folder (heat-pump keeps
  `tests/lab/heat-pump.test.js`). No draw-call budget: quality first, but report vertex counts.

## Tech

- three.js r186 `WebGPURenderer` through the import map `lab/lib/importmap.js`. `?webgl`
  forces the WebGL 2 fallback.
- Post-processing is TSL with `THREE.RenderPipeline`, using
  `three/addons/tsl/display/{GTAONode,BloomNode,DepthOfFieldNode}.js`.
- Use `PCFShadowMap`. `PCFSoftShadowMap` was removed in WebGPU.
- **Warm-up (fixes "the screen appears, disappears, computes, appears again"):**
  - The cause: `renderer.compileAsync(scene, camera)` compiles only the plain render. The post
    passes (MRT `pass()`, GTAO, bloom, DOF, output quad) compile synchronously on the first
    `pipeline.render()`, and r186 has no async API for them (`renderAsync` is deprecated).
  - The fix: while the loader is still opaque, run 2–3 real `pipeline.render()` frames. Every
    object that can ever appear must be in the scene and visible during these frames. Hide
    objects with opacity or scale 0, not `visible = false`.
- **Physics:** keep it free of three.js and test it with `node --test`. Each test names the
  plausible bug it catches. GPU code mirrors a tested CPU reference.
- `/tmp/tp/package` holds the three r186 npm package for checking API names.
- Serve the site locally with `python3 -m http.server 7080` from the repo root.

## Loader standard

`lab/lib/intro.js` + `lab/lib/intro.css`, with the pure progress model in
`lab/lib/intro-core.js` (tested in `tests/lab/intro.test.js`). Ferrofluid is the reference.

**What the user sees.** The bench's hub sketch draws itself in colour, stroke by stroke, in the
order the pen drew it on the hub. The stroke progress is the real load progress. One label in
plain words ("Compiling the coil") and a thin blue-to-orange bar sit below the drawing. When the
scene is on screen, the drawing fades out and the label and bar move to the bottom edge, while
optional parts assemble. Then they fade. Nothing stalls:

- the bar follows real progress, and between reports it creeps towards the end of the current
  step (never past it), so it moves even when a step reports nothing;
- a glint runs along the bar on the compositor, so it moves even while a shader compile blocks
  the main thread;
- the dashed field loops of the sketch flow in CSS.

**Page markup.** In `<head>`, after the import map and before the bench's own module:

```html
<link rel="stylesheet" href="../../lib/intro.css">
<script src="../../lib/importmap.js"></script>
<script type="module" src="../../lib/intro.js"></script>
<script type="module" src="main.js"></script>
```

and in `<body>`: `<div id="lab-loader" class="lab-loader" data-sketch="<name>" data-seed="<n>"></div>`.
`data-sketch` is the export name in `sketches.js`. `data-seed` is the hub seed, index × 97 + 13
(the index in `lab/experiments.js`), so the wobble matches the hub card. intro.js starts drawing
before three.js has downloaded. The bench canvas starts at opacity 0 and fades in when the bench
adds `scene-ready` to `<body>`.

**API** (`import { loader, precompile, warmUp, nextFrame } from '../../lib/intro.js'`). Do not precompile with `compileAsync`: three r186 keys render objects by render context and call depth, and a pass renders nested in the pipeline, so compileAsync results are never reused.

| Call | What it does |
|---|---|
| `loader.expect(n)` | Planned number of steps, the module download ("Loading three.js") included. More steps than planned are fine. |
| `loader.step(label)` | Starts a step with this label. The previous step gets its timing row. |
| `loader.progress(f)` | Progress inside the current step, 0..1. Late, smaller reports are ignored. |
| `loader.handoff()` | The scene is on screen: the drawing fades, label and bar move down. |
| `loader.ready()` | Load over: logs `console.table` of the rows, stores them on `window.__lab.loadTimes`, fades out. |
| `loader.fail(error)` | Shows "Could not start: …" in red. A module that fails to download or throws while it loads does this by itself. |
| `precompile(renderer, { scene, render, groups })` | One step per `[label, objects]` group, through the REAL frame: `render` is the bench's own frame, e.g. `() => pipeline.render()`. Every renderable is hidden, then the group's objects are shown one at a time (one per shader key) and rendered, with frustum culling off for that object, and in a new node frame (the passes render once per node frame, and three advances it only once per browser frame). GPU pipelines are requested asynchronously (as compileAsync does), so the driver can compile them in parallel; each group waits for its pipelines. Shaders, shadow materials and post quads are built with the exact contexts of a real frame; the bar moves per object. Objects hidden with `visible = false` are not compiled. It also re-allocates the transmission copy textures after a resize (three r186 shares one image between them, so growing the window after a small load overflowed the copy). `render` is required. |
| `warmUp(renderer, [[label, render], ...])` | One step per real frame, waiting for the GPU after each (`onSubmittedWorkDone` on WebGPU). Compiles the post passes and shadow maps that `precompile` cannot reach. |

**Timing table.** Rows start at navigation (`performance.now()`), one per step, plus `total`.
After `precompile` starts, each row also has `builds` (node builds, the costly JS part),
`pipelines` and `programs` created in that step, `js` (ms in render calls: node builds and pipeline
requests) and `gpu` (ms waiting for the GPU: driver compiles and the frames). `window.__lab.network`
has the requests, the kB downloaded (0 from the HTTP cache) and the time of the last byte. Warm-up rows should build only the post quads
and the shadow materials; anything else is a precompile miss, listed with object and material in
a second console table and on `window.__lab.builds`. Read them before optimising. An unnamed
object shows as its type and geometry, with its nearest named ancestor in `in`: name the stage
groups and the materials, so the table says which part missed.

## Process

- The parent session (Boss's "Lab redesign") coordinates the work. Agents are TUICommander
  agents running Claude Opus 5.5. All instructions come through spawn prompts and messages,
  not files.
- **Only the parent opens a browser.** It uses one browser at a time and closes it after each
  check. Agents never open a browser.
- The parent does the visual direction for **one prototype at a time**:
  1. It checks the page on phone and desktop, in WebGPU and `?webgl`.
  2. It compares the result with `../tennis-racket/` and the reference site.
  3. It sends precise corrections.
- Boss sees a prototype only after it passes that review.
- Each agent owns only its own folder. There are no git mutations, no version bumps and no
  sitemap changes until Boss picks the winners.

## Lessons learned

- Agents that never saw their own output produced diagrams, not renders. The parent's review
  in a real browser is the only visual check. Describe in your RESULT what the user should see
  on screen, so the parent can compare it.
- Simplified geometry reads as "pseudo-vector". A part is credible only when it has the
  sub-parts a specialist expects (brackets, valves, fasteners, insulation, seals).
- Particle streaks that stand for invisible quantities (heat, radiation) confuse users. Show
  the quantity on real surfaces (a thermal-camera colouring, a glow, a plume), and keep
  particles for things that really flow (air, water, electrons).
- `visible = false` during the warm-up skips the shader compile of that object. When it
  appears later, the frame stalls. Use opacity or scale 0.
- Coplanar faces flicker (z-fighting), especially at the bottom of the screen on mobile GPUs.
  Offset stacked layers by at least 1 mm, or use `polygonOffset`.
- Any shortcut label is a keyboard hint. Boss rejects them on sight.

## Prototypes

`index.html` is the lab hub: one pen sketch per experiment (`lab/lib/sketch.js` renderer,
`lab/lib/sketches.js` drawings, `lab/experiments.js` list, tested in `lab/hub.test.js`). The loader
draws the same sketch. When you change what a scene shows,
keep its sketch true to it. Promote the hub to `lab/index.html` with the winners.

| Folder | Idea | Boss's verdict | What it needs |
|---|---|---|---|
**Version 1.0 (Boss, 2026-09-27):** publish first, then work on the rest. v1.0 = tennis-racket,
ferrofluid, heat-pump (only with summer/winter, the inverter and the changeover sequence);
double-slit joins only if the rewrite convinces in time. No new bench agents start before
v1.0 is online. The hub already shows every coming bench as a sketch on the drawing board.

| Folder | Idea | Boss's verdict | What it needs |
|---|---|---|---|
| `../tennis-racket/` | Intermediate axis (Dzhanibekov) flip of a thrown racket | Best so far | PUBLISHED in v1.0 (lab/tennis-racket) |
| `../ferrofluid/` | Ferrofluid spikes on an electromagnet; drag a magnet over the dish, DC/AC, tap ripple | Loader is the standard for all benches | PUBLISHED in v1.0 (lab/ferrofluid) |
| `double-slit/` | Tonomura-style build-up: marbles make two bands, single electrons make stripes, an eye on the slits kills them | "You cannot understand it, it is terrible" (side-view bench) | Rewrite done; fringes must show on the screen itself, lamp light off the screen, load time |
| `../heat-pump/` | Air-to-water R290 monoblock, inverter, summer/winter via the 4-way valve | "Much better than before, still simplistic" | PUBLISHED in v1.0 (lab/heat-pump) |
| `engines/` | 4-cylinder engine vs PMSM, exploded, slow motion | Restarted | c2-engines, not in phase 1 |
| `ct-mri/` | One patient, two machines: CT rotating tube vs MRI spins; same slice, different contrast | Boss: interesting | Redo to the standard; k-space only in the essay |
| `skyscraper/` | Tuned mass damper (Taipei 101), 2-DOF with Den Hartog tuning | Not reviewed | Redo to the standard |
| `brakes/` | Disc brakes (glowing disc) vs regenerative braking | Not reviewed | Redo to the standard |
| `scramjet/` | Rocket vs scramjet: shocks, airflow, moving sky | "The most insipid thing so far" (first version) | Restart at the new quality bar |
| `meanwhile/` | Parallel world history, 10,000 BC to today: 8 regional lanes, a fixed "now" line, 8 phases, deep-dive cards, "As taught" school thread. 2D canvas, not three.js | New (2026-10-04), not reviewed | Boss review; live check of gestures and fly-to animations (rAF untested: screen was locked) |
| `../battle-dice/` | Dice tray for two players: 1 to 3 red dice attack, 1 to 3 blue dice defend, each side throws its own, the tray compares them. A tool, not a physics story | Approved for publication (2026-12-26) | PUBLISHED (lab/battle-dice) |

Nothing is dropped without Boss's explicit decision.

**Next benches (approved 2026-09-27):**

- **GPS + inertial navigation:** GPS tracks the true position; in a tunnel the signal is lost
  and the inertial ghost drifts away (0.01 m/s² accelerometer bias gives 1.8 km in 10 min;
  gyro error grows faster); at the exit GPS corrects it (fusion). MEMS accelerometer and gyro
  in cutaway. GPS: 4 satellites, time of flight, relativity (about 11 km/day if ignored).
- **EUV lithography (ASML):** a laser hits about 50,000 tin droplets per second, the plasma
  emits 13.5 nm light, multilayer mirrors carry it to the reticle and the wafer.
- **Nuclear reactor:** chain reaction, control rods, moderator, why it cannot explode like a
  bomb, Cherenkov glow in the pool.
- **Turbofan:** exploded stages, bypass air gives most of the thrust, throttle and airflow.
- **Lithium-ion battery:** ions shuttling between the layers, why fast charging heats, how the
  cell ages (SEI growth, lithium plating, dendrites).

### Heat pump: open defects

- **House:** Boss called it awful. It must become a credible room cutaway with a layered
  wall, foundation, slab, floor build-up, a window and furniture for scale.
- **Heat emission:** the particle streaks in the room must go. Use a thermal-camera toggle
  that colours surfaces by temperature, plus a warm-air plume over the radiator. Keep the
  streaks outside only, for air and electricity.
- **Pipes:** route them like an installer, from the plate exchanger through the unit base,
  the trench, a sleeve in the foundation and the manifold, to the underfloor serpentine or
  the radiator valves. Add a test that fails when a pipe floats.
- **Radiator:** model a type 22 steel panel on brackets, with a TRV, a lockshield and a bleed
  valve.
- **Flicker:** something blinks at the bottom of the screen. It is probably z-fighting
  between coplanar ground, trench or slab faces.
- **Keyboard hints:** `index.html:61` (`1 2 3 · [ ]`) and `index.html:80` (`drag orbit · scroll
  zoom · E explode · Esc return`) break the mobile-first rule. Remove them.
- **Physics:** `physics.js` is correct and tested (COP, powers, R290 pressures, return water)
  and stays as it is.

### Other ideas from Boss (backlog)

- Aeroplane vs bird
- Rocket vs jet engine vs scramjet
- Superconductor levitating on a magnetic track
- Acoustic levitation
- A liquid that seems to mix and then un-mixes
- Gas hob vs induction hob
- Ship vs submarine
- Helicopter vs quadcopter
- Solar panel vs wind turbine
- Aeroplane wing vs helicopter blade
