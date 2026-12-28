// ============================================================
// The Trapezoid of Excellence: plot every team by tempo and net rating
// (adjusted for opponents) and the national champion nearly always comes
// from one zone, elite teams that don't play at an extreme speed. The zone
// is a trapezoid: the better a team is, the further from an average tempo
// it can be and still belong.
//
// The line for "elite" is set by each season (about a dozen teams clear
// it). Pure functions; the engine supplies { school, net, tempo }.
// ============================================================
(function (root) {
  const TEMPO = 67.5;                    // an average Division I team's possessions a game
  // Half-widths around average tempo at the floor, and how much they widen per point above it.
  const LEFT = 3.5, RIGHT = 2.6, FLARE = 0.14;

  // The floor: the twelfth-best net rating, kept in a sensible range.
  function zone(rows) {
    const nets = rows.map(r => r.net).filter(v => v != null && !isNaN(v)).sort((a, b) => b - a);
    if (nets.length < 30) return null;
    return { floor: Math.max(14, Math.min(24, nets[11])), top: Math.max(nets[0] + 3, nets[11] + 10), mid: TEMPO };
  }
  const edges = (z, net) => [z.mid - LEFT - (net - z.floor) * FLARE, z.mid + RIGHT + (net - z.floor) * FLARE];
  function inside(r, z) {
    if (!z || !r || r.net == null || r.net < z.floor) return false;
    const [a, b] = edges(z, r.net);
    return r.tempo >= a && r.tempo <= b;
  }
  // Good enough, but too slow or too fast.
  const outOfTempo = (r, z) => !!z && !!r && r.net >= z.floor && !inside(r, z);

  // A neutral-floor margin for the postseason, from what each team has
  // shown all season (net rating) and its roster, with the zone's edge.
  const EDGE = 3.2;
  function margin(a, b, z) {
    const known = a.net != null && b.net != null;
    const talent = (a.ovr - b.ovr) * 0.85;
    const form = known ? (a.net - b.net) * 0.62 : talent;
    const lift = r => (inside(r, z) ? EDGE : 0);
    return talent * 0.35 + form * 0.65 + lift(a) - lift(b);
  }

  // The chart. cfg: { logo(school) -> url, open(school) -> js }
  function svg(rows, z, cfg = {}) {
    const W = 900, H = 560, m = { l: 46, r: 14, t: 16, b: 40 };
    const nets = rows.map(r => r.net), tempos = rows.map(r => r.tempo);
    const x0 = Math.floor(Math.min(...tempos, z.mid - 6)), x1 = Math.ceil(Math.max(...tempos, z.mid + 5.5));
    const y0 = Math.floor(Math.min(...nets, z.floor - 12) - 1), y1 = Math.ceil(z.top + 1);
    const X = v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r), Y = v => m.t + (y1 - v) / (y1 - y0) * (H - m.t - m.b);
    const e = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const [a, b] = edges(z, z.floor), [c, d] = edges(z, z.top);
    const pts = [[a, z.floor], [c, z.top], [d, z.top], [b, z.floor]].map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
    const xt = [], yt = [];
    for (let v = x0; v <= x1; v += 2) xt.push(v);
    for (let v = Math.ceil(y0 / 5) * 5; v <= y1; v += 5) yt.push(v);
    // Worst first, so the best logos sit on top.
    const marks = rows.slice().sort((p, q) => p.net - q.net).map(r => {
      const on = inside(r, z), s = on ? 46 : 30;
      return `<g class="tz-team${on ? ' in' : ''}"${cfg.open ? ` onclick="${e(cfg.open(r.school))}"` : ''}><title>${e(r.school)}: net ${r.net > 0 ? '+' : ''}${r.net.toFixed(1)}, tempo ${r.tempo.toFixed(1)}</title>
        <image href="${e(cfg.logo ? cfg.logo(r.school) : '')}" x="${(X(r.tempo) - s / 2).toFixed(1)}" y="${(Y(r.net) - s / 2).toFixed(1)}" width="${s}" height="${s}"/></g>`;
    }).join('');
    return `<svg class="tz-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Teams by tempo and net rating, with the Trapezoid of Excellence">
      ${xt.map(v => `<line class="tz-grid" x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}"/><text class="tz-tick" x="${X(v)}" y="${H - m.b + 16}" text-anchor="middle">${v}</text>`).join('')}
      ${yt.map(v => `<line class="tz-grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="tz-tick" x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v > 0 ? '+' : ''}${v}</text>`).join('')}
      <polygon class="tz-zone" points="${pts}"/>
      <text class="tz-label" x="${(m.l + W - m.r) / 2}" y="${H - 6}" text-anchor="middle">Slower ← Tempo (possessions per 40 minutes) → Faster</text>
      <text class="tz-label" transform="translate(12 ${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle">Net rating, adjusted</text>
      ${marks}</svg>`;
  }

  const api = { TEMPO, EDGE, zone, inside, outOfTempo, edges, margin, svg };
  root.Trapezoid = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
