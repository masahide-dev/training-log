// 依存なしのSVG折れ線グラフ
import { esc, fmtNum, parseYmd } from './util.js';

function niceTicks(min, max, count = 4) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return { lo, hi, ticks };
}

/**
 * @param {{date:string, y:number, label?:string, pr?:boolean}[]} points 古い順
 * @param {{unit?:string, invert?:boolean, color?:string}} opt
 */
export function lineChart(points, opt = {}) {
  if (!points.length) return '<p class="muted">まだ記録がありません</p>';
  const W = 640;
  const H = 260;
  const pad = { l: 44, r: 16, t: 22, b: 30 };
  const xs = points.map((p) => parseYmd(p.date).getTime());
  let x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  if (x0 === x1) {
    x0 -= 86400000 * 3;
    x1 += 86400000 * 3;
  }
  const { lo, hi, ticks } = niceTicks(Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y)));
  const px = (t) => pad.l + ((t - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const py = (v) => {
    const r = (v - lo) / (hi - lo || 1);
    return opt.invert ? pad.t + r * (H - pad.t - pad.b) : H - pad.b - r * (H - pad.t - pad.b);
  };
  const color = opt.color || 'var(--accent)';
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${px(xs[i]).toFixed(1)},${py(p.y).toFixed(1)}`).join(' ');

  const grid = ticks
    .map(
      (v) =>
        `<line x1="${pad.l}" x2="${W - pad.r}" y1="${py(v)}" y2="${py(v)}" class="grid"/>` +
        `<text x="${pad.l - 6}" y="${py(v) + 4}" text-anchor="end" class="axis">${fmtNum(v)}</text>`,
    )
    .join('');

  // x軸ラベル：最大5つ
  const step = Math.max(1, Math.ceil(points.length / 5));
  const xl = points
    .map((p, i) => {
      if (i % step && i !== points.length - 1) return '';
      const d = parseYmd(p.date);
      return `<text x="${px(xs[i])}" y="${H - 8}" text-anchor="middle" class="axis">${d.getMonth() + 1}/${d.getDate()}</text>`;
    })
    .join('');

  const showLabels = points.length <= 14;
  const dots = points
    .map((p, i) => {
      const x = px(xs[i]);
      const y = py(p.y);
      const lbl = showLabels && p.label ? `<text x="${x}" y="${y - 9}" text-anchor="middle" class="pt-label">${esc(p.label)}</text>` : '';
      return `<circle cx="${x}" cy="${y}" r="${p.pr ? 5.5 : 4}" class="${p.pr ? 'pt pr' : 'pt'}" style="--c:${color}"><title>${esc(
        `${p.date} ${fmtNum(p.y)}${opt.unit || ''} ${p.label || ''}`,
      )}</title></circle>${lbl}`;
    })
    .join('');

  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="推移グラフ">
    ${grid}${xl}
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>
    ${dots}
  </svg>`;
}
