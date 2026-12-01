/**
 * Plot: a rolling time-series chart on a 2D canvas.
 * push(t, values) appends one sample per series; draw() repaints.
 */
export function createPlot(canvas, { series, span = 10, yRange = [-1, 1], yTicks = [] }) {
  const ctx = canvas.getContext('2d');
  const samples = [];

  function resize() {
    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = canvas.clientWidth * ratio;
    canvas.height = canvas.clientHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const [y0, y1] = yRange;
    const tEnd = samples.length ? samples[samples.length - 1].t : 0;
    const tStart = Math.max(0, tEnd - span);
    const x = (t) => ((t - tStart) / span) * w;
    const y = (v) => h - ((v - y0) / (y1 - y0)) * h;

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#30363d';
    ctx.fillStyle = '#6e7681';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.lineWidth = 1;
    for (const tick of yTicks) {
      ctx.beginPath();
      ctx.moveTo(0, y(tick));
      ctx.lineTo(w, y(tick));
      ctx.stroke();
      ctx.fillText(String(tick), 2, y(tick) - 2);
    }

    ctx.lineWidth = 1.6;
    series.forEach(({ color }, s) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      samples.forEach(({ t, values }, i) => {
        if (i === 0) ctx.moveTo(x(t), y(values[s]));
        else ctx.lineTo(x(t), y(values[s]));
      });
      ctx.stroke();
    });
  }

  return {
    push(t, values) {
      samples.push({ t, values });
      while (samples.length && samples[0].t < t - span) samples.shift();
    },
    clear() {
      samples.length = 0;
    },
    draw,
  };
}

/** Appends a plot canvas plus a colour legend to `parent`. Series need {color, label}. */
export function addPlot(parent, options) {
  const canvas = document.createElement('canvas');
  canvas.className = 'panel-plot';
  const legend = document.createElement('div');
  legend.className = 'legend';
  for (const { color, label } of options.series) {
    const item = document.createElement('span');
    item.style.setProperty('--swatch', color);
    item.textContent = label;
    legend.appendChild(item);
  }
  parent.append(canvas, legend);
  return createPlot(canvas, options);
}
