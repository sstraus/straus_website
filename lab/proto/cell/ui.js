// The DOM side of the bench: the mode buttons, the slider, the tiles, the live sentence, the pinned
// labels, the layer labels of the exploded view, the tooltip and the spec card. The card is built from the part catalogue, so a part
// can never be on screen with nothing to say about it (anatomy.test.js checks both directions).
import * as THREE from 'three/webgpu';
import { BY_ID, isEnlarged } from './anatomy.js';
import { ageLabel, ATP_PER_SECOND, MHC_SURFACE } from './life.js';
import { CHAPTER_LINES } from './story.js';

const $ = (id) => document.getElementById(id);
const SCRUB_MAX = 1000;

/** 1.3 billion, in the shortest form that still reads as a number. */
function big(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} bn`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}

/**
 * The bottom sheet. One slider, two jobs: in Cell mode it takes the cell apart (0 closed .. 1 fully
 * apart), in a simulation it is the simulation clock, with play and pause beside it.
 */
export function bindControls(state, { onMode, onSlide, onPlay, onCut, onNecrosis, onCloseCard }) {
  const scrub = $('scrub');
  const modeButtons = [...document.querySelectorAll('#modes button')];
  const essay = $('essay');
  const shown = {};
  const show = (id, value) => {
    if (shown[id] !== value) $(id).textContent = shown[id] = value;
  };
  const slider = () => (state.mode === 'cell' ? state.apart : state.clock);

  const ui = {
    sync() {
      const sim = state.mode !== 'cell';
      scrub.value = Math.round(slider() * SCRUB_MAX);
      scrub.style.setProperty('--fill', `${slider() * 100}%`);
      scrub.setAttribute('aria-label', sim ? `${MODE_TITLES[state.mode]}: time` : 'Take the cell apart');
      $('play').hidden = !sim;
      $('play').setAttribute('aria-pressed', String(state.playing));
      $('play').setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
      $('cut').hidden = sim;
      $('cut').setAttribute('aria-pressed', String(state.cut));
      $('necrosis').hidden = state.mode !== 'virus';
      $('necrosis').setAttribute('aria-pressed', String(state.necrosis));
      modeButtons.forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mode));
      show('slider-label', sim ? MODE_TITLES[state.mode] : 'Take apart');
    },
    render(s, { sentence: line, apart }) {
      show('t-age', ageLabel(s.hours));
      show('t-atp', `${big(s.atp)}`);
      show('t-virus', s.infected ? big(s.virionsInside) : '—');
      show('sentence', line);
      if (state.mode === 'cell') show('slider-value', apart < 0.01 ? 'closed' : apart > 0.99 ? 'apart' : `${Math.round(apart * 100)}%`);
      else if (state.mode === 'divide') show('slider-value', ageLabel(s.hours));
      else show('slider-value', `${ageLabel(s.infectionAge)} in`);
      const value = slider();
      scrub.value = Math.round(value * SCRUB_MAX);
      scrub.style.setProperty('--fill', `${value * 100}%`);
    },
  };

  const toggleEssay = (open) => {
    essay.classList.toggle('open', open);
    essay.setAttribute('aria-hidden', String(!open));
  };
  scrub.addEventListener('input', () => onSlide(Number(scrub.value) / SCRUB_MAX));
  modeButtons.forEach((b) => b.addEventListener('click', () => { onCloseCard(); onMode(b.dataset.mode); }));
  $('play').addEventListener('click', () => onPlay(!state.playing));
  $('cut').addEventListener('click', () => onCut(!state.cut));
  $('necrosis').addEventListener('click', () => onNecrosis(!state.necrosis));
  $('about-open').addEventListener('click', () => toggleEssay(true));
  $('about-close').addEventListener('click', () => toggleEssay(false));

  // Silent desktop shortcuts: nothing on screen mentions them.
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.key.startsWith('Arrow')) return;
    const key = e.key.toLowerCase();
    const index = Number(key) - 1;
    if (key === ' ' && state.mode !== 'cell') onPlay(!state.playing);
    else if (key === 'arrowright') onSlide(Math.min(1, slider() + 0.02));
    else if (key === 'arrowleft') onSlide(Math.max(0, slider() - 0.02));
    else if (index >= 0 && index < MODES.length) onMode(MODES[index]);
    else if (key === 'c' && state.mode === 'cell') onCut(!state.cut);
    else if ((key === 'e' || key === 'x') && state.mode === 'cell') onSlide(state.apart > 0.5 ? 0 : 1);
    else if (key === '?') toggleEssay(!essay.classList.contains('open'));
    else if (key === 'escape') { toggleEssay(false); onCloseCard(); }
    else return;
    e.preventDefault();
  });
  ui.sync();
  return ui;
}

const MODES = ['cell', 'divide', 'virus'];
const MODE_TITLES = { cell: 'Cell', divide: 'Divide', virus: 'Virus attack' };

/** The line that introduces a chapter, held on screen for a few seconds when it opens. */
export const chapterNote = (id) => CHAPTER_LINES[id];

// ---------- what each part says ----------

/**
 * The card and the tooltip of one part: the catalogue entry, plus whatever is true right now.
 * `live.s` is the current timeline state.
 */
export function partInfo(id, live, pointerType = 'mouse') {
  const part = BY_ID.get(id);
  const s = live.s;
  const rows = [['Size', part.sizeText], ['How many', part.count]];
  rows.push(['On screen', isEnlarged(id) ? `${part.show}× larger than life` : 'true scale']);
  for (const row of liveRows(id, s)) rows.push(row);
  const more = pointerType === 'mouse' ? 'click for details' : 'tap again for details';
  return {
    kicker: GROUPS[part.group],
    title: part.name,
    accent: `var(--${part.accent})`,
    rows,
    note: part.does,
    virus: part.virus,
    tip: `<b>${part.name}</b><small>${more}</small>`,
  };
}

const GROUPS = {
  envelope: 'The surface', nucleus: 'The nucleus', factory: 'The factory', power: 'Power',
  waste: 'Sorting and waste', defence: 'Defence', skeleton: 'The skeleton', virus: 'The virus',
  tissue: 'The tissue',
};

/** The rows that change while the story runs. */
function liveRows(id, s) {
  switch (id) {
    case 'mitochondrion':
      return [['Energy now', `${big(s.atp)} per second`], ['Of full', `${Math.round((s.atp / ATP_PER_SECOND) * 100)}%`]];
    case 'virion':
      return [['Inside the cell', s.infected ? big(s.virionsInside) : 'none yet'], ['Already released', big(s.virionsReleased)]];
    case 'mhc':
      return [['Holding virus pieces', s.infected ? big(s.mhcViral) : '0'], ['Of all holders', `${big(MHC_SURFACE)} per cell`]];
    case 'nucleus':
      return [['Taken over', s.infected ? `${Math.round(Math.min(1, s.infectionAge / 4) * 100)}%` : 'no']];
    case 'neighbour':
      return [['Guarded', `${Math.round(s.shielded * 100)}%`]];
    case 'tcell':
      return [['Docked', s.tCell.docked ? 'yes' : 'not yet'], ['Order given', `${Math.round(s.caspase * 100)}%`]];
    case 'membrane':
      return [['Whole', `${Math.round(s.integrity * 100)}%`]];
    case 'chromatin':
      return [['Packed', s.chapter === 'birth' ? `${Math.round(s.mitosis.condensed * 100)}%` : 'loose']];
    case 'endosome':
      return [['Carrying the virus', s.infected && s.infectionAge < 2.6 ? 'yes' : 'no']];
    case 'ribosome':
      return [['Working for the virus', s.infected ? `${Math.round(Math.min(1, s.infectionAge / 5) * 100)}%` : '0%']];
    default:
      return [];
  }
}

export function createTooltip() {
  const tip = $('object-tip');
  let timer = null;
  return {
    show(html, x, y, hideAfter = 0) {
      if (tip.innerHTML !== html) tip.innerHTML = html;
      tip.classList.add('visible');
      const w = tip.offsetWidth;
      const h = tip.offsetHeight;
      const left = Math.min(Math.max(8, x + 14), window.innerWidth - w - 8);
      const top = y - h - 18 > 8 ? y - h - 18 : y + 18;
      tip.style.transform = `translate(${left}px, ${top}px)`;
      clearTimeout(timer);
      if (hideAfter) timer = setTimeout(() => tip.classList.remove('visible'), hideAfter);
    },
    hide() {
      clearTimeout(timer);
      tip.classList.remove('visible');
    },
  };
}

export function createCard(live) {
  const el = $('card');
  const rowsEl = $('card-rows');
  const card = {
    current: null,
    onClose: null,
    open(part) {
      card.current = part;
      const info = partInfo(part, live);
      el.style.setProperty('--card-accent', info.accent);
      $('card-kicker').textContent = info.kicker;
      $('card-title').textContent = info.title;
      $('card-note').textContent = info.note;
      $('card-virus').textContent = info.virus;
      rowsEl.innerHTML = info.rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
      el.classList.add('open');
      el.setAttribute('aria-hidden', 'false');
      document.body.classList.add('card-open');
    },
    refresh() {
      if (!card.current) return;
      const values = rowsEl.querySelectorAll('dd');
      partInfo(card.current, live).rows.forEach(([, v], i) => {
        if (values[i] && values[i].textContent !== v) values[i].textContent = v;
      });
    },
    close() {
      if (!card.current) return;
      card.current = null;
      el.classList.remove('open');
      el.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('card-open');
      card.onClose?.();
    },
  };
  $('card-close').addEventListener('click', () => card.close());
  return card;
}

/** At most three labels pinned to points in the scene, shown only in the free band of the screen. */
export function createChips() {
  const layer = $('chips');
  const make = (dot) => {
    const el = document.createElement('div');
    el.className = 'chip';
    el.innerHTML = '<span></span> <small></small>';
    el.style.setProperty('--dot', dot);
    layer.appendChild(el);
    return { el, name: el.querySelector('span'), note: el.querySelector('small'), text: '' };
  };
  const slots = [make('var(--blue)'), make('var(--purple)'), make('var(--red)')];
  const v = new THREE.Vector3();

  const place = (chip, camera, point, band, visible) => {
    const el = chip.el;
    v.copy(point).project(camera);
    const x = ((v.x + 1) / 2) * window.innerWidth;
    const y = ((1 - v.y) / 2) * window.innerHeight;
    const half = el.offsetWidth / 2;
    const show = visible && v.z < 1
      && x - half > band.left + 4 && x + half < band.right - 4 && y - 30 > band.top && y < band.bottom;
    el.style.opacity = show ? 1 : 0;
    if (show) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  };

  return {
    /** labels: [{ point, name, note, dot }] — at most three, the rest are dropped. */
    update(camera, band, labels) {
      slots.forEach((chip, i) => {
        const label = labels[i];
        if (label) {
          const text = `${label.name}|${label.note}`;
          if (text !== chip.text) {
            chip.name.textContent = label.name;
            chip.note.textContent = label.note;
            chip.text = text;
            if (label.dot) chip.el.style.setProperty('--dot', label.dot);
          }
        }
        place(chip, camera, label ? label.point : ORIGIN, band, Boolean(label));
      });
    },
  };
}

const ORIGIN = new THREE.Vector3();

/**
 * The labels of the exploded view: one per layer, name and caption, all in one column on the side
 * the label leaders point to (explode.js), each at the height of its own layer. A label that would
 * touch the one above it waits until the stack has opened far enough.
 */
export function createLayerLabels(layers) {
  const layer = $('chips');
  const chips = layers.map((l) => {
    const el = document.createElement('div');
    el.className = 'chip layer-label';
    el.innerHTML = `<span>${l.name}</span> <small>${l.caption}</small>`;
    el.style.opacity = 0;
    layer.appendChild(el);
    return el;
  });
  const v = new THREE.Vector3();
  const points = layers.map(() => ({ x: 0, y: 0, z: 0 }));
  return {
    /** anchors: world points, top to bottom; `amount` 0..1 fades them in as the stack opens. */
    update(camera, band, anchors, amount) {
      const see = Math.min(1, Math.max(0, (amount - 0.55) / 0.3));
      let column = -Infinity;
      anchors.forEach((anchor, i) => {
        v.copy(anchor).project(camera);
        points[i].x = ((v.x + 1) / 2) * window.innerWidth;
        points[i].y = ((1 - v.y) / 2) * window.innerHeight;
        points[i].z = v.z;
        column = Math.max(column, points[i].x);
      });
      let lastY = -Infinity;
      chips.forEach((el, i) => {
        const p = points[i];
        // On a narrow screen the column moves in rather than losing a label off the edge.
        const x = Math.min(column + 6, band.right - el.offsetWidth - 6);
        const fits = see > 0 && p.z < 1 && p.y - 14 > band.top && p.y + 14 < band.bottom
          && x > band.left + 4 && p.y - lastY > 30;
        el.style.opacity = fits ? see : 0;
        if (!fits) return;
        lastY = p.y;
        el.style.transform = `translate(${x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(0, -50%)`;
      });
    },
  };
}
