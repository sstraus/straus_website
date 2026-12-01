/**
 * Panel: graphical controls for the bench dock.
 * Each builder appends to `parent` and returns a small handle with set(), so
 * code (e.g. the guided tour) can drive a control and keep its display in sync.
 * Styling lives in lab.css.
 */
import { icons } from './icons.js';

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A titled group inside the dock body. */
export function addGroup(parent, title) {
  const group = el('section', 'dock-group');
  group.appendChild(el('h2', 'dock-group-title', title));
  parent.appendChild(group);
  return group;
}

/** A round icon button. Returns the button, with setIcon(name, label). */
export function addIconButton(parent, { icon, label, onClick, primary = false }) {
  const button = el('button', primary ? 'icon-button icon-button--primary' : 'icon-button');
  button.type = 'button';
  button.setIcon = (name, text) => {
    button.innerHTML = icons[name];
    button.title = text;
    button.setAttribute('aria-label', text);
  };
  button.setIcon(icon, label);
  button.addEventListener('click', () => onClick(button));
  parent.appendChild(button);
  return button;
}

/** One-of-many choice shown as a segmented pill. */
export function addSegmented(parent, { label, options, value, onChange }) {
  const wrap = el('div', 'segmented');
  wrap.setAttribute('role', 'radiogroup');
  wrap.setAttribute('aria-label', label);
  if (label) wrap.appendChild(el('span', 'segmented-label', label));
  const buttons = options.map((option) => {
    const button = el('button', 'segmented-option', option.label);
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.addEventListener('click', () => handle.set(option.value));
    wrap.appendChild(button);
    return { button, value: option.value };
  });
  parent.appendChild(wrap);

  const handle = {
    set(next, { silent = false } = {}) {
      for (const { button, value: v } of buttons) button.setAttribute('aria-checked', String(v === next));
      if (!silent) onChange(next);
    },
  };
  handle.set(value, { silent: true });
  return handle;
}

/**
 * A compact labelled range. `format(value)` renders the value bubble.
 * With `log: true` the slider moves linearly in log10(value).
 */
export function addSlider(parent, { label, min, max, step, value, log = false, format = String, onInput, hint }) {
  const toSlider = (v) => (log ? Math.log10(v) : v);
  const fromSlider = (v) => (log ? 10 ** v : v);

  const wrap = el('label', 'slider');
  const head = el('span', 'slider-head');
  const valueText = el('span', 'slider-value');
  head.append(el('span', 'slider-label', label), valueText);
  const input = el('input');
  input.type = 'range';
  input.min = toSlider(min);
  input.max = toSlider(max);
  input.step = step;
  wrap.append(head, input);
  if (hint) wrap.appendChild(el('span', 'slider-hint', hint));
  parent.appendChild(wrap);

  const paint = (v) => {
    valueText.textContent = format(v);
    const t = (toSlider(v) - input.min) / (input.max - input.min);
    input.style.setProperty('--fill', `${(t * 100).toFixed(1)}%`);
  };
  input.addEventListener('input', () => {
    const v = fromSlider(Number(input.value));
    paint(v);
    onInput(v);
  });

  const handle = {
    set(v, { silent = false } = {}) {
      input.value = toSlider(v);
      paint(v);
      if (!silent) onInput(v);
    },
  };
  handle.set(value, { silent: true });
  return handle;
}

/** Toggle chips with a colour dot. Returns one handle per chip. */
export function addChips(parent, chips) {
  const row = el('div', 'chips');
  parent.appendChild(row);
  return chips.map(({ label, color, checked = true, onChange }) => {
    const chip = el('button', 'chip');
    chip.type = 'button';
    if (color) chip.style.setProperty('--chip', color);
    chip.append(el('span', 'chip-dot'), el('span', null, label));
    row.appendChild(chip);
    const handle = {
      checked,
      set(on, { silent = false } = {}) {
        handle.checked = on;
        chip.setAttribute('aria-pressed', String(on));
        if (!silent) onChange(on);
      },
    };
    chip.addEventListener('click', () => handle.set(!handle.checked));
    handle.set(checked, { silent: true });
    return handle;
  });
}

/** A metric tile: small label over a large value. Returns set(text). */
export function addMetric(parent, { label, color, wide = false }) {
  const tile = el('div', wide ? 'metric metric--wide' : 'metric');
  const name = el('span', 'metric-label', label);
  if (color) tile.style.setProperty('--metric', color);
  const value = el('span', 'metric-value', '—');
  tile.append(name, value);
  parent.appendChild(tile);
  return (text) => {
    value.textContent = text;
  };
}

/** A grid container for metric tiles. */
export function addMetrics(parent) {
  const grid = el('div', 'metrics');
  parent.appendChild(grid);
  return grid;
}
