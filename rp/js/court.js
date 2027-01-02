// ============================================================
// The court in every game viewer: shots arc to the rim, makes swish,
// misses rattle out, blocks and steals flash, and the big moments take over
// the floor for a second. A shot chart builds up as the game goes.
//
// Both viewers (Game Center and the NBA RP's Watch) hand it plain plays:
//   { i, side: 'away'|'home', kind: 'shot'|'ft'|'tov'|'reb'|'foul'|'injury'|'period'|'final'|'tip',
//     zone: 'rim'|'mid'|'three'|'corner', made, dunk, block, steal, off,
//     pts, name, helper, run, buzzer, winner, title, sub }
// The away team attacks the left rim, the home team the right.
// ============================================================
(function (root) {
  const W = 940, H = 500, RIM = 52;
  const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const still = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // The same play always lands in the same spot.
  const rnd = (i, k) => { const x = Math.sin((i + 1) * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

  // Where the shot went up, drawn for the left rim and mirrored for the right.
  function spot(p) {
    const a = rnd(p.i, 1), b = rnd(p.i, 2);
    let x, y;
    if (p.kind === 'ft') { x = 190; y = 250; }
    else if (p.zone === 'corner') { x = 24 + a * 92; y = b < 0.5 ? 10 + rnd(p.i, 3) * 16 : 490 - rnd(p.i, 3) * 16; }
    else if (p.zone === 'three') { const t = (a - 0.5) * 2.2, r = 246 + b * 40; x = RIM + Math.cos(t) * r; y = 250 + Math.sin(t) * r; }
    else if (p.zone === 'mid') { const t = (a - 0.5) * 2.7, r = 95 + b * 105; x = RIM + Math.cos(t) * r; y = 250 + Math.sin(t) * r; }
    else { const t = (a - 0.5) * 3, r = 8 + b * 42; x = RIM + Math.cos(t) * r; y = 250 + Math.sin(t) * r; }
    return p.side === 'home' ? [W - x, y] : [x, y];
  }
  // Navy and black vanish on a dark floor: lighten them until they read.
  function bright(c) {
    const m = String(c || '').trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    let v;
    if (m) { const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]; v = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
    else { v = (String(c || '').match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number); if (!/^rgb/.test(String(c)) || v.length < 3) return c; }
    const lum = x => (0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]) / 255;
    for (let n = 0; n < 8 && lum(v) < 0.42; n++) v = v.map(x => x + (255 - x) * 0.16);
    return `rgb(${v.map(Math.round).join(',')})`;
  }
  const rim = side => [side === 'home' ? W - RIM : RIM, 250];

  const half = `<path d="M0 30H140A238 238 0 0 1 140 470H0"/><rect x="0" y="170" width="190" height="160" class="ct-paint"/><circle cx="190" cy="250" r="60"/><path d="M${RIM} 210A40 40 0 0 1 ${RIM} 290"/><line x1="40" y1="220" x2="40" y2="280" class="ct-board"/><circle cx="${RIM}" cy="250" r="9" class="ct-rim"/>`;
  const floor = () => `<svg class="ct-svg" viewBox="-6 -6 ${W + 12} ${H + 12}" role="img" aria-label="Court"><rect x="0" y="0" width="${W}" height="${H}" class="ct-floor"/><g class="ct-lines"><rect x="0" y="0" width="${W}" height="${H}"/><line x1="470" y1="0" x2="470" y2="500"/><circle cx="470" cy="250" r="60"/>${half}<g transform="translate(${W} 0) scale(-1 1)">${half}</g></g><image class="ct-logo" x="412" y="192" width="116" height="116"/><g class="ct-dots"></g><g class="ct-air"></g></svg>`;

  function create(el, teams) {
    el.classList.add('ct');
    el.innerHTML = `${floor()}<div class="ct-over" aria-live="polite"></div><p class="ct-line"></p>`;
    const q = s => el.querySelector(s), dots = q('.ct-dots'), air = q('.ct-air'), over = q('.ct-over'), line = q('.ct-line');
    const T = { away: teams.away || {}, home: teams.home || {} };
    if (T.home.logo) q('.ct-logo').setAttribute('href', T.home.logo);
    const color = side => (T[side] && T[side].color) || '#8b93a7';
    const ink = side => bright(color(side));                    // for marks on the floor
    let frame = 0, timer = 0;

    const NS = 'http://www.w3.org/2000/svg';
    const node = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.appendChild(n); return n; };
    function dot(p) {
      const [x, y] = spot(p);
      if (p.made) node('circle', { cx: x.toFixed(0), cy: y.toFixed(0), r: 7, fill: ink(p.side), class: 'ct-made' }, dots);
      else node('path', { d: `M${x - 5} ${y - 5}l10 10M${x + 5} ${y - 5}l-10 10`, stroke: ink(p.side), class: 'ct-miss' }, dots);
      while (dots.childNodes.length > 70) dots.removeChild(dots.firstChild);
    }
    function ring(x, y, cls, side) {
      const c = node('circle', { cx: x, cy: y, r: 10, class: `ct-ring ${cls}`, stroke: ink(side) }, air);
      setTimeout(() => c.remove(), 900);
    }
    function float(x, y, text, side) {
      const t = node('text', { x: x + (side === 'home' ? -34 : 34), y: y - 10, class: 'ct-float', fill: ink(side) }, air);
      t.textContent = text;
      setTimeout(() => t.remove(), 900);
    }
    // The ball's flight: up and over to the rim, then through it or off it.
    function fly(p, ms, done) {
      const [x0, y0] = spot(p), [x1, y1] = rim(p.side);
      const end = () => { done(); };
      if (!root.requestAnimationFrame || still() || !ms) return end();
      const ball = node('circle', { r: 9, class: 'ct-ball' }, air), trail = node('path', { class: 'ct-trail', stroke: ink(p.side) }, air);
      const lift = p.dunk ? 20 : p.zone === 'rim' ? 40 : 90 + rnd(p.i, 4) * 50, mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - lift;
      // A blocked shot gets only part of the way.
      const stop = p.block ? 0.38 : 1;
      let t0 = 0;
      const step = now => {
        if (!t0) t0 = now;
        const u = Math.min(1, (now - t0) / ms), t = u * stop, k = 1 - t;
        const x = k * k * x0 + 2 * k * t * mx + t * t * x1, y = k * k * y0 + 2 * k * t * my + t * t * y1;
        ball.setAttribute('cx', x); ball.setAttribute('cy', y); ball.setAttribute('r', 8 + Math.sin(Math.PI * t) * 7);
        trail.setAttribute('d', `M${x0} ${y0}Q${x0 + (mx - x0) * t} ${y0 + (my - y0) * t} ${x} ${y}`);
        if (u < 1) { frame = root.requestAnimationFrame(step); return; }
        trail.remove();
        if (p.made) { ball.classList.add('ct-drop'); setTimeout(() => ball.remove(), 260); }
        else { // off the rim or swatted away
          const dir = p.side === 'home' ? -1 : 1;
          ball.style.transition = 'transform .35s ease-out, opacity .35s';
          ball.style.transform = `translate(${dir * (p.block ? 70 : 38)}px, ${(rnd(p.i, 5) - 0.5) * 120}px)`; ball.style.opacity = '0';
          setTimeout(() => ball.remove(), 380);
        }
        end();
      };
      frame = root.requestAnimationFrame(step);
    }
    function words(p) {
      const n = p.name || '';
      if (p.kind === 'shot') return p.made ? `${n} ${p.dunk ? 'throws it down' : p.zone === 'three' || p.zone === 'corner' ? 'for three' : p.zone === 'rim' ? 'scores inside' : 'hits the jumper'}${p.helper ? `, from ${p.helper}` : ''}` : p.block ? `${p.block} rejects ${n}` : `${n} misses`;
      if (p.kind === 'ft') return `${n} ${p.made ? 'makes' : 'misses'} the free throw`;
      if (p.kind === 'tov') return p.steal ? `${p.steal} picks off ${n}` : `${n} turns it over`;
      if (p.kind === 'reb') return n ? `${n} ${p.off ? 'grabs the offensive board' : 'rebounds'}` : 'Rebound';
      if (p.kind === 'foul') return n ? `Foul on ${n}` : 'Foul';
      if (p.kind === 'injury') return `${n} is hurt`;
      return p.title || '';
    }
    // The headline over the floor, if the play earns one.
    function headline(p) {
      if (p.kind === 'final') return ['Final', p.sub || '', 'xl'];
      if (p.kind === 'period') return [p.title || 'End of the period', p.sub || '', ''];
      if (p.kind === 'tip') return [p.title || 'Tip-off', p.sub || '', ''];
      if (p.winner) return ['Game winner!', p.name, 'xl'];
      if (p.buzzer) return ['At the buzzer!', p.name, 'xl'];
      if (p.run) return [`${p.run}–0 run`, p.runTeam || '', ''];
      if (p.kind === 'injury') return ['Injury', `${p.name} is down`, 'bad'];
      if (p.kind === 'shot' && p.made && p.dunk) return ['Slam!', p.name, ''];
      if (p.kind === 'shot' && p.block) return ['Blocked!', p.block, ''];
      if (p.kind === 'tov' && p.steal) return ['Steal!', p.steal, 'sm'];
      if (p.kind === 'shot' && p.made && (p.zone === 'three' || p.zone === 'corner')) return ['Three!', p.name, 'sm'];
      return null;
    }
    function banner(h, side, ms) {
      clearTimeout(timer);
      const t = T[side] || {};
      over.innerHTML = `<div class="ct-banner ${h[2]}" style="--tc:${side ? color(side) : '#222938'}">${t.logo ? `<img src="${esc(t.logo)}" alt="">` : ''}<b>${esc(h[0])}</b>${h[1] ? `<span>${esc(h[1])}</span>` : ''}</div>`;
      if (ms) timer = setTimeout(() => { over.innerHTML = ''; }, ms);
    }
    function burst(side) {
      const box = document.createElement('div');
      box.className = 'ct-confetti';
      const c = [color(side || 'home'), '#ffd166', '#ffffff'];
      box.innerHTML = Array.from({ length: 46 }, (_, i) => `<i style="left:${rnd(i, 7) * 100}%;background:${c[i % 3]};animation-delay:${rnd(i, 8) * 0.5}s"></i>`).join('');
      over.appendChild(box);
      setTimeout(() => box.remove(), 2600);
    }

    return {
      // Every shot so far, with no animation (after a skip or on opening).
      set(plays) {
        root.cancelAnimationFrame && root.cancelAnimationFrame(frame);
        dots.innerHTML = ''; air.innerHTML = ''; over.innerHTML = '';
        plays.filter(p => p.kind === 'shot').slice(-70).forEach(dot);
        const l = plays[plays.length - 1];
        line.textContent = l ? words(l) : '';
      },
      // One new play. speed: 'slow' animates every shot, 'normal' is quicker,
      // 'fast' only marks the chart. Returns how long the clock should hold.
      show(p, speed = 'normal') {
        if (speed === 'fast') { if (p.kind === 'shot') dot(p); line.textContent = words(p); if (p.kind === 'final') { banner(headline(p), p.side, 0); burst(p.side); } return 0; }
        const slow = speed === 'slow', h = headline(p), big = p.winner || p.buzzer || p.kind === 'final' || p.kind === 'injury' || p.kind === 'tip' || p.run;
        line.textContent = words(p);
        const after = () => {
          if (p.kind === 'shot') dot(p);
          const [x, y] = rim(p.side || 'home');
          if ((p.kind === 'shot' || p.kind === 'ft') && p.made) { ring(x, y, p.dunk ? 'dunk' : '', p.side); float(x, y, `+${p.pts || 1}`, p.side); }
          if (p.dunk && p.made) { el.classList.remove('ct-shake'); void el.offsetWidth; el.classList.add('ct-shake'); }
          if (h && (slow || big || h[2] !== 'sm')) banner(h, p.kind === 'final' || p.kind === 'period' || p.kind === 'tip' ? p.side : p.kind === 'shot' && p.block ? (p.side === 'home' ? 'away' : 'home') : p.kind === 'tov' && p.steal ? (p.side === 'home' ? 'away' : 'home') : p.side, p.kind === 'final' ? 4500 : big ? 1700 : 900);
          if (p.winner || p.buzzer || p.kind === 'final') burst(p.side);
        };
        if (p.kind === 'shot' || p.kind === 'ft') fly(p, slow ? (p.zone === 'rim' ? 420 : 620) : p.kind === 'ft' ? 0 : 280, after);
        else { if (p.kind === 'tov' && p.steal) { const [x, y] = rim(p.side === 'home' ? 'away' : 'home'); ring((x + W / 2) / 2, y, 'steal', p.side === 'home' ? 'away' : 'home'); } after(); }
        if (p.winner || p.buzzer) return 2400;
        if (p.kind === 'tip') return 1500;
        if (big) return 1500;
        if (slow) return p.kind === 'shot' ? (h ? 1500 : 1050) : p.kind === 'ft' ? 900 : h ? 1100 : 650;
        return h && h[2] !== 'sm' ? 850 : 0;
      },
      clear() { root.cancelAnimationFrame && root.cancelAnimationFrame(frame); clearTimeout(timer); over.innerHTML = ''; air.innerHTML = ''; }
    };
  }

  root.Court = { create, spot, bright };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Court;
})(typeof window !== 'undefined' ? window : globalThis);
