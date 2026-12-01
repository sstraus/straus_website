// Pure timeline logic: years, the view window, row packing and "meanwhile" queries.
// No DOM, so it runs under `node --test`. Years: negative = BC, positive = AD, no year 0.

// A separator only from five digits: "3300 BC" but "10,000 BC".
const fmt = (n) => (n >= 10000 ? n.toLocaleString('en-US') : String(n));

export function formatYear(y) {
  if (y < 0) return `${fmt(-y)} BC`;
  return y < 1000 ? `AD ${y}` : String(y);
}

// Tick labels: the 0 tick of a regular grid is the BC/AD boundary.
export function formatTick(y) {
  return y === 0 ? 'BC | AD' : formatYear(y);
}

// "c. 3300 – 1300 BC", "100 BC – AD 350", "1776 – today".
export function formatRange(item, { now, circa = new Set() } = {}) {
  const c = item.from < -500 || circa.has(item.id) ? 'c. ' : '';
  if (item.kind === 'event') return c + formatYear(item.from);
  if (item.to >= now) return `${c}${formatYear(item.from)} – today`;
  if (item.to < 0) return `${c}${fmt(-item.from)} – ${formatYear(item.to)}`;
  if (item.from > 0) return `${c}${formatYear(item.from)} – ${item.to}`;
  return `${c}${formatYear(item.from)} – ${formatYear(item.to)}`;
}

// Elapsed years between two historical years, skipping the missing year 0.
export function yearsBetween(a, b) {
  return b - a - (a < 0 && b > 0 ? 1 : 0);
}

export function yearsAgo(y, now) {
  return yearsBetween(y, now);
}

export function duration(item) {
  return yearsBetween(item.from, item.to);
}

// ---- View window -------------------------------------------------------------------------

export function yearToX(view, width, y) {
  return ((y - view.start) / (view.end - view.start)) * width;
}

export function xToYear(view, width, x) {
  return view.start + (x / width) * (view.end - view.start);
}

// Keep the window inside [min, max] and its span inside [minSpan, max - min].
export function clampView(view, { min, max, minSpan }) {
  let span = Math.min(Math.max(view.end - view.start, minSpan), max - min);
  let start = view.start + ((view.end - view.start) - span) / 2;
  start = Math.min(Math.max(start, min), max - span);
  return { start, end: start + span };
}

// Zoom by `factor` (> 1 = zoom in) and keep `anchor` at the same screen position.
export function zoomAt(view, factor, anchor, limits) {
  const f = (anchor - view.start) / (view.end - view.start);
  const span = Math.min(Math.max((view.end - view.start) / factor, limits.minSpan), limits.max - limits.min);
  return clampView({ start: anchor - f * span, end: anchor - f * span + span }, limits);
}

export function panBy(view, dYears, limits) {
  return clampView({ start: view.start + dYears, end: view.end + dYears }, limits);
}

// A window that frames [from, to] with a margin on both sides.
export function frame(from, to, limits, margin = 0.08) {
  const span = Math.max(to - from, limits.minSpan);
  const mid = (from + to) / 2;
  const half = (span * (1 + 2 * margin)) / 2;
  return clampView({ start: mid - half, end: mid + half }, limits);
}

// A round tick step so that labels are at least `minPx` apart.
export function niceStep(yearsPerPx, minPx = 72) {
  const raw = yearsPerPx * minPx;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

export function ticks(view, width, minPx) {
  const step = niceStep((view.end - view.start) / width, minPx);
  const out = [];
  for (let y = Math.ceil(view.start / step) * step; y <= view.end; y += step) out.push(y);
  return { step, years: out };
}

// The year under the cursor, rounded to what the zoom level can resolve.
export function cursorYear(view, width) {
  const mid = (view.start + view.end) / 2;
  const ypp = (view.end - view.start) / width;
  const step = ypp > 20 ? 100 : ypp > 2 ? 10 : 1;
  let y = Math.round(mid / step) * step;
  if (y === 0) y = mid < 0 ? -1 : 1;
  return y;
}

// ---- Data queries -------------------------------------------------------------------------

// Greedy interval packing per lane: overlapping spans get different rows.
// Returns Map(id -> row) and the number of rows per lane.
export function packRows(spans) {
  const rowsOf = new Map();
  const rowCount = new Map();
  const ends = new Map(); // lane -> [end year of each row]
  for (const s of [...spans].sort((a, b) => a.from - b.from || b.to - a.to)) {
    const laneEnds = ends.get(s.lane) ?? [];
    let row = laneEnds.findIndex((end) => end <= s.from);
    if (row === -1) { row = laneEnds.length; laneEnds.push(s.to); } else laneEnds[row] = s.to;
    ends.set(s.lane, laneEnds);
    rowsOf.set(s.id, row);
    rowCount.set(s.lane, laneEnds.length);
  }
  return { rowsOf, rowCount };
}

export function isAlive(item, year) {
  return item.kind === 'span' && item.from <= year && year <= item.to;
}

// For each lane, the most specific span alive at `year` (the shortest one).
export function slice(items, lanes, year) {
  return lanes.map((lane) => {
    const alive = items.filter((it) => it.lane === lane.id && isAlive(it, year));
    alive.sort((a, b) => (a.to - a.from) - (b.to - b.from));
    return { lane, alive };
  });
}

export function sliceSentence(items, lanes, year, max = 4) {
  const firsts = slice(items, lanes, year).filter((s) => s.alive.length).map((s) => s.alive[0].name);
  const when = `In ${formatYear(year)}`;
  if (firsts.length === 0) return `${when}, no state on this map exists yet.`;
  if (firsts.length === 1) return `${when}: ${firsts[0]}.`;
  const shown = firsts.slice(0, max);
  const rest = firsts.length - shown.length;
  const list = rest > 0
    ? `${shown.join(', ')} and ${rest} more`
    : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
  return `${when}, all at once: ${list}.`;
}

// What happens in the other lanes while `item` happens. Events look ±pad years around.
export function meanwhile(item, items, lanes, { pad = 50, perLane = 3 } = {}) {
  const a = item.from - (item.kind === 'event' ? pad : 0);
  const b = item.to + (item.kind === 'event' ? pad : 0);
  const mid = (item.from + item.to) / 2;
  const out = [];
  for (const lane of lanes) {
    if (lane.id === item.lane) continue;
    const hits = items
      .filter((it) => it.lane === lane.id && it.from <= b && it.to >= a)
      .map((it) => ({
        it,
        // Prefer spans that cover the moment best, then the closest events.
        score: it.kind === 'span'
          ? (Math.min(b, it.to) - Math.max(a, it.from)) / Math.max(1, it.to - it.from)
          : 2 - Math.abs((it.from - mid) / Math.max(1, b - a)),
      }))
      .sort((x, y) => y.score - x.score)
      .slice(0, perLane)
      .map((h) => h.it);
    if (hits.length) out.push({ lane, items: hits });
  }
  return out;
}

export function lanesVisited(ids, byId) {
  return [...new Set(ids.map((id) => byId.get(id).lane))];
}
