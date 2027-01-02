// ============================================================
// Cutscenes: short full-screen sequences between the big moments of the
// RP year — tip-off, Selection Sunday, the title game, every step of the
// draft cycle and the offseason.
//
// Shared by the NCAA RP and the Draft RP. Each cutscene is a list of
// scenes (HTML + how long it holds); the last scene waits for a button.
// Always skippable, keyboard friendly, and quicker for anyone who has
// asked their system for reduced motion. Viewers can turn them off.
// ============================================================

(function () {
  const Cutscene = {
    KEY: 'bytherim-cutscenes',
    _timer: null,
    _resolve: null,

    // Tests (and anyone who switched them off) skip the automatic ones.
    enabled() {
      if (typeof window !== 'undefined' && window.__BTR_NO_CUTSCENES) return false;
      try { return localStorage.getItem(this.KEY) !== 'off'; } catch (e) { return true; }
    },
    setEnabled(on) {
      try { localStorage.setItem(this.KEY, on ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
      document.querySelectorAll('[data-cutscene-toggle]').forEach(el => this.renderToggle(el));
    },
    renderToggle(el) {
      const on = this.enabled();
      el.setAttribute('aria-pressed', String(on));
      el.textContent = on ? 'Cutscenes: On' : 'Cutscenes: Off';
    },

    esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); },

    // opts: { id, scenes: [{ ms, html }], actions: [{ label, primary, run }], label, onClose }
    // Resolves 'done' or 'skipped' once the cutscene closes.
    play(opts) {
      if (typeof document === 'undefined') return Promise.resolve('skipped');
      this.close(true);
      const scenes = (opts.scenes || []).filter(Boolean);
      if (!scenes.length) return Promise.resolve('done');
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const el = document.createElement('div');
      el.className = 'cs-show' + (opts.theme ? ' cs-' + opts.theme : '');
      el.id = opts.id || 'cutscene';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', opts.label || 'Cutscene');
      el.innerHTML = `<div class="cs-bg"></div><div class="cs-art" aria-hidden="true"></div><div class="cs-wipe" aria-hidden="true"></div>
        <header class="cs-top"><div class="cs-dots"></div>
          <div class="cs-bar"><b>${this.esc(opts.label || '')}</b><button class="cs-skip sel-skip" type="button">Skip</button></div></header>
        <div class="cs-stage" aria-live="polite"></div>
        <div class="cs-nav">
          <button class="cs-nav-btn cs-prev" type="button" aria-label="Previous scene">Back</button>
          <button class="cs-nav-btn cs-pause" type="button" aria-label="Pause">Pause</button>
          <button class="cs-nav-btn cs-next" type="button" aria-label="Next scene">Next</button>
        </div>`;
      document.body.appendChild(el);
      document.body.classList.add('cs-open');

      const stage = el.querySelector('.cs-stage');
      const wipe = el.querySelector('.cs-wipe');
      const dots = el.querySelector('.cs-dots');
      dots.innerHTML = scenes.map((_, k) => `<i role="button" tabindex="-1" aria-label="Scene ${k + 1}" data-k="${k}"><u></u></i>`).join('');
      let i = 0, paused = false;
      const prevBtn = el.querySelector('.cs-prev'), nextBtn = el.querySelector('.cs-next'), pauseBtn = el.querySelector('.cs-pause');

      const actions = opts.actions && opts.actions.length ? opts.actions : [{ label: 'Continue', primary: true }];
      const finish = (how) => {
        const run = this._pendingAction;
        this._pendingAction = null;
        this.close(false, how);
        if (typeof opts.onClose === 'function') opts.onClose(how);
        if (typeof run === 'function') run();
      };

      const show = () => {
        if (!document.body.contains(el)) return;
        const sc = scenes[i];
        const last = i === scenes.length - 1;
        // A scene can take over the whole screen in a school's colour.
        el.classList.toggle('cs-full', !!(sc.school || sc.fill));
        el.style.removeProperty('--cs-fill'); el.style.removeProperty('--cs-ink');
        if (sc.school) this.paint(el, sc.school, '--cs-fill', '--cs-ink');
        // Or in an award's own colours: { fill, ink }.
        if (sc.fill) { el.style.setProperty('--cs-fill', sc.fill); el.style.setProperty('--cs-ink', sc.ink || '#fff'); }
        if (!reduce) { wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go'); }
        this.backdrop(el, sc.bg !== undefined ? sc.bg : opts.bg);
        stage.scrollTop = 0;
        stage.innerHTML = `<div class="cs-scene ${sc.cls || ''}">${sc.html}</div>` +
          (last ? `<div class="cs-actions">${actions.map((a, k) => `<button type="button" class="cs-btn ${a.primary ? 'primary' : ''}" data-k="${k}">${this.esc(a.label)}</button>`).join('')}</div>` : '');
        // Confetti falls across the whole screen, not inside the scrolling
        // stage (where it would be clipped to the stage's box).
        el.querySelectorAll(':scope > .cs-confetti').forEach(n => n.remove());
        stage.querySelectorAll('.cs-confetti').forEach(n => el.insertBefore(n, stage));
        if (last) {
          stage.querySelectorAll('.cs-btn').forEach(b => b.addEventListener('click', () => {
            this._pendingAction = actions[+b.dataset.k].run || null;
            finish('done');
          }));
          const first = stage.querySelector('.cs-btn.primary') || stage.querySelector('.cs-btn');
          if (first) setTimeout(() => first.focus(), 60);
        }
        stage.querySelectorAll('.cs-panel').forEach(n => { const img = n.querySelector('img'); if (img) this.paint(n, img.getAttribute('src'), '--cs-fill', '--cs-ink'); });
        dots.querySelectorAll('i').forEach((d, k) => { d.classList.toggle('on', k < i || (k === i && last)); d.classList.toggle('cur', k === i && !last); });
        prevBtn.disabled = i === 0; nextBtn.disabled = last; pauseBtn.hidden = last;
        this.fit(stage);
        stage.querySelectorAll('canvas.cs-balls').forEach(cv => this.runBalls(cv, reduce));
        this.countUp(stage);
        schedule();
      };
      // Scenes hold long enough to read; viewers can pause, go back or jump ahead.
      const schedule = () => {
        clearTimeout(this._timer);
        if (paused || i >= scenes.length - 1) return;
        const sc = scenes[i];
        const ms = reduce ? Math.max(3000, sc.ms || 2600) : Math.max(4200, Math.round((sc.ms || 2600) * 1.7));
        el.style.setProperty('--cs-hold', `${ms}ms`);
        this._timer = setTimeout(() => { i++; show(); }, ms);
      };
      const go = (k) => { i = Math.max(0, Math.min(scenes.length - 1, k)); show(); };
      const setPaused = (v) => {
        paused = v;
        pauseBtn.textContent = paused ? 'Play' : 'Pause';
        pauseBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
        el.classList.toggle('cs-paused', paused);
        // The bar for this scene starts over with it.
        const cur = dots.querySelector('i.cur'); if (cur && !paused) { cur.classList.remove('cur'); void cur.offsetWidth; cur.classList.add('cur'); }
        schedule();
      };
      prevBtn.addEventListener('click', () => go(i - 1));
      nextBtn.addEventListener('click', () => go(i + 1));
      pauseBtn.addEventListener('click', () => setPaused(!paused));
      dots.addEventListener('click', e => { const d = e.target.closest('i[data-k]'); if (d) go(+d.dataset.k); });
      // Touch screens: a tap on the left goes back, on the right goes on.
      // Buttons keep their own job, and a swipe to scroll isn't a tap.
      let touch = false;
      el.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch' || e.pointerType === 'pen'; });
      el.addEventListener('click', e => {
        if (!touch || e.target.closest('button, a, input, select, [data-k]')) return;
        const back = e.clientX < window.innerWidth * 0.4;
        if (back && i > 0) go(i - 1);
        else if (!back && i < scenes.length - 1) go(i + 1);
      });

      el.querySelector('.cs-skip').addEventListener('click', () => {
        if (i < scenes.length - 1) { i = scenes.length - 1; show(); }
        else finish('skipped');
      });
      this._key = (e) => {
        if (!document.body.contains(el)) return;
        if (e.key === 'Escape') { e.preventDefault(); if (i < scenes.length - 1) { i = scenes.length - 1; show(); } else finish('skipped'); }
        else if (e.key === 'ArrowRight' && i < scenes.length - 1) { e.preventDefault(); go(i + 1); }
        else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); go(i - 1); }
        else if (e.key === ' ' && i < scenes.length - 1) { e.preventDefault(); setPaused(!paused); }
      };
      document.addEventListener('keydown', this._key);
      show();
      return new Promise(res => { this._resolve = res; });
    },

    // What moves or sits behind a scene. bg is one of:
    //   { photo, pos, tint, blur }  a photograph, dimmed so the type reads
    //   { wall: [logo, ...] }       rows of logos drifting past
    //   { pairs: [[from, to]] }     moves streaming by, school to school
    // It is only rebuilt when it changes, so the motion carries across scenes.
    PHOTOS: '../assets/cutscene/',
    backdrop(el, bg) {
      const art = el.querySelector('.cs-art');
      if (!art) return;
      const key = !bg ? '' : bg.photo ? `p|${bg.photo}|${bg.tint || ''}|${bg.blur ? 1 : 0}` : bg.wall ? `w|${bg.wall.length}|${bg.wall[0]}|${bg.slow || 1}` : 'pairs';
      el.classList.toggle('cs-has-art', !!bg);
      el.classList.toggle('cs-photo', !!(bg && bg.photo));
      if (art.dataset.key === key) return;
      art.dataset.key = key;
      art.className = 'cs-art';
      art.removeAttribute('style');
      art.innerHTML = '';
      if (!bg) return;
      if (bg.photo) {
        art.classList.add('photo');
        art.classList.toggle('tinted', !!bg.tint);
        art.classList.toggle('blurred', !!bg.blur);
        art.style.setProperty('--cs-pos', bg.pos || 'center');
        if (bg.tint) this.paint(art, bg.tint, '--cs-tint', '--cs-tint-ink');
        art.innerHTML = `<img src="${this.PHOTOS}${bg.photo}.jpg" alt="">`;
        return;
      }
      const tall = window.innerWidth <= 700;
      const cell = tall ? 66 : 104;
      const rows = Math.max(4, Math.ceil((window.innerHeight || 800) / cell));
      let items, repeat = 1;
      if (bg.wall) {
        items = this.shuffle(bg.wall).map(src => `<img src="${src}" alt="" decoding="async">`);
      } else {
        items = this.shuffle(bg.pairs).map(([a, b]) => `<span>${a ? `<img src="${a}" alt="">` : ''}<em>&rarr;</em><img src="${b}" alt=""></span>`);
      }
      if (!items.length) return;
      // Every row needs enough to run past the edge of the screen.
      const need = Math.ceil((window.innerWidth || 1200) / (bg.wall ? cell : cell * 2.4)) + 2;
      const per = Math.max(need, Math.ceil(items.length / rows));
      while (items.length * repeat < per * rows) repeat++;
      const all = [];
      for (let k = 0; k < repeat; k++) all.push(...items);
      art.classList.add(bg.wall ? 'wall' : 'pairs');
      art.style.setProperty('--cs-cell', `${cell}px`);
      art.innerHTML = Array.from({ length: rows }, (_, r) => {
        const line = all.slice(r * per, r * per + per).join('');
        return `<div class="cs-lane ${r % 2 ? 'back' : ''}" style="--t:${Math.round(per * (bg.wall ? 3.2 : 7) * (bg.slow || 1) * (1 + (r % 3) * 0.12))}s">${line}${line}</div>`;
      }).join('');
      art.querySelectorAll('img').forEach(img => img.addEventListener('error', () => { img.style.visibility = 'hidden'; }));
    },
    shuffle(list) {
      const a = list.slice();
      for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
      return a;
    },

    close(silent, how) {
      clearTimeout(this._timer);
      if (this._key) { document.removeEventListener('keydown', this._key); this._key = null; }
      if (typeof document === 'undefined') return;
      document.querySelectorAll('.cs-show').forEach(n => n.remove());
      document.body.classList.remove('cs-open');
      const r = this._resolve;
      this._resolve = null;
      if (r) r(how || 'skipped');
    },

    // Numbers marked data-count="58" roll up from zero.
    countUp(scope) {
      const els = scope.querySelectorAll('[data-count]');
      els.forEach(n => {
        const target = parseFloat(n.getAttribute('data-count'));
        if (isNaN(target)) return;
        const dec = (String(n.getAttribute('data-count')).split('.')[1] || '').length;
        const raf = window.requestAnimationFrame ? f => window.requestAnimationFrame(f) : f => setTimeout(() => f(Date.now()), 16);
        const now = () => (window.performance && performance.now ? performance.now() : Date.now());
        const start = now(), dur = 900;
        const tick = () => {
          const k = Math.min(1, (now() - start) / dur);
          const eased = 1 - Math.pow(1 - k, 3);
          n.textContent = n.hasAttribute('data-comma') ? Math.round(target * eased).toLocaleString('en-US') : (target * eased).toFixed(dec);
          if (k < 1 && document.body.contains(n)) raf(tick);
        };
        raf(tick);
      });
    },

    // Long names shrink to fit instead of breaking across lines. Each word
    // of a big title is sized on its own, so "Darren" stays full size over a
    // smaller "Augustine"; a name in a list shrinks before it's cut off.
    fit(stage) {
      stage.querySelectorAll('.cs-title, .cs-pick-name, .cs-h, .cs-panel b').forEach(el => {
        const walk = node => [...node.childNodes].forEach(n => {
          if (n.nodeType === 1) { if (!n.classList.contains('cs-w') && !n.hasAttribute('data-count')) walk(n); return; }
          if (n.nodeType !== 3 || !n.textContent.trim()) return;
          const f = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(t => {
            if (!t.trim()) { if (t) f.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span'); w.className = 'cs-w'; w.textContent = t; f.appendChild(w);
          });
          n.replaceWith(f);
        });
        walk(el);
      });
      const size = () => {
        if (!document.body.contains(stage)) return;
        stage.querySelectorAll('.cs-w').forEach(w => {
          w.style.fontSize = '';
          const box = w.closest('.cs-title, .cs-pick-name, .cs-h, .cs-panel b').clientWidth;
          if (box && w.offsetWidth > box) w.style.fontSize = `${Math.floor(box / w.offsetWidth * 98)}%`;
        });
        // Too tall for the screen (a three-line name, a short phone): the
        // big title comes down until everything fits.
        const big = stage.querySelector('.cs-hero .cs-title, .cs-title');
        if (big) { big.style.fontSize = ''; const full = parseFloat(getComputedStyle(big).fontSize); for (let k = 0.94; k > 0.5 && stage.scrollHeight > stage.clientHeight + 1; k -= 0.06) big.style.fontSize = `${Math.round(full * k)}px`; }
        stage.querySelectorAll('.cs-name').forEach(n => {
          n.style.fontSize = '';
          if (n.clientWidth && n.scrollWidth > n.clientWidth + 1) n.style.fontSize = `${Math.max(12, Math.floor(parseFloat(getComputedStyle(n).fontSize) * Math.max(0.62, n.clientWidth / n.scrollWidth * 0.98)))}px`;
        });
      };
      size();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
      if (!this._onResize) { this._onResize = () => { const s = document.querySelector('.cs-show .cs-stage'); if (s && this._size) this._size(); }; window.addEventListener('resize', this._onResize); }
      this._size = size;
    },

    // The lottery machine: fourteen numbered balls blown around a drum. The
    // four in data-balls come up the tube one at a time into the slots.
    machine(balls, total = 14) {
      return `<div class="cs-machine"><canvas class="cs-balls" width="560" height="620" data-balls="${balls.join(',')}" data-total="${total}" aria-hidden="true"></canvas>
        <div class="cs-slots" aria-label="Ball drawn: ${balls.join(', ')}">${balls.map((b, k) => `<span class="cs-slot" data-k="${k}"><b>${b}</b></span>`).join('')}</div></div>`;
    },
    BALL_AT: [700, 1350, 2000, 2650],          // when each ball is drawn, ms
    runBalls(cv, still) {
      const g = cv.getContext && cv.getContext('2d');
      const root = cv.closest('.cs-scene');
      const drawn = (cv.dataset.balls || '').split(',').map(Number);
      const slot = k => { const s = root.querySelector(`.cs-slot[data-k="${k}"]`); if (s) s.classList.add('in'); };
      if (!g || still) { drawn.forEach((_, k) => slot(k)); root.classList.add('cs-drawn'); if (!g) return; }
      const W = cv.width, cx = W / 2, cy = 370, RAD = 232;
      const total = Number(cv.dataset.total) || 14, r = total > 15 ? 29 : 33;
      const accent = getComputedStyle(cv).getPropertyValue('--cs-a').trim() || '#F0566F';
      const list = Array.from({ length: total }, (_, k) => {
        const a = Math.random() * 6.28, d = Math.random() * (RAD - r - 10);
        return { n: k + 1, x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8, spin: Math.random() * 6.28, up: 0 };
      });
      const paint = () => {
        g.clearRect(0, 0, W, cv.height);
        // Tube and drum.
        g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.5)';
        g.beginPath(); g.moveTo(cx - 40, 0); g.lineTo(cx - 40, cy - RAD + 6); g.moveTo(cx + 40, 0); g.lineTo(cx + 40, cy - RAD + 6); g.stroke();
        const glass = g.createRadialGradient(cx - 80, cy - 100, 20, cx, cy, RAD);
        glass.addColorStop(0, 'rgba(255,255,255,0.22)'); glass.addColorStop(1, 'rgba(255,255,255,0.05)');
        g.fillStyle = glass; g.beginPath(); g.arc(cx, cy, RAD, 0, 6.2832); g.fill(); g.stroke();
        list.forEach(b => {
          if (b.gone) return;
          g.save(); g.translate(b.x, b.y); g.rotate(Math.sin(b.spin) * 0.6);
          const s = g.createRadialGradient(-10, -12, 3, 0, 0, r);
          s.addColorStop(0, '#fff'); s.addColorStop(1, b.up ? '#ffd9df' : '#c9ced8');
          g.fillStyle = s; g.beginPath(); g.arc(0, 0, r, 0, 6.2832); g.fill();
          g.lineWidth = 4; g.strokeStyle = accent; g.beginPath(); g.arc(0, 0, r - 7, 0, 6.2832); g.stroke();
          g.fillStyle = '#10131a'; g.font = '800 27px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.n, 0, 1);
          g.restore();
        });
      };
      if (still) { drawn.forEach(n => { list[n - 1].gone = true; }); paint(); return; }
      let t0 = 0, last = 0, next = 0;
      const step = now => {
        if (!document.body.contains(cv)) return;
        if (!t0) { t0 = last = now; }
        const dt = Math.min(2, (now - last) / 16.7); last = now;
        const t = now - t0;
        if (next < drawn.length && t >= this.BALL_AT[next]) { const b = list[drawn[next] - 1]; b.up = 1; b.k = next; next++; }
        list.forEach(b => {
          if (b.gone) return;
          b.spin += 0.05 * dt;
          if (b.up) {                          // drawn: to the mouth of the tube, then up it
            const inTube = b.y < cy - RAD + 40;
            b.x += (cx - b.x) * 0.22 * dt;
            b.y -= (Math.abs(cx - b.x) < 26 || inTube ? 24 : 9) * dt;
            if (b.y < -r) { b.gone = true; slot(b.k); if (b.k === drawn.length - 1) setTimeout(() => root.classList.add('cs-drawn'), 260); }
            return;
          }
          b.vy += 0.42 * dt;                   // gravity, and the blower under them
          if (b.y > cy + 40 && Math.abs(b.x - cx) < 130) b.vy -= (1.6 + Math.random() * 3.4) * dt;
          else if (b.y > cy + 40) b.vx += (cx - b.x) * 0.012 * dt;
          b.vx += (Math.random() - 0.5) * 1.6 * dt;
          b.vx *= 0.995; b.vy *= 0.995;
          const v = Math.hypot(b.vx, b.vy); if (v > 15) { b.vx *= 15 / v; b.vy *= 15 / v; }
          b.x += b.vx * dt; b.y += b.vy * dt;
          const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy) || 1;
          if (d > RAD - r) { const nx = dx / d, ny = dy / d, p = b.vx * nx + b.vy * ny; b.x = cx + nx * (RAD - r); b.y = cy + ny * (RAD - r); if (p > 0) { b.vx -= 1.8 * p * nx; b.vy -= 1.8 * p * ny; } }
        });
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          if (a.gone || b.gone || a.up || b.up) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          if (d >= r * 2) continue;
          const nx = dx / d, ny = dy / d, o = (r * 2 - d) / 2, p = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
          if (p > 0) { a.vx -= p * nx * 0.95; a.vy -= p * ny * 0.95; b.vx += p * nx * 0.95; b.vy += p * ny * 0.95; }
        }
        paint();
        window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    },

    // Puts a school's own colour on an element, from its logo.
    paint(el, src, fill, ink) {
      if (typeof window === 'undefined' || !window.schoolColorOf) return;
      window.schoolColorOf(src).then(c => { if (c) { el.style.setProperty(fill, c.hex); el.style.setProperty(ink, c.ink); el.classList.add('painted'); } }).catch(() => {});
    },

    // ---- scene building blocks ----

    // Teams side by side, each in its own colour, edge to edge.
    // items: [{ logo, kicker, name, meta }]
    panels(items) {
      return `<div class="cs-panels" style="--n:${items.length}">${items.map((x, k) => `<div class="cs-panel" style="--d:${120 + k * 170}ms"><img src="${x.logo}" alt="">
        <div>${x.kicker ? `<span class="cs-card-kicker">${x.kicker}</span>` : ''}<b>${x.name}</b>${x.meta ? `<small>${x.meta}</small>` : ''}</div></div>`).join('')}</div>`;
    },
    // One subject across the screen: { logo, kicker, title, sub, stats: [[n, label]] }
    hero(x) {
      return `<div class="cs-hero"><img src="${x.logo}" alt="" class="cs-hero-logo"><div class="cs-hero-text"><div class="cs-kicker">${x.kicker || ''}</div><h1 class="cs-title">${x.title}</h1>
        ${x.sub ? `<div class="cs-sub">${x.sub}</div>` : ''}${(x.stats || []).length ? `<div class="cs-stats">${x.stats.map(([n, l]) => `<div class="cs-stat"><b>${n}</b><span>${l}</span></div>`).join('')}</div>` : ''}</div></div>`;
    },

    // The awards, each in its own colours with its own mark.
    AWARDS: {
      naismith: { mark: 'naismith.png', fill: '#0c1b2b', ink: '#fff', tone: '#ff9a3d' },
      naismithHs: { mark: 'naismith-hs.png', fill: '#ffffff', ink: '#12202f', tone: '#d96c00' },
      maxpreps: { mark: 'maxpreps.png', fill: '#03050a', ink: '#fff', tone: '#f7e14a' },
      gatorade: { mark: 'gatorade.png', fill: '#ffffff', ink: '#000', tone: '#d8430f' },
      wootten: { mark: 'wootten.png', fill: '#16110c', ink: '#fff', tone: '#c9a66b' }
    },
    // One winner: { award, kicker, name, sub, logo, photo, stats, ms }
    award(x) {
      const A = this.AWARDS[x.award];
      return { ms: x.ms || 4200, fill: A.fill, ink: A.ink, bg: null, html: `<div class="cs-award" style="--tone:${A.tone}">
        <div class="cs-award-mark"><img src="${this.PHOTOS}awards/${A.mark}" alt="${this.esc(x.kicker || '')}"></div>
        <div class="cs-award-who"><div class="cs-kicker">${x.kicker || ''}</div><h1 class="cs-title">${x.name}</h1>
          <div class="cs-award-from">${x.photo ? `<img class="cs-award-photo" src="${x.photo}" alt="" onerror="this.remove()">` : ''}${x.logo || ''}<div class="cs-sub">${x.sub || ''}</div></div>
          ${(x.stats || []).length ? `<div class="cs-stats">${x.stats.map(([n, l]) => `<div class="cs-stat"><b>${n}</b><span>${l}</span></div>`).join('')}</div>` : ''}</div></div>` };
    },
    // An award's team of five: rows: [{ logo, name, meta }]
    awardTeam(award, title, rows, ms) {
      const A = this.AWARDS[award];
      return { ms: ms || 4600, fill: A.fill, ink: A.ink, bg: null, html: `<div class="cs-award team" style="--tone:${A.tone}">
        <div class="cs-award-mark"><img src="${this.PHOTOS}awards/${A.mark}" alt=""></div>
        <div class="cs-award-who">${this.heading(title)}<div class="cs-list">${rows.map((r, k) => `<div class="cs-row cs-item" style="--d:${k * 170}ms">${r.logo || ''}<span class="cs-name">${r.name}</span><span class="cs-meta">${r.meta || ''}</span></div>`).join('')}</div></div></div>` };
    },

    titleCard(kicker, title, sub, extra) {
      return `<div class="cs-title-card">${kicker ? `<div class="cs-kicker">${kicker}</div>` : ''}
        <h1 class="cs-title">${title}</h1>${sub ? `<div class="cs-sub">${sub}</div>` : ''}${extra || ''}</div>`;
    },
    heading(text, sub) {
      return `<h2 class="cs-h">${text}</h2>${sub ? `<p class="cs-lede">${sub}</p>` : ''}`;
    },
    // Items fade up one after another.
    stagger(items, cls, step = 90, start = 150) {
      return items.map((html, k) => `<div class="cs-item ${cls || ''}" style="--d:${start + k * step}ms">${html}</div>`).join('');
    },
    confetti(n = 60) {
      const colors = ['#ffd166', '#4FAEF5', '#ef476f', '#06d6a0', '#ffffff'];
      let html = '<div class="cs-confetti" aria-hidden="true">';
      for (let k = 0; k < n; k++) {
        const left = Math.round(Math.random() * 100), delay = Math.round(Math.random() * 1400), dur = 2200 + Math.round(Math.random() * 1800);
        const rot = Math.round(Math.random() * 360), c = colors[k % colors.length];
        html += `<i style="left:${left}%;--delay:${delay}ms;--dur:${dur}ms;--rot:${rot}deg;background:${c}"></i>`;
      }
      return html + '</div>';
    }
  };

  if (typeof window !== 'undefined') window.Cutscene = Cutscene;
  if (typeof module !== 'undefined' && module.exports) module.exports = Cutscene;
})();
