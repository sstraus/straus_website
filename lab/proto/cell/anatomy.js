/**
 * The part catalogue: one entry per thing the scene draws and the user can tap. Pure data and pure
 * helpers, so node can test the sizes and the scene can build itself from the same list.
 *
 * `size` is the real size of the part in metres (its longest dimension), so the ratios in the scene
 * can be checked against biology. `show` is the factor by which the scene enlarges the part, because
 * a virus particle at true scale on a cell would be a speck two pixels wide. `show: 1` means true
 * scale; anything else is stated on the spec card and in the essay.
 *
 * Sizes and counts come from BioNumbers and from Alberts, Molecular Biology of the Cell; the essay
 * lists the source of every number and flags the ones the literature does not pin down.
 */

const nm = 1e-9;
const um = 1e-6;

/** Scene units per micrometre. The hero cell is about 14 µm tall and just over 1 unit high. */
export const UNIT = 0.08;
/** Scene length of a real size in metres, with the part's display enlargement applied. */
export const toScene = (metres, show = 1) => (metres / um) * UNIT * show;

export const PARTS = [
  {
    id: 'membrane', name: 'Plasma membrane', group: 'envelope', accent: 'blue',
    size: 5 * nm, sizeText: '5 nm thick', count: '1', show: 35,
    does: 'Two layers of fat with proteins floating in them. It decides what comes in and what stays out.',
    virus: 'The virus binds sugar chains on this surface, and the new particles bud out through it.',
    sub: ['lipid bilayer', 'receptors', 'microvilli', 'sugar coat', 'tight junctions'],
  },
  {
    id: 'sialic', name: 'Sugar coat and receptors', group: 'envelope', accent: 'purple',
    size: 2 * nm, sizeText: 'about 2 nm per sugar chain', count: 'millions', show: 40,
    does: 'A forest of sugar chains on the outside of the membrane. Cells read each other through it.',
    virus: 'Human influenza grabs one particular sugar ending, sialic acid in the α2,6 arrangement.',
  },
  {
    id: 'nucleus', name: 'Nucleus', group: 'nucleus', accent: 'blue',
    size: 7 * um, sizeText: '6 to 10 µm across', count: '1', show: 1,
    does: 'The library. It holds the DNA and sends out copies of the instructions as messenger RNA.',
    virus: 'Influenza is unusual: it takes its genes into the nucleus and copies them there.',
    sub: ['double envelope', 'nuclear pores', 'nucleolus', 'chromatin'],
  },
  {
    id: 'pore', name: 'Nuclear pores', group: 'nucleus', accent: 'blue',
    size: 120 * nm, sizeText: '120 nm across', count: 'about 2000', show: 3,
    does: 'The doors of the library. Everything going in or out of the nucleus passes one of them.',
    virus: 'The virus genes are carried in through these doors, and the new copies come back out.',
  },
  {
    id: 'nucleolus', name: 'Nucleolus', group: 'nucleus', accent: 'blue',
    size: 2 * um, sizeText: '1 to 3 µm across', count: '1 to 3', show: 1,
    does: 'The dense spot inside the nucleus where new ribosomes are put together.',
    virus: 'Not a target, but a cell that is dying stops building ribosomes here.',
  },
  {
    id: 'chromatin', name: 'Chromatin', group: 'nucleus', accent: 'blue',
    size: 1.4 * um, sizeText: 'a packed chromosome, 1.4 µm thick', count: '46 chromosomes', show: 1,
    does: 'Two metres of DNA wound on protein spools. To divide, it packs into 46 short rods.',
    virus: 'Untouched. The virus brings its own genes and does not write itself into the DNA.',
  },
  {
    id: 'er', name: 'Rough endoplasmic reticulum', group: 'factory', accent: 'blue',
    size: 5 * um, sizeText: 'sheets, several µm wide', count: 'one connected network', show: 1,
    does: 'Stacked sheets studded with ribosomes. Proteins for export are made and folded here.',
    virus: 'The virus surface proteins are made here, on the cell\'s own machines.',
    sub: ['cisternae', 'ribosomes', 'exit sites'],
  },
  {
    id: 'ribosome', name: 'Ribosomes', group: 'factory', accent: 'green',
    size: 25 * nm, sizeText: '25 nm across', count: 'about 10 million', show: 8,
    does: 'The machines that read messenger RNA and build proteins, one building block at a time.',
    virus: 'The virus has none of its own. It queues its messages here and the cell builds them.',
  },
  {
    id: 'smoothEr', name: 'Smooth endoplasmic reticulum', group: 'factory', accent: 'blue',
    size: 3 * um, sizeText: 'tubes, about 60 nm wide', count: 'one network', show: 1,
    does: 'Tubes without ribosomes. They make fats and store calcium for the cell.',
    virus: 'Membrane from here helps build the coat of the new virus particles.',
  },
  {
    id: 'golgi', name: 'Golgi stack', group: 'factory', accent: 'blue',
    size: 2 * um, sizeText: '4 to 8 flat sacs', count: 'one stack per cell', show: 1,
    does: 'The dispatch hall. Proteins arrive raw, get their sugar tags and leave sorted by address.',
    virus: 'The virus surface proteins go through here too, and come out ready for the surface.',
    sub: ['cis face', 'trans face', 'budding vesicles'],
  },
  {
    id: 'vesicle', name: 'Secretory vesicle', group: 'factory', accent: 'green',
    size: 100 * nm, sizeText: '50 to 200 nm across', count: 'hundreds in flight', show: 6,
    does: 'A bubble of membrane carrying finished cargo from the Golgi to the surface.',
    virus: 'The same route carries the virus surface proteins to the place where particles bud.',
  },
  {
    id: 'mitochondrion', name: 'Mitochondria', group: 'power', accent: 'orange',
    size: 2 * um, sizeText: 'about 0.5 × 2 µm', count: 'hundreds to thousands', show: 1,
    does: 'The power stations. They burn sugar with oxygen and pay the cell in ATP, its energy coin.',
    virus: 'Their outer wall carries the alarm switch that starts the antiviral response.',
    sub: ['outer membrane', 'cristae', 'matrix', 'alarm platform'],
  },
  {
    id: 'lysosome', name: 'Lysosomes', group: 'waste', accent: 'orange',
    size: 500 * nm, sizeText: '0.1 to 1 µm across', count: '50 to 1000', show: 1.6,
    does: 'Acid bags. Anything worn out or swallowed ends up in here and is taken apart.',
    virus: 'The virus escapes its bubble before it reaches one, so it is never digested.',
  },
  {
    id: 'endosome', name: 'Endosome', group: 'waste', accent: 'purple',
    size: 400 * nm, sizeText: '0.3 to 0.5 µm across', count: 'dozens', show: 1.6,
    does: 'The sorting bubble. Whatever the cell swallows arrives here first and is sent on.',
    virus: 'The virus waits for it to turn sour, then uses the acid as the key to open its own coat.',
  },
  {
    id: 'peroxisome', name: 'Peroxisomes', group: 'waste', accent: 'green',
    size: 500 * nm, sizeText: '0.1 to 1 µm across', count: 'hundreds', show: 1.6,
    does: 'Small bags that break down fats and destroy hydrogen peroxide before it does damage.',
    virus: 'They also help start the alarm that warns the neighbours.',
  },
  {
    id: 'proteasome', name: 'Proteasomes', group: 'waste', accent: 'orange',
    size: 15 * nm, sizeText: '15 nm long', count: 'about a million', show: 14,
    does: 'Barrel-shaped shredders. They chop worn-out proteins into short pieces.',
    virus: 'They chop virus proteins too, and the pieces become the evidence shown on the surface.',
  },
  {
    id: 'mhc', name: 'Class I display', group: 'defence', accent: 'red',
    size: 8 * nm, sizeText: 'holds a piece 8 to 10 units long', count: 'about 100,000', show: 20,
    does: 'Every cell holds up samples of what it is building, so the immune system can check them.',
    virus: 'Virus pieces appear in these holders. That is what marks this cell for killing.',
  },
  {
    id: 'microtubule', name: 'Microtubules', group: 'skeleton', accent: 'blue',
    size: 25 * nm, sizeText: '25 nm across', count: 'hundreds', show: 6,
    does: 'Stiff hollow rails that run from the centre outwards. Cargo travels along them.',
    virus: 'The virus uses the same rails to get from the surface towards the nucleus.',
  },
  {
    id: 'centrosome', name: 'Centrosome', group: 'skeleton', accent: 'blue',
    size: 500 * nm, sizeText: 'a pair of barrels, 0.5 µm', count: '1 (2 before dividing)', show: 1.6,
    does: 'The place the rails grow from. Before division it doubles and builds the spindle.',
    virus: 'Not a target.',
  },
  {
    id: 'actin', name: 'Actin cortex', group: 'skeleton', accent: 'green',
    size: 7 * nm, sizeText: 'filaments 7 nm thick', count: 'a dense mesh', show: 14,
    does: 'A springy net just under the surface. It sets the shape and pinches the cell in two.',
    virus: 'When the cell dies this net lets go, and the surface starts to bubble.',
  },
  {
    id: 'kinesin', name: 'Kinesin motor', group: 'skeleton', accent: 'green',
    size: 80 * nm, sizeText: '8 nm per step', count: 'thousands', show: 6,
    does: 'A two-legged motor that walks along a rail, 8 nm a step, burning one ATP each step.',
    virus: 'It carries virus parts as readily as the cell\'s own cargo. It cannot tell the difference.',
  },
  {
    id: 'virion', name: 'Virus particle', group: 'virus', accent: 'purple',
    size: 100 * nm, sizeText: '80 to 120 nm across', count: 'hundreds to thousands made', show: 5,
    does: 'Not alive. A bag of fat with two kinds of spike and eight pieces of RNA inside.',
    virus: 'About 300 to 400 spikes of one kind bind the cell, about 50 of the other cut it loose.',
    sub: ['coat', 'binding spike', 'cutting spike', '8 RNA pieces'],
  },
  {
    id: 'tcell', name: 'Killer T cell', group: 'defence', accent: 'red',
    size: 6.5 * um, sizeText: '6 to 7 µm across', count: '1 does the job', show: 1,
    does: 'A patrolling cell that reads the samples on every surface it touches.',
    virus: 'It finds the virus evidence, docks, and tells this cell to take itself apart.',
  },
  {
    id: 'macrophage', name: 'Macrophage', group: 'defence', accent: 'green',
    size: 20 * um, sizeText: '15 to 25 µm across', count: 'one per patch of tissue', show: 1,
    does: 'The cleaner. It swallows the packets a dying cell leaves and digests them quietly.',
    virus: 'Because the packets stay closed, the virus inside them never reaches another cell.',
  },
  {
    id: 'neighbour', name: 'Neighbour cells', group: 'tissue', accent: 'green',
    size: 15 * um, sizeText: '10 to 20 µm across', count: 'the whole lining', show: 1,
    does: 'The lining of the airway. Tight junctions seal the cells to each other like a wall.',
    virus: 'Warned by the alarm, they switch to an antiviral state before the virus arrives.',
  },
];

export const BY_ID = new Map(PARTS.map((p) => [p.id, p]));

/** The scene length of a part, with its display enlargement. */
export function sceneSize(id) {
  const part = BY_ID.get(id);
  if (!part) throw new Error(`no part ${id}`);
  return toScene(part.size, part.show);
}

/** True when the part is drawn larger than life, so the card and the essay can say so. */
export const isEnlarged = (id) => BY_ID.get(id).show > 1;

/** The parts that carry sub-parts a cell biologist expects to find. */
export const SUB_PARTS = PARTS.filter((p) => p.sub).map((p) => p.id);

/**
 * The layers of the exploded view, top to bottom on one vertical axis, and the parts each one
 * carries. One label per layer: a name and one short caption.
 */
export const LAYERS = [
  { id: 'membrane', name: 'Membrane', caption: 'the skin: 5 nm of fat', parts: ['membrane', 'sialic', 'mhc'] },
  { id: 'skeleton', name: 'Skeleton', caption: 'rails, ropes and a motor', parts: ['actin', 'microtubule', 'centrosome', 'kinesin'] },
  { id: 'factory', name: 'ER and Golgi', caption: 'where proteins are made', parts: ['er', 'ribosome', 'smoothEr', 'golgi', 'vesicle'] },
  { id: 'power', name: 'Mitochondria', caption: 'energy, recycling, waste', parts: ['mitochondrion', 'lysosome', 'peroxisome', 'endosome', 'proteasome'] },
  { id: 'nucleus', name: 'Nucleus', caption: '2 m of DNA, 7 µm across', parts: ['nucleus', 'pore', 'nucleolus', 'chromatin'] },
];
