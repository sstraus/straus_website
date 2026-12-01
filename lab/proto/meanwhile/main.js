// Meanwhile, elsewhere: a parallel timeline of world history on a 2D canvas.
// One gesture: drag time under the fixed "now" line. Pinch or scroll zooms, a tap opens a card.
import { LANES, ITEMS, PHASES, SCHOOL_THREAD, SURPRISES, CIRCA, START, NOW } from './data.js';
import {
  formatYear, formatTick, formatRange, yearsAgo, duration, yearToX, xToYear, zoomAt, panBy, frame,
  ticks, cursorYear, packRows, isAlive, sliceSentence, meanwhile, lanesVisited,
} from './timeline.js';

const LIMITS = { min: START - 300, max: NOW + 40, minSpan: 12 };
const byId = new Map(ITEMS.map((it) => [it.id, it]));
const laneById = new Map(LANES.map((l) => [l.id, l]));
const spans = ITEMS.filter((it) => it.kind === 'span');
const events = ITEMS.filter((it) => it.kind === 'event');
const { rowsOf, rowCount } = packRows(spans);
const threadSet = new Set(SCHOOL_THREAD);
const range = (it) => formatRange(it, { now: NOW, circa: CIRCA });

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const map = $('map');

const state = {
  view: { start: LIMITS.min, end: LIMITS.max },
  mode: 'real',
  phase: -1,
  selected: null,
  hover: null,
  pinned: null, // { text, at }: a sentence that stays until the user moves away
};

let W = 0, H = 0, dpr = 1;
let hits = [];

// ---- Layout -------------------------------------------------------------------------------

const AXIS = 26;
// Lane heights follow the number of bar rows each lane needs, plus room for its label and events.
let boxes = [];
function layoutLanes() {
  const weights = LANES.map((l) => 32 + (rowCount.get(l.id) ?? 1) * 18);
  const k = (H - AXIS - 4) / weights.reduce((a, b) => a + b, 0);
  let y0 = AXIS;
  boxes = weights.map((w) => {
    const h = w * k;
    const box = { y0, h, top: y0 + 17, bottom: y0 + h - 15, eventY: y0 + h - 8 };
    y0 += h;
    return box;
  });
}
const laneBox = (i) => boxes[i];

function resize() {
  const r = map.getBoundingClientRect();
  dpr = window.devicePixelRatio || 1;
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  layoutLanes();
  draw();
}

// ---- Drawing ------------------------------------------------------------------------------

function roundRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function alphaFor(it, year) {
  if (state.mode === 'school') return threadSet.has(it.id) ? 1 : 0.13;
  if (it.kind === 'event') return 0.9;
  return isAlive(it, year) ? 0.92 : 0.5;
}

function isKey(it) {
  return state.mode === 'real' && state.phase >= 0 && PHASES[state.phase].keys.includes(it.id);
}

function draw() {
  if (!W) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  hits = [];
  const v = state.view;
  const X = (y) => yearToX(v, W, y);
  const year = cursorYear(v, W);

  // Active phase band and phase boundaries.
  if (state.phase >= 0) {
    const p = PHASES[state.phase];
    ctx.fillStyle = 'rgba(121, 192, 255, 0.05)';
    ctx.fillRect(X(p.from), AXIS, X(p.to) - X(p.from), H - AXIS);
  }
  ctx.strokeStyle = 'rgba(121, 192, 255, 0.22)';
  ctx.setLineDash([2, 4]);
  for (const p of PHASES.slice(1)) {
    const x = X(p.from);
    if (x > 0 && x < W) { ctx.beginPath(); ctx.moveTo(x + 0.5, AXIS); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
  }
  ctx.setLineDash([]);

  // Time axis.
  const { years } = ticks(v, W, W < 500 ? 78 : 96);
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const y of years) {
    const x = Math.round(X(y)) + 0.5;
    ctx.fillStyle = 'rgba(201, 209, 217, 0.05)';
    ctx.fillRect(x, AXIS, 1, H - AXIS);
    // The year chip of the "now" line sits on the axis: no tick label under it.
    if (Math.abs(x - W / 2) < 80) continue;
    ctx.fillStyle = '#6e7681';
    ctx.fillText(formatTick(y), x, AXIS / 2);
  }
  ctx.fillStyle = 'rgba(201, 209, 217, 0.12)';
  ctx.fillRect(0, AXIS - 1, W, 1);

  // Lanes.
  LANES.forEach((lane, i) => {
    const b = laneBox(i);
    if (i > 0) { ctx.fillStyle = 'rgba(201, 209, 217, 0.07)'; ctx.fillRect(0, b.y0, W, 1); }
    drawSpans(lane, b, X, year);
    drawEvents(lane, b, X, year);
    // Lane name, on a soft backing so it reads over the bars.
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const label = lane.name.toUpperCase();
    const lw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(8, 11, 16, 0.72)';
    roundRect(4, b.y0 + 2, lw + 22, 14, 4); ctx.fill();
    ctx.fillStyle = lane.color;
    ctx.beginPath(); ctx.arc(12, b.y0 + 9, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9d1d9';
    ctx.fillText(label, 20, b.y0 + 9.5);
  });

  if (state.mode === 'school') drawThread(X);
  else drawCursorNames(year);

  // The "now" line.
  const cx = Math.round(W / 2) + 0.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx, AXIS); ctx.lineTo(cx, H); ctx.stroke();
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  const chip = formatYear(year);
  const cw = ctx.measureText(chip).width + 14;
  ctx.fillStyle = '#e6edf3';
  roundRect(cx - cw / 2, 3, cw, AXIS - 7, 6); ctx.fill();
  ctx.fillStyle = '#0d1117';
  ctx.fillText(chip, cx, AXIS / 2 - 0.5);

  updateReadout(year);
}

function drawSpans(lane, b, X, year) {
  const rows = rowCount.get(lane.id) ?? 1;
  const rowH = Math.min(24, (b.bottom - b.top) / rows);
  const barH = Math.max(3, rowH - 3);
  for (const s of spans) {
    if (s.lane !== lane.id) continue;
    let x1 = X(s.from), x2 = X(s.to);
    if (x2 < 0 || x1 > W) continue;
    if (x2 - x1 < 3) { const m = (x1 + x2) / 2; x1 = m - 1.5; x2 = m + 1.5; }
    const y = b.top + rowsOf.get(s.id) * rowH;
    ctx.globalAlpha = alphaFor(s, year);
    ctx.fillStyle = lane.color;
    roundRect(x1, y, x2 - x1, barH, 4); ctx.fill();
    const strong = s === state.selected || isKey(s) || (state.mode === 'school' && threadSet.has(s.id));
    if (strong) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = s === state.selected ? '#ffffff' : 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = s === state.selected ? 2 : 1;
      ctx.stroke();
    }
    // Sticky name: it stays at the left edge of the visible part of the bar.
    if (barH >= 10) {
      ctx.font = `600 ${barH >= 16 ? 11.5 : 10}px Inter, sans-serif`;
      const vx1 = Math.max(x1, 0), vx2 = Math.min(x2, W);
      const tw = ctx.measureText(s.name).width;
      const lx = Math.min(vx1 + 6, x2 - tw - 6);
      // An alive span already has its name on the "now" line: do not print it twice, overlapped.
      const underChip = state.mode === 'real' && isAlive(s, year) && lx < W / 2 + 12 && lx + tw > W / 2 - 4;
      if (vx2 - vx1 > tw + 12 && !underChip) {
        ctx.globalAlpha = Math.min(1, alphaFor(s, year) + 0.25);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.name, lx, y + barH / 2 + 0.5);
      }
    }
    ctx.globalAlpha = 1;
    hits.push({ item: s, x1, x2, y1: y, y2: y + barH });
  }
}

function drawEvents(lane, b, X, year) {
  const list = events
    .filter((e) => e.lane === lane.id)
    .map((e) => ({ e, x: X(e.from) }))
    .filter(({ x }) => x > -150 && x < W + 10);
  // Labels: the selected and the key events first, then left to right, with no overlaps.
  const rank = ({ e }) => (e === state.selected ? 0 : isKey(e) ? 1 : threadSet.has(e.id) && state.mode === 'school' ? 1 : 2);
  const placed = list.map(({ x }) => [x - 5, x + 5]);
  const free = (a, z) => placed.every(([p, q]) => z < p || a > q);
  ctx.font = '500 11px Inter, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (const it of [...list].sort((p, q) => rank(p) - rank(q) || p.x - q.x)) {
    const w = ctx.measureText(it.e.name).width;
    const a = it.x + 8, z = it.x + 8 + w;
    if (a >= 2 && z < W - 2 && free(a, z)) { placed.push([a, z]); it.label = true; }
  }
  for (const { e, x, label } of list) {
    const key = isKey(e) || e === state.selected;
    ctx.globalAlpha = alphaFor(e, year);
    ctx.fillStyle = lane.color;
    ctx.beginPath(); ctx.arc(x, b.eventY, key ? 5 : 4, 0, Math.PI * 2); ctx.fill();
    if (key || (state.mode === 'school' && threadSet.has(e.id))) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = e === state.selected ? 2 : 1.2; ctx.stroke();
    }
    if (label) {
      ctx.fillStyle = key ? '#ffffff' : '#c9d1d9';
      ctx.font = `${key ? 600 : 500} 11px Inter, sans-serif`;
      ctx.fillText(e.name, x + 8, b.eventY + 0.5);
    }
    ctx.globalAlpha = 1;
    hits.push({ item: e, cx: x, cy: b.eventY });
  }
}

// Next to the "now" line, the name of every span it crosses: the meanwhile at a glance.
function drawCursorNames(year) {
  const cx = W / 2 + 6;
  ctx.font = '600 10.5px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  LANES.forEach((lane, i) => {
    const b = laneBox(i);
    // When the lane has no room for every chip, keep the most specific (shortest) spans.
    const room = Math.max(1, Math.floor((b.h - 18) / 15));
    const alive = hits.filter((h) => h.cx === undefined && h.item.lane === lane.id && isAlive(h.item, year))
      .sort((p, q) => duration(p.item) - duration(q.item))
      .slice(0, room)
      .sort((p, q) => p.y1 - q.y1);
    // Stack the chips when the bars are thinner than a chip; drop what does not fit the lane.
    let next = -Infinity;
    for (const h of alive) {
      const cy = Math.max((h.y1 + h.y2) / 2, next);
      if (cy + 7 > b.y0 + b.h - 2) break;
      next = cy + 15;
      const w = ctx.measureText(h.item.name).width + 10;
      ctx.fillStyle = 'rgba(8, 11, 16, 0.86)';
      roundRect(cx, cy - 7, w, 14, 7); ctx.fill();
      ctx.strokeStyle = lane.color;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#f0f6fc';
      ctx.fillText(h.item.name, cx + 5, cy + 0.5);
    }
  });
}

function drawThread(X) {
  const pts = SCHOOL_THREAD.map((id) => {
    const h = hits.find((t) => t.item.id === id);
    const it = byId.get(id);
    if (h && h.cx !== undefined) return [h.cx, h.cy];
    const i = LANES.findIndex((l) => l.id === it.lane);
    const b = laneBox(i);
    const y = h ? (h.y1 + h.y2) / 2 : (b.top + b.bottom) / 2;
    return [X(Math.max(it.from, Math.min(it.to, it.from + (it.to - it.from) * 0.3))), y];
  });
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffffff';
  for (const [x, y] of pts) { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
}

// ---- Readout ------------------------------------------------------------------------------

function updateReadout(year) {
  $('m-year').textContent = formatYear(year);
  $('m-alive').textContent = String(spans.filter((s) => isAlive(s, year)).length);
  $('m-ago').textContent = `${yearsAgo(year, NOW).toLocaleString('en-US')} y`;

  // The phase follows the cursor, unless the whole map is in view.
  const span = state.view.end - state.view.start;
  const phase = span > 9000 ? -1 : PHASES.findIndex((p) => p.from <= year && year < p.to);
  if (phase !== state.phase) {
    state.phase = phase;
    if (phase >= 0 && state.mode === 'real') pin(PHASES[phase].thesis);
    syncPhaseButtons();
    requestDraw();
  }
  const mid = (state.view.start + state.view.end) / 2;
  if (state.pinned && Math.abs(mid - state.pinned.at) > span * 0.15) state.pinned = null;
  $('live').textContent = state.pinned ? state.pinned.text : sliceSentence(ITEMS, LANES, year);
}

function pin(text) {
  state.pinned = { text, at: (state.view.start + state.view.end) / 2 };
}

// ---- Render loop and camera flights -------------------------------------------------------

let frameRequested = false;
function requestDraw() {
  if (frameRequested) return;
  frameRequested = true;
  requestAnimationFrame(() => { frameRequested = false; draw(); });
}

let flight = null;
// Interpolate the centre linearly and the span in log space, so a deep zoom feels even.
function flyTo(target, ms = 750) {
  const from = { ...state.view };
  const c0 = (from.start + from.end) / 2, c1 = (target.start + target.end) / 2;
  const s0 = Math.log(from.end - from.start), s1 = Math.log(target.end - target.start);
  const t0 = performance.now();
  flight = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    const c = c0 + (c1 - c0) * e, s = Math.exp(s0 + (s1 - s0) * e);
    state.view = { start: c - s / 2, end: c + s / 2 };
    draw();
    if (t < 1) requestAnimationFrame(flight); else flight = null;
  };
  requestAnimationFrame(flight);
}
const stopFlight = () => { flight = null; };

// ---- Gestures -----------------------------------------------------------------------------

const pointers = new Map();
let gesture = null;

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  stopFlight();
  gesture = { view: { ...state.view }, startPts: new Map([...pointers].map(([k, p]) => [k, { ...p }])), moved: 0, t: performance.now() };
  canvas.classList.add('dragging');
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) {
    if (e.pointerType === 'mouse') hover(e.offsetX, e.offsetY);
    return;
  }
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  const pts = [...pointers.values()];
  const starts = [...pointers.keys()].map((k) => gesture.startPts.get(k)).filter(Boolean);
  if (pts.length === 1 && starts.length === 1) {
    const dx = pts[0].x - starts[0].x;
    gesture.moved = Math.max(gesture.moved, Math.abs(dx), Math.abs(pts[0].y - starts[0].y));
    state.view = panBy(gesture.view, -dx * (gesture.view.end - gesture.view.start) / W, LIMITS);
  } else if (pts.length >= 2 && starts.length >= 2) {
    // Pinch: the year under the first midpoint stays under the current midpoint.
    const d0 = Math.abs(starts[0].x - starts[1].x) || 1, d1 = Math.abs(pts[0].x - pts[1].x) || 1;
    const m0 = (starts[0].x + starts[1].x) / 2, m1 = (pts[0].x + pts[1].x) / 2;
    const anchor = xToYear(gesture.view, W, m0);
    const zoomed = zoomAt(gesture.view, d1 / d0, anchor, LIMITS);
    state.view = panBy(zoomed, -(m1 - m0) * (zoomed.end - zoomed.start) / W, LIMITS);
    gesture.moved = 99;
  }
  hideTip();
  requestDraw();
});

function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  canvas.classList.remove('dragging');
  if (pointers.size === 0 && gesture) {
    if (gesture.moved < 6 && performance.now() - gesture.t < 500) tap(e.offsetX, e.offsetY);
    gesture = null;
  } else if (gesture) {
    // One finger left after a pinch: restart the pan from here.
    gesture = { view: { ...state.view }, startPts: new Map([...pointers].map(([k, p]) => [k, { ...p }])), moved: 99, t: 0 };
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hideTip(); });

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  stopFlight();
  const v = state.view;
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    state.view = panBy(v, e.deltaX * (v.end - v.start) / W, LIMITS);
  } else {
    const k = e.ctrlKey ? 0.012 : 0.0018;
    state.view = zoomAt(v, Math.exp(-e.deltaY * k), xToYear(v, W, e.offsetX), LIMITS);
  }
  hideTip();
  requestDraw();
}, { passive: false });

canvas.addEventListener('dblclick', (e) => {
  flyTo(zoomAt(state.view, 2.5, xToYear(state.view, W, e.offsetX), LIMITS), 450);
});

function hitTest(x, y) {
  let best = null, bestD = 16;
  for (const h of hits) {
    if (h.cx === undefined) continue;
    const d = Math.hypot(h.cx - x, h.cy - y);
    if (d < bestD) { best = h.item; bestD = d; }
  }
  if (best) return best;
  return hits.find((h) => h.cx === undefined && x >= h.x1 - 2 && x <= h.x2 + 2 && y >= h.y1 - 2 && y <= h.y2 + 2)?.item ?? null;
}

function tap(x, y) {
  const it = hitTest(x, y);
  if (it) openCard(it); else closeCard();
}

const tip = $('tip');
function hover(x, y) {
  const it = hitTest(x, y);
  if (!it) return hideTip();
  tip.innerHTML = `${it.name}<span>${range(it)}</span>`;
  tip.hidden = false;
  const tw = tip.offsetWidth;
  tip.style.left = `${Math.min(W - tw - 6, x + 12)}px`;
  tip.style.top = `${Math.max(4, y - 44)}px`;
  canvas.style.cursor = 'pointer';
}
function hideTip() { tip.hidden = true; canvas.style.cursor = ''; }

// ---- Deep-dive card -----------------------------------------------------------------------

function laneTag(lane) {
  return `<i style="background:${lane.color}"></i>${lane.name}`;
}

function focusView(it) {
  const cur = state.view.end - state.view.start;
  if (it.kind === 'span') return frame(it.from, it.to, LIMITS, 0.25);
  const span = Math.min(cur, 600);
  return frame(it.from - span / 2, it.from + span / 2, LIMITS, 0);
}

function openCard(it, fly = false) {
  state.selected = it;
  $('essay').hidden = true;
  const lane = laneById.get(it.lane);
  $('card-lane').innerHTML = laneTag(lane);
  $('card-title').textContent = it.name;
  const len = it.kind === 'span' ? ` · ${duration(it).toLocaleString('en-US')} years` : '';
  $('card-dates').textContent = `${range(it)}${len} · ${yearsAgo(it.from, NOW).toLocaleString('en-US')} years ago`;
  $('card-text').textContent = it.text;
  const groups = meanwhile(it, ITEMS, LANES);
  const ul = $('card-meanwhile');
  ul.innerHTML = '';
  for (const g of groups) {
    const li = document.createElement('li');
    li.innerHTML = `<b>${g.lane.name}</b><span class="links"></span>`;
    for (const m of g.items) {
      const btn = document.createElement('button');
      btn.textContent = m.name;
      btn.title = range(m);
      btn.addEventListener('click', () => openCard(m, true));
      li.querySelector('.links').append(btn);
    }
    ul.append(li);
  }
  if (!groups.length) ul.innerHTML = '<li>Nothing else on this map at that moment.</li>';
  $('card-wiki').href = `https://en.wikipedia.org/wiki/${encodeURIComponent(it.wiki.replaceAll(' ', '_'))}`;
  $('card').hidden = false;
  $('card').scrollTop = 0;
  if (fly) flyTo(focusView(it)); else requestDraw();
}

function closeCard() {
  state.selected = null;
  $('card').hidden = true;
  requestDraw();
}
$('card-close').addEventListener('click', closeCard);

// ---- Controls -----------------------------------------------------------------------------

const phaseBar = $('phases');
function phaseRange(p) {
  const a = p.from < 0 ? `${formatYear(p.from).replace(' BC', '')}` : formatYear(p.from);
  const z = p.to >= NOW ? 'today' : formatYear(p.to);
  return p.from < 0 && p.to < 0 ? `${a}–${z}` : `${formatYear(p.from)}–${z}`;
}
const allBtn = document.createElement('button');
allBtn.innerHTML = 'All<small>12,000 years</small>';
allBtn.addEventListener('click', () => flyTo({ start: LIMITS.min, end: LIMITS.max }));
phaseBar.append(allBtn);
PHASES.forEach((p, i) => {
  const btn = document.createElement('button');
  btn.innerHTML = `${i + 1} · ${p.name}<small>${phaseRange(p)}</small>`;
  btn.addEventListener('click', () => {
    flyTo(frame(p.from, p.to, LIMITS, 0.02));
    if (state.phase === i && state.mode === 'real') pin(p.thesis);
  });
  phaseBar.append(btn);
});

function syncPhaseButtons() {
  [...phaseBar.children].forEach((b, i) => {
    const on = i === state.phase + 1;
    if (on && !b.classList.contains('on')) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    b.classList.toggle('on', on);
  });
}

$('mode').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  state.mode = btn.dataset.mode;
  for (const b of $('mode').children) b.classList.toggle('on', b === btn);
  if (state.mode === 'school') {
    const n = lanesVisited(SCHOOL_THREAD, byId).length;
    flyTo({ start: LIMITS.min, end: LIMITS.max });
    // Pin after the flight starts, so the sentence is anchored at the overview.
    setTimeout(() => { pin(`The school thread visits ${n} of ${LANES.length} regions. Everything dimmed is left out, or arrives only when Europe does.`); requestDraw(); }, 800);
  } else if (state.phase >= 0) pin(PHASES[state.phase].thesis);
  requestDraw();
});

$('about').addEventListener('click', () => {
  const essay = $('essay');
  essay.hidden = !essay.hidden;
  if (!essay.hidden) $('card').hidden = true;
});
$('essay-close').addEventListener('click', () => { $('essay').hidden = true; });
$('surprises').innerHTML = SURPRISES.map((s) => `<li>${s.text}</li>`).join('');

// ---- Start --------------------------------------------------------------------------------

new ResizeObserver(resize).observe(map);
document.fonts.load('600 11px Inter').then(() => document.fonts.load('500 10px "JetBrains Mono"')).finally(draw);
pin('Drag the map through time. Every bar the middle line crosses was alive at the same moment.');
resize();
window.__meanwhile = { state, byId, draw, openCard };
