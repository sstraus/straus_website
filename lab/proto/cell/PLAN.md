# Cell: plan

**Title:** "The cell that dies for you". **Slug:** `cell`. Status: prototype in `lab/proto/cell/`.

Boss (2026-09-28): "Life of a cell. From its birth to its death, how it fights viruses, and all
its components, which can be exploded in detail. Super wow effect."

This plan is the bench's own brief. The shared brief `lab/proto/README.md` (quality bar, UX
rules, loader standard, links, pan, style, techniques, lessons) applies in full. Where the two
disagree, the README wins, except where this plan says so explicitly.

## The story and its surprise

One human airway epithelial cell (a secretory "club" cell of the bronchiole, the kind that
still divides) lives one life on a scrubbable timeline. It is born by division, works, is
infected by influenza A, fights, and dies.

**The surprise:** the cell's strongest weapon against the virus is its own death. It raises an
alarm (interferon) that protects its neighbours, it shows pieces of the virus on its surface
(MHC class I), and a killer T cell makes it dismantle itself cleanly (apoptosis) before the
virus can finish its copies. A tidy death saves the tissue. A messy one (necrosis) would spill
the virus and inflame everything.

A non-biologist must get this in 10 seconds from the live sentence and the picture.

## Chapters (the timeline)

The **main gesture** is a timeline scrubber "Life" with play/pause, in the bottom sheet. The
chapters are the presets (segmented control). Time is compressed and not linear; the tile shows
real time since birth. Every chapter has one live sentence per beat (`story.js`) and one camera.

1. **Birth (mitosis).** Condensed chromosomes line up on the spindle, sister chromatids pull
   apart, the cleavage furrow (actomyosin ring) pinches, two daughters. We follow one.
2. **Life (the factory).** Nucleus → mRNA through a nuclear pore → ribosomes on the rough ER →
   Golgi → secretory vesicle carried by a kinesin that walks along a microtubule → exocytosis
   of mucus proteins. Mitochondria make ATP. This is the chapter for the exploded view.
3. **Infection.** Influenza virions (about 100 nm, haemagglutinin and neuraminidase spikes)
   bind sialic acid on the surface, enter by endocytosis, the endosome acidifies, the viral
   RNA segments (vRNPs) travel to the nucleus, the cell's ribosomes make viral proteins, new
   virions bud from the membrane.
4. **Defence.** RIG-I senses viral RNA → MAVS on the mitochondria → interferon is secreted and
   neighbours switch to the antiviral state (they glow a calm "shielded" colour). The
   proteasome chops viral proteins, MHC class I carries the peptides to the surface. The
   viral NS1 protein fights back (it blocks part of the alarm): the arms race.
5. **Death (apoptosis).** A CD8 killer T cell docks on MHC-I (immunological synapse), releases
   perforin and granzymes, caspases switch on, the cytoskeleton lets go, the membrane blebs,
   the nucleus condenses and breaks up, the cell packs itself into apoptotic bodies, a
   macrophage eats them. A toggle "what if it did not" shows necrosis: the cell bursts and
   releases virions.

## Scene

- **Diorama:** the hero cell stands on a small plinth of epithelium: a cut block of neighbour
  cells (tight junctions, basement membrane), sectioned like a histology sample. Dark studio
  backdrop and lights per the README. No free-floating cell.
- **Cutaway (required):** a `ClippingGroup` wedge through the hero cell, with section caps
  (membrane bilayer thickness, cytoplasm, nuclear envelope with its double membrane).
- **Exploded view** ("Take apart", chapter 2 and on demand): organelles lift out on radial
  paths with fine leader lines to their origin. Tap or click a part → fly-to + spec card with
  real numbers (size, count per cell, what it does, what the virus does to it).
- **Parts, each with the sub-parts a cell biologist expects:**
  - plasma membrane: lipid bilayer section, receptors, microvilli, glycocalyx, tight junctions;
  - nucleus: double envelope, nuclear pores (instanced), nucleolus, chromatin;
  - rough ER with instanced ribosomes; smooth ER;
  - Golgi stack (cis to trans cisternae) with budding vesicles;
  - mitochondria with cristae in section;
  - lysosomes, peroxisomes, endosomes, proteasomes;
  - cytoskeleton: microtubules from the centrosome (centriole pair), actin cortex,
    intermediate filaments;
  - motor proteins: kinesin walking a vesicle along a microtubule, visible in close-up;
  - virions (HA/NA spikes, envelope, vRNPs), the killer T cell, the macrophage.
- **Look:** a product render of a cell, not a textbook diagram. Membranes as thin
  translucent layers (transmission, thin-film iridescence on the plasma membrane), organelles
  with fluorescence-microscopy colour coding kept close to the site palette, procedural
  surface detail on every material, bloom only on real emitters (none in biology, so only
  for the UI highlight of the active part and the interferon "alarm" signal if it reads well).
  Colour meaning from the README: purple = virus (special), orange/red = danger and death,
  green = healthy/protected, blue = the cell's own machinery.
- **Scale honesty:** keep the real size ratios where they are shown together (cell about
  15–20 µm, nucleus about 6–10 µm, mitochondrion about 0.5 × 2 µm, virion about 0.1 µm,
  ribosome about 25 nm). Where a part must be enlarged to be visible, say so in the essay
  and in its spec card ("shown 20× larger").

## "Super wow" moments (Boss asked for them)

- The cleavage furrow pinching one cell into two, chromosomes separating in the cutaway.
- A kinesin "walking" a vesicle on a microtubule in close-up, two feet stepping 8 nm.
- A virion docking, sinking into the membrane and disappearing, then hundreds budding out.
- The interferon wave: neighbour cells in the plinth switch to "shielded" one after another.
- The T cell docking and the cell blebbing and packing itself into bodies.
- The exploded view: the whole cell opening into a labelled constellation of organelles.

## Modules

Pure (no three.js, tested with `node --test lab/proto/cell/`):

- `life.js` — the timeline model: chapter and phase from t, the state of every process
  (chromosome separation, virion count inside and released, interferon level, MHC-I count
  on the surface, caspase activity, membrane integrity), in real units. Virus replication
  follows a delayed growth with a burst, cut by the interferon/NS1 balance and by apoptosis.
  Tests name their bug (e.g. "apoptosis before virion assembly releases zero virions",
  "necrosis releases all virions assembled so far").
- `anatomy.js` — the part catalogue: size, count per cell, function, virus interaction, the
  display scale factor. Tests check size ratios and that every part in the scene has an
  entry (and the reverse).
- `story.js` — the live sentence per chapter and beat. Tests: ≤ 72 characters, banned-jargon
  list (no "cytosol", "phosphorylation", "ubiquitin", … in the live sentence; the essay and
  spec cards may use them with a plain-words gloss).

Rendering (browser only): `main.js` (renderer, loader, loop, pause on hidden), `post.js`
(GTAO + emissive MRT bloom as in the reference benches), `materials.js`, `cell-model.js`
(hero cell and organelles), `tissue.js` (plinth), `actors.js` (virions, T cell, macrophage,
kinesin), `explode.js`, `interact.js` (picking on layer 1, fly-to, tooltips), `ui.js`,
`style.css`, `index.html`. Split further where a file grows past about 800 lines.

## Tiles and sentence

Three tiles: **Age** (h since birth), **ATP** (molecules per second, from `life.js`),
**Virus** (copies inside the cell). One live sentence below them.

## Loader

`lab/lib/intro.js` standard. Add a `cell` pen sketch to `lab/lib/sketches.js` (a cell on its
tissue block, the cutaway wedge, a virion, a T cell). Add the card to the END of
`lab/experiments.js` with `open: false` (drawing board), so `lab/hub.test.js` covers the
sketch; its seed is index × 97 + 13 = 15 × 97 + 13 = **1468**. These two files are the only
shared files the agent may touch.

## Numbers to verify and cite in the essay

Research each from a primary or textbook source (Alberts, "Cell Biology by the Numbers",
BioNumbers) and cite it in the `?` essay. Do not ship a number you did not check. Starting
points, all unverified: human cell cycle about 24 h with mitosis about 1 h; influenza A eclipse
about 6 h and a burst of thousands of virions per cell; ribosomes about 10^6–10^7 per cell;
mitochondria hundreds to thousands; ATP turnover about 10^9 per second; a killer T cell kills
a target in minutes; apoptosis completes in hours.

## Acceptance

- Every README quality and UX rule met (mobile first 390×844, pan, no keyboard hints, loader
  standard, pause on hidden, no sound, links, crisp renderer settings).
- All five chapters play end to end and scrub backwards cleanly.
- Cutaway and exploded view both work; every visible part is pickable with a spec card.
- `node --test lab/proto/cell/ lab/hub.test.js tests/lab/` passes.
- Load timings logged; scene on screen within about 6 s on a laptop.
- The RESULT describes, per chapter, what the user should see, so the parent can check it in
  the browser.
- No git mutations, no version bump, no sitemap change.

## Revision 2 (Boss, 2026-09-28) — one cell, explode it, the virus as a simulation

Boss: "too virus-centric. The virus attack should be a simulation you switch on. You see one cell
only; the neighbours maybe at the start and during the attack. Otherwise you zoom into the cell and
take it apart with a well-made design." This revision overrides the chapter structure above.

**Decisions (Boss chose each one):**

1. **Structure: one cell + two simulations.** By default the screen shows ONE cell, zoomed so it
   fills about 60% of the free band, standing on a small cut disc of basement membrane on a small
   plinth. No neighbours. Two simulations are switched on from the bottom sheet, and only they bring
   the neighbours back: **Divide** (the mitosis: the old Birth chapter) and **Virus attack**
   (infection → alarm → T cell → death, with the "Burst instead" toggle: the old Infection, Defence
   and Death chapters). At load the tissue is shown for a moment, then the camera zooms into the one
   cell while the neighbours fade out ("in partenza le fai vedere vicine").
2. **Exploded view: axonometric layers on one vertical axis.** Top to bottom: membrane (outer and
   inner shell, microvilli, sugar coat, tight junction, display holders) → skeleton (actin cortex,
   microtubules, centrosome, intermediate filaments, the kinesin rail) → ER and Golgi (rough ER with
   ribosomes, smooth ER, Golgi, vesicles) → mitochondria (plus lysosomes, peroxisomes, endosome,
   proteasomes) → nucleus at the bottom. Each layer lifts straight up, is drawn with a fine outline
   of the cell footprint at its height (a technical-drawing ring, UI-coloured, never blooms), a
   leader line down the common axis to where it came from, and ONE label chip (name + one short
   caption from anatomy.js). The 5 layer labels are an allowed exception to the 3-label rule: they
   exist only in the exploded view, and Boss's chosen preview shows one label per layer.
3. **Main gesture: a "Take apart" slider**, closed → fully exploded, continuous, stoppable at any
   point. The camera framing interpolates with the slider, so the whole stack is always in frame.

**Bottom sheet:** a segmented control `Cell · Divide · Virus attack`. In Cell the slider is "Take
apart" and the pills are "Cut open" and "?". In a simulation the slider is the simulation clock
with play/pause, plus "Burst instead" (virus only), and choosing Cell returns to the single cell.

**Model:** keep `life.js` and its tests. Map the modes onto its existing scrub ranges: Divide =
the birth chapter, Virus attack = infection through death, Cell = a fixed working-life state (not
infected, not dividing). Add the mapping to `life.js` with tests that name their bug. `story.js`
keeps working per chapter; Cell mode uses the Life beats. Tiles stay (Age, Energy, Virus).

**Design bar ("not this crap"):** the closed cell must read as a product render of a living cell
(translucent sheet you partly see into, organelles behind it); the exploded stack must read like a
high-end product exploded view: clean vertical rhythm, equal gaps, thin precise leader lines, labels
aligned on one side, nothing overlapping. Review against `lab/tennis-racket/` and sael.net.

**Status (2026-09-28, Revision 2 built, not yet reviewed in a browser):** modes in `life.js`
(`modeScrub`, `modeClock`, `modeState`, `CELL_T` = 90 days into the working life); the layer list
and captions in `anatomy.js` `LAYERS`; the pure stack layout in `stack.js` (equal gaps, bottom layer
stays, linear in the slider); `explode.js` moves the layers and draws the rings, the axis and the
label leaders; `cell-model.js` measures each layer's span (the actin cortex now lifts with the
skeleton); `tissue.js` fades the neighbours (`setPresence`) and builds the small stand; `main.js`
runs the load (tissue, hold 0.8 s, zoom in), the three modes and the slider-driven camera. The
scripted kinesin close-up of the old Life chapter is gone: the motor is reached by tapping it.
