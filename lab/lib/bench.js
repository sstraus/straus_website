/**
 * Bench: turns the static markup of an experiment page into the lab interface.
 *
 * The page HTML only contains what search engines should index:
 *   <main class="bench">
 *     <header class="bench-header">back link, h1, .subtitle</header>
 *     <article class="notebook">theory, sources</article>
 *   </main>
 * createBench() adds, around a full-screen 3D stage:
 *   - a top bar with the notebook and guide buttons and a follow link to X,
 *   - a collapsible dock for the controls (bottom sheet on phones),
 *   - the notebook as a drawer instead of a permanent sidebar,
 *   - a boot screen that lists every computation while it runs,
 *   - a compute HUD and short notices, so the visitor always sees what runs.
 */
import { createStage } from './stage.js';
import { el } from './panel.js';
import { icons } from './icons.js';
import { author } from './site.js';

const DOCK_KEY = 'lab.dock.open';
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

export function createBench() {
  const root = document.querySelector('.bench');
  const header = root.querySelector('.bench-header');
  const notebook = root.querySelector('.notebook');
  const title = header.querySelector('h1')?.textContent ?? '';
  const slug = location.pathname.split('/').filter(Boolean).pop() ?? 'lab';

  // ---- top bar: a Mac window title bar, like the rest of straus.it
  header.prepend(trafficLights({ close: { href: '../', label: 'Back to the lab' } }));

  // ---- top bar actions
  const actions = el('div', 'bench-actions');
  const guideButton = pillButton(icons.compass, 'guide');
  const notebookButton = pillButton(icons.book, 'notebook');
  const follow = el('a', 'follow');
  follow.href = `https://x.com/intent/follow?screen_name=${author.x}`;
  follow.target = '_blank';
  follow.rel = 'noopener';
  follow.innerHTML = `${icons.x}<span class="follow-text">Follow <b>@${author.x}</b></span><span class="follow-short">Follow</span>`;
  follow.title = `Follow ${author.name} on X`;
  actions.append(guideButton, notebookButton, follow);
  header.appendChild(actions);

  // ---- stage and overlays
  const stageElement = el('div', 'stage');
  const hud = el('div', 'hud');
  hud.setAttribute('aria-live', 'polite');
  const toast = el('div', 'toast');
  toast.setAttribute('role', 'status');
  const overlay = el('div', 'stage-overlay');
  stageElement.append(hud, toast, overlay);

  // ---- dock: a small terminal window; the yellow light or the chevron folds it
  const dock = el('section', 'dock mac-panel');
  dock.setAttribute('aria-label', 'Controls');
  const dockTitle = el('div', 'dock-titlebar');
  const dockBar = el('div', 'dock-bar');
  const dockToggle = el('button', 'dock-toggle');
  dockToggle.type = 'button';
  const dockLights = trafficLights({ minimize: { label: 'Fold the controls', onClick: () => setDock(!dock.classList.contains('dock--open')) } });
  dockTitle.append(dockLights, dockBar);
  const dockBody = el('div', 'dock-body');
  const dockScroll = el('div', 'dock-scroll');
  dockBody.appendChild(dockScroll);
  dock.append(dockTitle, dockBody);
  // Overlays on phones sit above the bottom sheet, whatever its height.
  new ResizeObserver(() => root.style.setProperty('--dock-height', `${dock.offsetHeight}px`)).observe(dock);

  // ---- notebook drawer: notebook.md in its own window
  const drawer = el('aside', 'drawer mac-panel');
  drawer.setAttribute('aria-label', 'Notebook');
  const drawerHead = el('div', 'panel-titlebar');
  drawerHead.append(
    trafficLights({ close: { label: 'Close the notebook', onClick: () => setDrawer(false) } }),
    el('span', 'panel-title', `${slug}/notebook.md`),
  );
  drawer.appendChild(drawerHead);
  if (notebook) drawer.appendChild(notebook);
  const scrim = el('div', 'scrim');

  // ---- boot screen: a terminal that prints each computation as it runs
  const boot = el('div', 'boot');
  const bootWindow = el('div', 'boot-window mac-panel');
  const bootHead = el('div', 'panel-titlebar');
  bootHead.append(trafficLights(), el('span', 'panel-title', 'boot — lab＠straus.it'));
  const bootBody = el('div', 'boot-body');
  const command = el('p', 'boot-command');
  command.append(el('span', 'prompt', '$'), el('span', null, ` lab run ${slug}`));
  const taskList = el('ol', 'boot-tasks');
  const cursorLine = el('p', 'boot-cursor');
  cursorLine.appendChild(el('span', 'cursor'));
  bootBody.append(command, el('p', 'boot-title', `# ${title}`), taskList, cursorLine);
  bootWindow.append(bootHead, bootBody);
  boot.appendChild(bootWindow);

  root.append(stageElement, dock, scrim, drawer, boot);

  const setDrawer = (open) => {
    root.classList.toggle('drawer-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    notebookButton.setAttribute('aria-pressed', String(open));
  };
  notebookButton.addEventListener('click', () => setDrawer(!root.classList.contains('drawer-open')));
  scrim.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setDrawer(false);
  });
  setDrawer(false);

  const setDock = (open) => {
    dock.classList.toggle('dock--open', open);
    dockToggle.innerHTML = `${icons.sliders}${open ? icons.chevronDown : icons.chevronUp}`;
    dockToggle.setAttribute('aria-expanded', String(open));
    dockToggle.setAttribute('aria-label', open ? 'Hide the controls' : 'Show the controls');
    localStorage.setItem(DOCK_KEY, open ? '1' : '0');
  };
  dockToggle.addEventListener('click', () => setDock(!dock.classList.contains('dock--open')));
  const stored = localStorage.getItem(DOCK_KEY);
  setDock(stored === null ? window.matchMedia('(min-width: 821px)').matches : stored === '1');

  const hudItems = new Map();
  let toastTimer = 0;

  const bench = {
    root,
    stage: null,
    /** Always-visible row of the dock: put play/pause and key metrics here. */
    bar: dockBar,
    /** Collapsible part of the dock. */
    body: dockScroll,
    /** Layer above the stage for guide cards. */
    overlay,
    guideButton,

    /**
     * Runs one boot computation and lists it on the boot screen with its
     * duration. `fn(progress)` may call progress(fraction) to fill a bar.
     */
    async task(label, fn) {
      const row = el('li', 'boot-task boot-task--running');
      const mark = el('span', 'boot-task-mark');
      mark.appendChild(el('span'));
      const name = el('span', 'boot-task-label', label);
      const time = el('span', 'boot-task-time', '');
      const bar = el('span', 'boot-task-bar');
      row.append(mark, name, time, bar);
      taskList.appendChild(row);
      await nextFrame();
      const start = performance.now();
      const progress = async (fraction) => {
        bar.style.setProperty('--progress', `${Math.round(fraction * 100)}%`);
        time.textContent = `${Math.round(fraction * 100)}%`;
        await nextFrame();
      };
      try {
        const result = await fn(progress);
        row.className = 'boot-task boot-task--done';
        time.textContent = formatMs(performance.now() - start);
        bar.style.setProperty('--progress', '100%');
        return result;
      } catch (error) {
        row.className = 'boot-task boot-task--failed';
        time.textContent = 'failed';
        name.textContent = `${label}: ${error.message}`;
        throw error;
      }
    },

    /** Starts the WebGPU stage as a boot task. */
    async startStage(options) {
      try {
        bench.stage = await bench.task('Starting the GPU renderer', () => createStage(stageElement, options));
      } catch (error) {
        cursorLine.before(el('p', 'boot-error', 'This bench needs WebGPU or WebGL 2. Try a recent Chrome, Edge, Safari or Firefox.'));
        throw error;
      }
      taskList.lastChild.querySelector('.boot-task-label').textContent = `GPU renderer ready: ${bench.stage.backend}`;
      return bench.stage;
    },

    /** Hides the boot screen. */
    async ready() {
      await new Promise((resolve) => setTimeout(resolve, 450));
      boot.classList.add('boot--done');
      setTimeout(() => boot.remove(), 600);
    },

    /** Adds the fold toggle at the end of the dock title bar. Call after filling the bar. */
    finishDock() {
      dockTitle.appendChild(dockToggle);
    },

    /** Sets one HUD line; `active` makes its dot pulse (something is computing). */
    hud(key, text, { active = false } = {}) {
      let item = hudItems.get(key);
      if (!item) {
        item = el('span', 'hud-item');
        hudItems.set(key, item);
        hud.appendChild(item);
      }
      item.textContent = text;
      item.classList.toggle('hud-item--active', active);
    },

    /** Shows a short notice over the stage, e.g. "Relaunching 49,152 rackets on the GPU". */
    notify(text, ms = 1800) {
      toast.textContent = text;
      toast.classList.add('toast--visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('toast--visible'), ms);
    },

    openNotebook: () => setDrawer(true),
  };
  return bench;
}

/**
 * Mac traffic lights. Each of close / minimize / expand may be a link
 * ({ href, label }) or a button ({ onClick, label }); others are decorative.
 */
function trafficLights(actions = {}) {
  const lights = el('div', 'traffic-lights');
  for (const kind of ['close', 'minimize', 'expand']) {
    const action = actions[kind];
    const tag = action?.href ? 'a' : action ? 'button' : 'span';
    const light = el(tag, `traffic-light traffic-light--${kind}`);
    if (action?.href) light.href = action.href;
    if (tag === 'button') {
      light.type = 'button';
      light.addEventListener('click', action.onClick);
    }
    if (action) {
      light.setAttribute('aria-label', action.label);
      light.title = action.label;
    } else {
      light.setAttribute('aria-hidden', 'true');
    }
    lights.appendChild(light);
  }
  return lights;
}

function pillButton(icon, label) {
  const button = el('button', 'pill-button');
  button.type = 'button';
  button.innerHTML = `${icon}<span>${label}</span>`;
  return button;
}

function formatMs(ms) {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
}
