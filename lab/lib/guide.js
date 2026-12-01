/**
 * Guide: a step-by-step tour that drives the bench and explains it.
 *
 * Each step describes the COMPLETE scene state in enter(), so back and next
 * always give the same result. A step can:
 *   - wait for an event in the simulation (waitFor.until, polled every frame)
 *     and reveal an explanation only after it happened (waitFor.then),
 *   - offer actions the visitor runs themselves (actions: [{ label, run }]).
 *
 * Step: { title, text, enter?(), actions?, waitFor?: { hint, until(), then } }
 * `text` and `then` are HTML strings written by the bench author.
 */
import { el } from './panel.js';

export function createGuide(bench, steps, { onExit } = {}) {
  const card = el('section', 'guide mac-panel');
  card.setAttribute('aria-label', 'Guided tour');
  card.hidden = true;

  const head = el('div', 'panel-titlebar');
  const lights = el('div', 'traffic-lights');
  const close = el('button', 'traffic-light traffic-light--close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close the guide');
  close.title = 'Close the guide';
  lights.append(close, el('span', 'traffic-light traffic-light--minimize'), el('span', 'traffic-light traffic-light--expand'));
  const counter = el('span', 'panel-title');
  head.append(lights, counter);

  const body = el('div', 'guide-body');
  const title = el('h2', 'guide-title');
  const text = el('div', 'guide-text');
  const wait = el('p', 'guide-wait');
  const reveal = el('div', 'guide-text guide-reveal');
  const actions = el('div', 'suggestions');
  body.append(title, text, wait, reveal, actions);

  const nav = el('div', 'guide-nav');
  const back = navButton('‹ back');
  const dots = el('div', 'guide-dots');
  const next = navButton('next ›');
  nav.append(back, dots, next);

  card.append(head, body, nav);
  bench.overlay.appendChild(card);

  const dotEls = steps.map((_, i) => {
    const dot = el('button', 'guide-dot');
    dot.type = 'button';
    dot.setAttribute('aria-label', `Step ${i + 1}`);
    dot.addEventListener('click', () => show(i));
    dots.appendChild(dot);
    return dot;
  });

  let index = -1;
  let waiting = null;

  function show(i) {
    index = i;
    const step = steps[i];
    card.hidden = false;
    counter.textContent = `guide — ${i + 1}/${steps.length}`;
    title.textContent = `# ${step.title}`;
    text.innerHTML = step.text;
    reveal.innerHTML = '';
    reveal.hidden = true;
    actions.replaceChildren(...(step.actions ?? []).map(({ label, run }) => {
      const button = el('button', 'suggestion', label);
      button.type = 'button';
      button.addEventListener('click', run);
      return button;
    }));
    dotEls.forEach((dot, k) => dot.setAttribute('aria-current', String(k === i)));
    back.disabled = i === 0;
    next.textContent = i === steps.length - 1 ? 'explore ›' : 'next ›';

    step.enter?.();
    waiting = step.waitFor ?? null;
    wait.hidden = !waiting;
    if (waiting) {
      wait.replaceChildren(el('span', 'spinner'), document.createTextNode(` ${waiting.hint}`));
      next.classList.add('suggestion--muted');
    } else {
      next.classList.remove('suggestion--muted');
    }
    card.classList.remove('guide--enter');
    void card.offsetWidth; // restart the entrance animation
    card.classList.add('guide--enter');
  }

  function exit() {
    card.hidden = true;
    waiting = null;
    index = -1;
    bench.guideButton.setAttribute('aria-pressed', 'false');
    onExit?.();
  }

  bench.stage.onFrame(() => {
    if (!waiting || !waiting.until()) return;
    wait.hidden = true;
    reveal.innerHTML = waiting.then;
    reveal.hidden = false;
    next.classList.remove('suggestion--muted');
    waiting = null;
  });

  back.addEventListener('click', () => index > 0 && show(index - 1));
  next.addEventListener('click', () => (index < steps.length - 1 ? show(index + 1) : exit()));
  close.addEventListener('click', exit);
  bench.guideButton.addEventListener('click', () => {
    if (index >= 0) exit();
    else start();
  });

  function start(i = 0) {
    bench.guideButton.setAttribute('aria-pressed', 'true');
    show(i);
  }

  return { start, exit, get active() { return index >= 0; } };
}

function navButton(label) {
  const button = el('button', 'suggestion', label);
  button.type = 'button';
  return button;
}
