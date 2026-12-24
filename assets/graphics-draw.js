/* ============================================================
   BYTHERIM — graphics renderer (admin Graphics page).

   Draws one graphic onto a canvas from plain data:
     { look: 'nba' | 'draft' | 'ncaa',
       tpl:  'statline' | 'awards' | 'leaders',
       size: '3x4' | '4x5' | '1x1' | '9x16',
       style: { bg, frame }  (optional: background color, gold/silver frame)
       f:    { ...the template's fields } }

   Each look has its own colors, background and card shape, and every
   template uses the same header and footer, so everything in one
   category looks like a set. The output is a PNG meant to be finished
   in Canva (a photo, a sticker, a tweak), not a locked design.
   ============================================================ */
(function (root) {
  'use strict';
  const W = 1080;
  let INK = '#ffffff'; // the text color of the graphic being drawn
  let M = 64; // side margin; wider when the graphic has a frame
  // TikTok and Instagram both show profile-grid tiles at 3:4, so a 3:4
  // thumbnail fills its tile exactly. A 4:5 image is wider than a TikTok
  // tile (white bars above and below) and a 9:16 one is taller than an
  // Instagram tile (cropped top and bottom).
  const SIZES = {
    '3x4': { h: 1440, label: 'Grid thumbnail (3:4): TikTok + Instagram' },
    '4x5': { h: 1350, label: 'Instagram post (4:5)' },
    '1x1': { h: 1080, label: 'Square (1:1)' },
    '9x16': { h: 1920, label: 'Story / video cover (9:16)' },
    '16x9': { h: 608, label: 'Landscape (16:9): X, YouTube' },
    '3x2': { h: 720, label: 'Landscape (3:2)' }
  };
  // The site's own pair: Oswald for names, numbers and titles; Barlow Semi Condensed for
  // everything small.
  const FONT = { head: '"Oswald", "Arial Narrow", sans-serif', body: '"Barlow Semi Condensed", "Helvetica Neue", Arial, sans-serif' };

  // One look per category. a = main color, b = highlight, shape = card style.
  // One look per category: a flat background color (shown when there's no
  // photo, changeable per graphic), a = the accent for the first number,
  // the label under the wordmark and the footer link.
  const LOOKS = {
    nba: { name: 'NBA', bg: '#16296b', a: '#e5243b', foot: 'BYTHERIM.COM/NBA' },
    draft: { name: 'Draft', bg: '#3b1541', a: '#e283cd', foot: 'BYTHERIM.COM/DRAFT' },
    ncaa: { name: 'NCAA', bg: '#0d3f91', a: '#1d9bf0', foot: 'BYTHERIM.COM' }
  };
  const SWATCHES = ['#16296b', '#c8122e', '#3b1541', '#964282', '#0d3f91', '#4a1ee0', '#0f6b3a', '#d9661f', '#111216'];
  const FRAMES = { gold: '#e2b45a', silver: '#b8bbc1', white: '#f4f4f4' };
  const SHARED = { text: '#ffffff', muted: 'rgba(255,255,255,0.74)', card: 'rgba(0,0,0,0.26)', line: 'rgba(255,255,255,0.16)' };
  function lookFor(g) {
    const base = LOOKS[g.look] || LOOKS.nba, st = g.style || {};
    return Object.assign({}, base, SHARED, { bg: st.bg || base.bg, a: st.accent || base.a, text: st.text || '#ffffff', frame: FRAMES[st.frame] || null });
  }

  // ------------------------------------------------------------ images
  const imgCache = new Map();
  // Photo links often point at a small copy (Substack's CDN has w_256 in the
  // address); ask for the big one so exports stay sharp. The CDN never
  // enlarges, so asking for more than exists is harmless.
  function sharper(src) { return /substackcdn\.com\/image\/fetch\//.test(src) ? src.replace(/,w_\d+,/, ',w_2400,') : src; }
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    src = sharper(src);
    if (imgCache.has(src)) return imgCache.get(src);
    const once = (url, cors) => new Promise(res => {
      const im = new Image();
      if (cors) im.crossOrigin = 'anonymous';
      const t = setTimeout(() => res(null), 8000);
      im.onload = () => { clearTimeout(t); res(im.naturalWidth ? im : null); };
      im.onerror = () => { clearTimeout(t); res(null); };
      im.src = url;
    });
    const local = /^(data:|blob:)/.test(src) || !/^https?:/i.test(src) || (typeof location !== 'undefined' && src.startsWith(location.origin));
    // Photos from other sites need permission to be drawn into an image
    // you can download; ones that refuse go through wsrv.nl, a free image
    // proxy that allows it (same as the draft board export).
    const p = local ? once(src, false)
      : once(src, true).then(im => im || once(`https://wsrv.nl/?url=${encodeURIComponent(src)}&w=2400&we&output=png`, true));
    imgCache.set(src, p);
    p.then(im => { if (!im) imgCache.delete(src); });
    return p;
  }
  function fontsReady() {
    if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) return Promise.resolve();
    const want = ['600 70px "Oswald"', '700 70px "Oswald"', '500 30px "Barlow Semi Condensed"', '700 30px "Barlow Semi Condensed"'];
    return Promise.race([new Promise(r => setTimeout(r, 3500)), Promise.all(want.map(f => document.fonts.load(f).catch(() => null)))]);
  }

  // NBA logos live in /nbalogos under the team's full name.
  const NBA_TEAMS = ['Atlanta Hawks', 'Boston Celtics', 'Brooklyn Nets', 'Charlotte Hornets', 'Chicago Bulls', 'Cleveland Cavaliers',
    'Dallas Mavericks', 'Denver Nuggets', 'Detroit Pistons', 'Golden State Warriors', 'Houston Rockets', 'Indiana Pacers',
    'Los Angeles Clippers', 'Los Angeles Lakers', 'Memphis Grizzlies', 'Miami Heat', 'Milwaukee Bucks', 'Minnesota Timberwolves',
    'New Orleans Pelicans', 'New York Knicks', 'OKC Thunder', 'Orlando Magic', 'Philadelphia 76ers', 'Phoenix Suns',
    'Portland Trailblazers', 'Sacramento Kings', 'San Antonio Spurs', 'Toronto Raptors', 'Utah Jazz', 'Washington Wizards'];
  const NBA_ABBR = { ATL: 0, BOS: 1, BKN: 2, BRK: 2, CHA: 3, CHO: 3, CHI: 4, CLE: 5, DAL: 6, DEN: 7, DET: 8, GSW: 9, GS: 9, HOU: 10, IND: 11,
    LAC: 12, LAL: 13, MEM: 14, MIA: 15, MIL: 16, MIN: 17, NOP: 18, NO: 18, NYK: 19, NY: 19, OKC: 20, ORL: 21, PHI: 22, PHX: 23, PHO: 23,
    POR: 24, SAC: 25, SAS: 26, SA: 26, TOR: 27, UTA: 28, UTAH: 28, WAS: 29, WSH: 29 };
  const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  function nbaTeam(name) {
    const raw = String(name || '').trim();
    if (!raw) return null;
    if (NBA_ABBR[raw.toUpperCase()] != null) return NBA_TEAMS[NBA_ABBR[raw.toUpperCase()]];
    const k = key(raw);
    return NBA_TEAMS.find(t => key(t) === k)
      || NBA_TEAMS.find(t => { const nick = key(t.split(' ').pop()); return k.includes(nick) || (k.length >= 4 && key(t).includes(k)); })
      || null;
  }
  function logoSrc(look, team) {
    if (!team) return null;
    if (/^(https?:|data:|blob:)/.test(team)) return team;
    if (look === 'nba') { const t = nbaTeam(team); return t ? `nbalogos/${encodeURIComponent(t)}.png` : null; }
    const B = root.BTR;
    return B && B.schoolLogo ? B.schoolLogo(team) : `schoollogos/${key(team)}.png`;
  }

  // ------------------------------------------------------------ helpers
  const num = (v, d) => (v === '' || v == null || isNaN(+v) ? d : +v);
  function setFont(ctx, weight, size, family, italic, track) {
    // Barlow Semi Condensed runs narrow, so the body face is drawn a little larger to read the same as Oswald beside it.
    ctx.font = `${family === FONT.head ? Math.min(700, weight) : weight} ${Math.round(family === FONT.head ? size : size * 1.08)}px ${family}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${track || 0}px`;
  }
  function fit(ctx, text, max) {
    text = String(text || '');
    if (ctx.measureText(text).width <= max) return text;
    while (text.length > 1 && ctx.measureText(text + '…').width > max) text = text.slice(0, -1);
    return text.trimEnd() + '…';
  }
  // Largest size from `start` down to `min` that fits on one line.
  function sized(ctx, text, start, min, max, set) {
    let s = start;
    for (; s > min; s -= 2) { set(s); if (ctx.measureText(text).width <= max) break; }
    set(s);
    return { size: s, text: fit(ctx, text, max) };
  }
  // The hard drop shadow BYTHERIM's own posts use under white type.
  function shadow(ctx, on, d = 4) {
    // Soft and low: enough to hold type up on a photo without a hard edge.
    ctx.shadowColor = on ? 'rgba(0,0,0,0.38)' : 'transparent';
    ctx.shadowOffsetX = 0; ctx.shadowOffsetY = on ? Math.ceil(d / 2) : 0; ctx.shadowBlur = on ? d * 3 : 0;
  }
  function contain(ctx, im, cx, cy, size) {
    const s = Math.min(size / im.naturalWidth, size / im.naturalHeight);
    ctx.drawImage(im, cx - im.naturalWidth * s / 2, cy - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s);
    return im.naturalWidth * s;
  }
  // Logos vary a lot in shape. Scale each so its area, not its longest
  // side, matches (a wide logo gets wider, a tall one taller), within a slot.
  function logoFit(ctx, im, cx, cy, box) {
    const a = im.naturalWidth / im.naturalHeight;
    let dw = box * 0.92 * Math.sqrt(a), dh = box * 0.92 / Math.sqrt(a);
    const sc = Math.min(1, box * 1.3 / dw, box * 1.05 / dh);
    dw *= sc; dh *= sc;
    ctx.drawImage(im, cx - dw / 2, cy - dh / 2, dw, dh);
    return dw;
  }
  // Number in the category color gets a thin dark edge so it holds up on any photo.
  function accentText(ctx, text, x, y) { ctx.fillText(text, x, y); }
  function ordinal(n) { const v = n % 100; return n + (['th', 'st', 'nd', 'rd'][(v - 20) % 10] || ['th', 'st', 'nd', 'rd'][v] || 'th'); }
  function prettyDate(d) {
    return d.toLocaleDateString('en-US', { month: 'short' }) + ' ' + ordinal(d.getDate()) + ', ' + d.getFullYear();
  }

  // The photo covers the whole graphic. zoom (100-300) crops in; photoX
  // and photoY (0-100) pick which part shows.
  function drawPhoto(ctx, im, f, H, pw) {
    pw = pw || W;
    const z = Math.max(1, num(f.zoom, 100) / 100);
    const s = Math.max(pw / im.naturalWidth, H / im.naturalHeight) * z;
    const iw = im.naturalWidth * s, ih = im.naturalHeight * s;
    const px = num(f.photoX, 50) / 100, py = num(f.photoY, 30) / 100;
    ctx.drawImage(im, -(iw - pw) * px, -(ih - H) * py, iw, ih);
  }

  // ------------------------------------------------------------ frame parts
  // Flat color; a photo on top of it, darkened by a flat black wash.
  function background(ctx, L, H, photo, f, pw) {
    ctx.fillStyle = L.bg; ctx.fillRect(0, 0, W, H);
    if (!photo) return;
    if (pw && pw < W) {
      // Landscape: the photo owns the left part and fades into a dark panel.
      ctx.fillStyle = '#0d0f12'; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw, H); ctx.clip();
      drawPhoto(ctx, photo, f, H, pw);
      const tt = Math.max(0, Math.min(0.95, num(f.tint, 10) / 100));
      if (tt) { ctx.fillStyle = `rgba(0,0,0,${tt})`; ctx.fillRect(0, 0, pw, H); }
      const fade = ctx.createLinearGradient(pw - 260, 0, pw, 0);
      fade.addColorStop(0, 'rgba(13,15,18,0)'); fade.addColorStop(1, 'rgba(13,15,18,1)');
      ctx.fillStyle = fade; ctx.fillRect(pw - 260, 0, 260, H);
      ctx.restore();
      return;
    }
    drawPhoto(ctx, photo, f, H);
    const t = Math.max(0, Math.min(0.95, num(f.tint, 35) / 100));
    if (t) { ctx.fillStyle = `rgba(0,0,0,${t})`; ctx.fillRect(0, 0, W, H); }
    // Soft shadow that builds up from the bottom (under the numbers) and a
    // lighter one from the top (under the logo), clear in between.
    const sh = Math.max(0, Math.min(1, num(f.shade, 70) / 100));
    if (sh) {
      const gb = ctx.createLinearGradient(0, H, 0, H * 0.35);
      for (let i = 0; i <= 8; i++) { const u = i / 8; gb.addColorStop(u, `rgba(0,0,0,${(0.92 * sh * (1 - u * u * (3 - 2 * u))).toFixed(3)})`); }
      ctx.fillStyle = gb; ctx.fillRect(0, H * 0.35, W, H * 0.65);
      const gt = ctx.createLinearGradient(0, 0, 0, H * 0.28);
      for (let i = 0; i <= 8; i++) { const u = i / 8; gt.addColorStop(u, `rgba(0,0,0,${(0.6 * sh * (1 - u * u * (3 - 2 * u))).toFixed(3)})`); }
      ctx.fillStyle = gt; ctx.fillRect(0, 0, W, H * 0.28);
    }
  }

  // Top-left block: wordmark, the category between two thin lines, and
  // the date. Returns the y under it.
  const LX = M + 2; // the shared left edge for everything left-aligned
  function brandBlock(ctx, L, g, wordmark) {
    const f = g.f, cx = M + 140, wmW = 280;
    let y = M + 16;
    shadow(ctx, true, 3);
    if (wordmark) { const h = wmW * wordmark.naturalHeight / wordmark.naturalWidth; ctx.drawImage(wordmark, cx - wmW / 2, y, wmW, h); y += h; }
    else { setFont(ctx, 800, 48, FONT.head, true); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.fillText('BYTHERIM', cx, y + 44); y += 50; }
    if (!f.noLabel) {
      const label = L.name.toUpperCase();
      setFont(ctx, 800, 20, FONT.body, false, 5); ctx.fillStyle = INK; ctx.textAlign = 'center';
      const tw = ctx.measureText(label).width;
      ctx.fillText(label, cx + 2.5, y + 26);
      shadow(ctx, false);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(cx - wmW / 2, y + 18, (wmW - tw) / 2 - 12, 2);
      ctx.fillRect(cx + tw / 2 + 12, y + 18, (wmW - tw) / 2 - 12, 2);
      shadow(ctx, true, 3);
      y += 34;
    }
    const date = f.note === undefined ? prettyDate(new Date()) : f.note;
    if (date) { setFont(ctx, 700, 32, FONT.body, false, -1); ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.fillText(fit(ctx, date, 560), LX, y + 56); y += 66; }
    shadow(ctx, false); ctx.textAlign = 'left';
    return y;
  }

  function footer(ctx, L, H) {
    const b = H - (M - 64) - 50;
    shadow(ctx, true, 2);
    setFont(ctx, 800, 22, FONT.body, false, -0.5); ctx.fillStyle = INK;
    ctx.fillText(L.foot, LX, b);
    setFont(ctx, 600, 22, FONT.body, false, -0.3); ctx.textAlign = 'right';
    ctx.fillText('@bytherimhoops', W - M - 2, b); ctx.textAlign = 'left';
    shadow(ctx, false);
    return b - 40; // content stops here
  }

  // Title for list graphics: a small line in the accent color over a big
  // italic title, both left-aligned.
  function listTitle(ctx, L, f, y) {
    const x = LX;
    shadow(ctx, true, 4);
    if (f.kicker) { setFont(ctx, 800, 34, FONT.body, false, -1); ctx.fillStyle = L.a; ctx.fillText(fit(ctx, f.kicker, W - M * 2), x, y + 70); y += 70; }
    if (f.title) {
      const t = sized(ctx, f.title, 88, 50, W - M * 2, s => setFont(ctx, 800, s, FONT.head, true, -1));
      ctx.fillStyle = INK; ctx.fillText(t.text, x, y + t.size * 0.95 + 8); y += t.size + 14;
    }
    shadow(ctx, false);
    return y + 26;
  }

  // ------------------------------------------------------------ templates
  // Statline: matchup and result up top, the name low, then the numbers
  // big across the bottom with labels and the shooting line.
  async function statline(ctx, L, g, H, top, bottom, im) {
    const f = g.f;
    const oppLogo = f.opp ? await loadImg(logoSrc(g.look, f.opp)) : null;
    // Matchup ("vs ORL" + logo) and result ("L 122-118").
    let y = top + 70;
    shadow(ctx, true, 4);
    if (f.opp) {
      const text = `${f.where || 'vs'} ${f.opp}`;
      const t = sized(ctx, text, 50, 30, 560, s => setFont(ctx, 800, s, FONT.body, false, -3));
      ctx.fillStyle = INK; ctx.fillText(t.text, LX, y + t.size * 0.8);
      if (oppLogo) { shadow(ctx, false); logoFit(ctx, oppLogo, LX + ctx.measureText(t.text).width + 66, y + t.size * 0.45, 104); shadow(ctx, true, 4); }
      y += t.size + 22;
    }
    if (f.result || f.score) {
      setFont(ctx, 700, 50, FONT.body, false, -1.5);
      let x = LX;
      if (f.result) { ctx.fillStyle = /^w/i.test(f.result) ? '#22c55e' : /^l/i.test(f.result) ? '#ef4444' : INK; ctx.fillText(f.result, x, y + 42); x += ctx.measureText(f.result).width + 24; }
      if (f.score) { ctx.fillStyle = INK; ctx.fillText(f.score, x, y + 42); }
    }
    shadow(ctx, false);

    // Bottom up: shooting line, labels, numbers, sub line, name.
    const stats = (f.stats || []).filter(s => s && (s.value || s.label)).slice(0, 5);
    const k = H < 1200 ? 0.82 : 1;
    let yb = bottom;
    if (f.shooting) {
      shadow(ctx, true, 3); setFont(ctx, 500, 32 * k, FONT.body, false, -0.5); ctx.fillStyle = 'rgba(255,255,255,0.86)'; ctx.textAlign = 'center';
      ctx.fillText(fit(ctx, f.shooting, W - M * 2), W / 2, yb - 4); ctx.textAlign = 'left'; shadow(ctx, false);
      yb -= 84 * k;
    }
    if (stats.length) {
      const x0 = M + 30, x1 = W - M - 20, cw = (x1 - x0) / stats.length;
      const labelY = yb - 8, numY = labelY - 58 * k;
      // One size for every number: the largest that lets each fit its column.
      let ns = Math.min(150 * k, stats.length > 4 ? 130 * k : 150 * k);
      for (; ns > 60; ns -= 4) { setFont(ctx, 800, ns, FONT.head, false, -ns * 0.04); if (stats.every(s => ctx.measureText(String(s.value || '')).width <= cw - 8)) break; }
      stats.forEach((s, i) => {
        const cx = x0 + cw * (i + 0.5);
        ctx.textAlign = 'center';
        shadow(ctx, true, 6);
        setFont(ctx, 800, ns, FONT.head, false, -ns * 0.04); ctx.fillStyle = i === 0 ? L.a : INK;
        accentText(ctx, String(s.value || ''), cx, numY, ns, i === 0);
        shadow(ctx, true, 3);
        setFont(ctx, 500, 30 * k, FONT.body, false, 2); ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.fillText(fit(ctx, String(s.label || '').toUpperCase(), cw - 6), cx, labelY);
      });
      shadow(ctx, false); ctx.textAlign = 'left';
      yb = numY - ns * 0.8 - 30 * k;
    }
    const sub = [f.team, f.info].filter(Boolean).join(' • ');
    if (sub) {
      shadow(ctx, true, 3); setFont(ctx, 500, 28 * k, FONT.body, false, -0.3); ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.fillText(fit(ctx, sub, W - M * 2 - 60), LX, yb); shadow(ctx, false);
      yb -= 50 * k;
    }
    if (f.player) {
      shadow(ctx, true, 5);
      const n = sized(ctx, f.player, 84 * k, 46, W - M * 2 - 60, s => setFont(ctx, 800, s, FONT.head, true, -1));
      ctx.fillStyle = INK; ctx.fillText(n.text, LX, yb);
      shadow(ctx, false);
    }
  }

  // Weekly awards: one block per award (team logo, award in the accent
  // color, the winner big, his line under it).
  async function awards(ctx, L, g, H, top, bottom) {
    const f = g.f;
    const rows = (f.rows || []).filter(r => r && (r.player || r.award)).slice(0, 6);
    const logos = await Promise.all(rows.map(r => loadImg(logoSrc(g.look, r.team))));
    const y0 = listTitle(ctx, L, f, top);
    if (!rows.length) return;
    const rh = Math.min(200, (bottom - y0) / rows.length), k = Math.min(1, rh / 170);
    rows.forEach((r, i) => {
      const y = y0 + i * rh, x = LX;
      let tx = x;
      if (logos[i]) { shadow(ctx, false); logoFit(ctx, logos[i], x + 54 * k, y + rh * 0.46, 88 * k); tx = x + 128 * k; }
      shadow(ctx, true, 3);
      setFont(ctx, 800, 30 * k, FONT.head, true, 0.5); ctx.fillStyle = L.a;
      ctx.fillText(fit(ctx, String(r.award || '').toUpperCase(), W - M - tx), tx, y + rh * 0.24);
      shadow(ctx, true, 4);
      const n = sized(ctx, r.player || '', 64 * k, 30, W - M - tx - 10, s => setFont(ctx, 800, s, FONT.head, true, -1));
      ctx.fillStyle = INK; ctx.fillText(n.text, tx, y + rh * 0.24 + n.size * 0.98);
      if (r.detail) {
        shadow(ctx, true, 2); setFont(ctx, 700, 28 * k, FONT.body, false, -1);
        ctx.fillText(fit(ctx, r.detail, W - M - tx), tx, y + rh * 0.24 + n.size * 0.98 + 40 * k);
      }
      shadow(ctx, false);
    });
  }

  // Top performances: ranked rows (number, logo, name and line, the big
  // number on the right with its label).
  async function leaders(ctx, L, g, H, top, bottom) {
    const f = g.f;
    const rows = (f.rows || []).filter(r => r && r.player).slice(0, 10);
    const logos = await Promise.all(rows.map(r => loadImg(logoSrc(g.look, r.team))));
    const y0 = listTitle(ctx, L, f, top);
    if (!rows.length) return;
    const rh = Math.min(170, (bottom - y0) / rows.length), k = Math.min(1, rh / 150);
    rows.forEach((r, i) => {
      const y = y0 + i * rh, mid = y + rh / 2, x = LX;
      if (i) { ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x, y, W - M - 10 - x, 2); }
      shadow(ctx, true, 5);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      setFont(ctx, 800, 76 * k, FONT.head, false, -2); ctx.fillStyle = i === 0 ? L.a : INK;
      accentText(ctx, String(i + 1), x + 34 * k, mid + 4 * k, 76 * k, i === 0);
      shadow(ctx, false);
      let tx = x + 84 * k;
      if (logos[i]) { logoFit(ctx, logos[i], tx + 46 * k, mid, 76 * k); tx += 110 * k; }
      // Big number on the right.
      let right = W - M - 10;
      if (r.value) {
        shadow(ctx, true, 5); ctx.textAlign = 'right';
        setFont(ctx, 800, 84 * k, FONT.head, false, -3); ctx.fillStyle = i === 0 ? L.a : INK;
        const vw = ctx.measureText(r.value).width;
        accentText(ctx, String(r.value), right, mid - (f.valueLabel ? 12 * k : 0), 84 * k, i === 0);
        if (f.valueLabel) { shadow(ctx, true, 2); setFont(ctx, 800, 24 * k, FONT.head, true, 0); ctx.fillStyle = INK; ctx.fillText(String(f.valueLabel).toUpperCase(), right, mid + 40 * k); }
        right -= Math.max(vw, 60) + 30;
      }
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      shadow(ctx, true, 4);
      const n = sized(ctx, r.player, 54 * k, 26, right - tx, s => setFont(ctx, 800, s, FONT.head, true, -1));
      ctx.fillStyle = INK; ctx.fillText(n.text, tx, mid + (r.detail || r.team ? -2 : n.size * 0.35));
      const sub = [r.team, r.detail].filter(Boolean).join(' • ');
      if (sub) { shadow(ctx, true, 2); setFont(ctx, 700, 26 * k, FONT.body, false, -1); ctx.fillText(fit(ctx, sub, right - tx), tx, mid + 36 * k); }
      shadow(ctx, false);
    });
  }


  // ------------------------------------------------------------ video overlay
  // A transparent 1080x1920 graphic to lay over a TikTok / Reel. Everything
  // sits inside the app's safe area: clear of the top bar, the caption
  // block at the bottom (about 520 px) and the buttons down the right (150).
  const SAFE = { left: 48, right: 150, top: 230, bottom: 520 };
  function rrect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  async function overlay(ctx, L, g, H, photo) {
    const f = g.f, X = SAFE.left, CW = W - SAFE.left - SAFE.right, pad = 38, inner = CW - pad * 2, bar = 12;
    const [oppLogo, teamLogo] = await Promise.all([f.opp ? loadImg(logoSrc(g.look, f.opp)) : null, f.team ? loadImg(logoSrc(g.look, f.team)) : null]);
    const stats = (f.stats || []).filter(s => s && (s.value || s.label)).slice(0, 4);
    const big = f.layout === 'big';
    const sub = [f.team, f.info].filter(Boolean).join(' • ');
    const resColor = /^w/i.test(f.result || '') ? '#22c55e' : /^l/i.test(f.result || '') ? '#ef4444' : INK;
    const hasGame = !!(f.opp || f.score || f.result);
    const logoW = teamLogo ? 110 : 0;
    // ---- measure
    let cardH;
    const headH = big ? 0 : (photo ? 132 : 108);
    if (big) cardH = bar + pad + 250 + pad;
    else cardH = bar + pad + headH + (stats.length ? 30 + 160 : 0) + (hasGame ? 22 + 44 : 0) + (f.shooting ? (hasGame ? 8 : 22) + 38 : 0) + pad;
    const anchor = f.pos || 'low';
    const top = anchor === 'top' ? SAFE.top : anchor === 'mid' ? Math.round((H - cardH) / 2 - 60) : H - SAFE.bottom - cardH;
    // ---- card
    ctx.save();
    ctx.globalAlpha = Math.max(0.3, Math.min(1, num(f.opacity, 96) / 100));
    ctx.fillStyle = L.bg; rrect(ctx, X, top, CW, cardH, 34); ctx.fill();
    ctx.restore();
    ctx.save(); rrect(ctx, X, top, CW, cardH, 34); ctx.clip(); ctx.fillStyle = L.a; ctx.fillRect(X, top, CW, bar); ctx.restore();
    const x0 = X + pad, right = X + CW - pad;
    let y = top + bar + pad;
    ctx.textAlign = 'left';
    const stat = (v, i) => String(v || '');
    if (!big) {
      // header: headshot, name, team line, team logo
      let nx = x0;
      if (photo) {
        ctx.save(); rrect(ctx, x0, y, 132, 132, 22); ctx.clip();
        const s = Math.max(132 / photo.naturalWidth, 132 / photo.naturalHeight);
        ctx.drawImage(photo, x0 - (photo.naturalWidth * s - 132) * 0.5, y - (photo.naturalHeight * s - 132) * 0.12, photo.naturalWidth * s, photo.naturalHeight * s);
        ctx.restore(); nx = x0 + 132 + 26;
      }
      const maxN = right - nx - (logoW ? logoW + 12 : 0);
      const off = (headH - 108) / 2;
      if (f.player) {
        shadow(ctx, true, 3);
        const n = sized(ctx, f.player, 68, 34, maxN, s => setFont(ctx, 800, s, FONT.head, true, -1));
        ctx.fillStyle = INK; ctx.fillText(n.text, nx, y + off + 66);
      }
      if (sub) { shadow(ctx, true, 2); setFont(ctx, 700, 30, FONT.body, false, -1); ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fillText(fit(ctx, sub, maxN), nx, y + off + 106); }
      shadow(ctx, false);
      if (teamLogo) logoFit(ctx, teamLogo, right - logoW / 2, y + headH / 2, 92);
      y += headH;
      if (stats.length) {
        y += 30;
        const cw = inner / stats.length;
        let ns = 108;
        for (; ns > 50; ns -= 4) { setFont(ctx, 800, ns, FONT.head, false, -ns * 0.04); if (stats.every(s => ctx.measureText(stat(s.value)).width <= cw - 10)) break; }
        shadow(ctx, true, 4); ctx.textAlign = 'center';
        stats.forEach((s, i) => {
          const cx = x0 + cw * (i + 0.5);
          setFont(ctx, 800, ns, FONT.head, false, -ns * 0.04); ctx.fillStyle = i === 0 ? L.a : INK;
          accentText(ctx, stat(s.value), cx, y + 104, ns, i === 0);
          setFont(ctx, 800, 30, FONT.head, true, 0); ctx.fillStyle = INK;
          ctx.fillText(fit(ctx, String(s.label || '').toUpperCase(), cw - 8), cx, y + 148);
        });
        ctx.textAlign = 'left'; shadow(ctx, false);
        y += 160;
      }
    } else {
      // big number on the left, the name and context on the right
      const s0 = stats[0];
      const bw = 330;
      if (s0) {
        shadow(ctx, true, 5); ctx.textAlign = 'center';
        let ns = 230;
        for (; ns > 70; ns -= 4) { setFont(ctx, 800, ns, FONT.head, false, -ns * 0.05); if (ctx.measureText(stat(s0.value)).width <= bw - 10) break; }
        ctx.fillStyle = L.a; accentText(ctx, stat(s0.value), x0 + bw / 2, y + 168, ns, true);
        shadow(ctx, true, 3); setFont(ctx, 800, 44, FONT.head, true, 1); ctx.fillStyle = INK;
        ctx.fillText(fit(ctx, String(s0.label || '').toUpperCase(), bw), x0 + bw / 2, y + 226);
        ctx.textAlign = 'left'; shadow(ctx, false);
      }
      const tx = s0 ? x0 + bw + 30 : x0, maxT = right - tx - (logoW ? logoW + 10 : 0);
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; if (s0) ctx.fillRect(x0 + bw + 8, y + 10, 3, 220);
      shadow(ctx, true, 3);
      if (f.player) { const n = sized(ctx, f.player, 62, 30, maxT, s => setFont(ctx, 800, s, FONT.head, true, -1)); ctx.fillStyle = INK; ctx.fillText(n.text, tx, y + 62); }
      if (sub) { setFont(ctx, 700, 28, FONT.body, false, -1); ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fillText(fit(ctx, sub, maxT), tx, y + 104); }
      const more = stats.slice(1).map(s => `${stat(s.value)} ${String(s.label || '').toUpperCase()}`.trim()).join(' • ');
      if (more) { setFont(ctx, 800, 34, FONT.body, false, -1); ctx.fillStyle = INK; ctx.fillText(fit(ctx, more, right - tx), tx, y + 158); }
      if (hasGame) {
        let gx = tx; setFont(ctx, 800, 32, FONT.body, false, -1.2);
        if (f.result) { ctx.fillStyle = resColor; ctx.fillText(f.result, gx, y + 218); gx += ctx.measureText(f.result).width + 12; }
        ctx.fillStyle = INK;
        const line = [f.score, f.opp ? `${f.where || 'vs'} ${f.opp}` : ''].filter(Boolean).join('  ');
        ctx.fillText(fit(ctx, line, right - gx), gx, y + 218);
      }
      shadow(ctx, false);
      if (teamLogo) logoFit(ctx, teamLogo, right - logoW / 2, y + 44, 84);
    }
    if (!big) {
      shadow(ctx, true, 2);
      if (hasGame) {
        y += 22; let gx = x0; setFont(ctx, 800, 40, FONT.body, false, -1.5);
        if (f.result) { ctx.fillStyle = resColor; ctx.fillText(f.result, gx, y + 34); gx += ctx.measureText(f.result).width + 14; }
        ctx.fillStyle = INK;
        const line = [f.score, f.opp ? `${f.where || 'vs'} ${f.opp}` : ''].filter(Boolean).join('  ');
        const lw = fit(ctx, line, inner - (gx - x0) - (oppLogo ? 60 : 0));
        ctx.fillText(lw, gx, y + 34);
        if (oppLogo) { shadow(ctx, false); logoFit(ctx, oppLogo, gx + ctx.measureText(lw).width + 38, y + 22, 50); shadow(ctx, true, 2); }
        y += 44;
      }
      if (f.shooting) { y += hasGame ? 8 : 22; setFont(ctx, 700, 30, FONT.body, false, -1); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillText(fit(ctx, f.shooting, inner), x0, y + 28); }
    }
    shadow(ctx, false);
  }


  // ------------------------------------------------------------ cover
  // Cover art: the photo, the wordmark small at the top, and one huge
  // word along the bottom with a stacked shadow. Meant to read from a
  // grid thumbnail and make people swipe. Kept clear of the 3:4 grid crop.
  async function cover(ctx, L, g, H, top, bottom, im, wordmark) {
    const f = g.f, mx = Math.max(M, 76);
    if (wordmark) {
      const w = 300, h = w * wordmark.naturalHeight / wordmark.naturalWidth;
      shadow(ctx, true, 3); ctx.drawImage(wordmark, (W - w) / 2, M - 10, w, h); shadow(ctx, false);
    }
    const text = String(f.title || '').toUpperCase().replace(/\s+/g, ' ').trim();
    const swipe = f.swipe !== false;
    let yb = H - M - (swipe ? 84 : 22);   // baseline of the last line
    ctx.textAlign = 'center';
    if (text) {
      const maxW = W - mx * 2;
      const one = sized(ctx, text, 380, 40, maxW, s => setFont(ctx, 800, s, FONT.head, true, 0));
      let lines = [text], size = one.size;
      const words = text.split(' ');
      if (words.length > 1 && one.size < 190) {
        let best = null;
        for (let i = 1; i < words.length; i++) {
          const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
          const sa = sized(ctx, a, 380, 40, maxW, s => setFont(ctx, 800, s, FONT.head, true, 0)).size;
          const sb = sized(ctx, b, 380, 40, maxW, s => setFont(ctx, 800, s, FONT.head, true, 0)).size;
          const sz = Math.min(sa, sb);
          if (!best || sz > best.sz) best = { lines: [a, b], sz };
        }
        if (best && best.sz > one.size * 1.15) { lines = best.lines; size = best.sz; }
      }
      const lh = size * 0.9, depth = Math.max(10, size * 0.07);
      setFont(ctx, 800, size, FONT.head, true, -size * 0.01);
      lines.forEach((ln, i) => {
        const y = yb - (lines.length - 1 - i) * lh;
        shadow(ctx, false);
        ctx.fillStyle = 'rgba(8,10,24,0.8)';
        for (let d = depth; d >= 2; d -= 2) ctx.fillText(ln, W / 2 + d, y + d);
        ctx.fillStyle = INK; ctx.fillText(ln, W / 2, y);
      });
      yb -= (lines.length - 1) * lh + size * 0.78 + 34;
      if (f.sub) {
        shadow(ctx, true, 4);
        const t = sized(ctx, String(f.sub).toUpperCase(), 58, 30, maxW, s => setFont(ctx, 800, s, FONT.head, true, 1));
        ctx.fillStyle = L.a; accentText(ctx, t.text, W / 2, yb, t.size, true); shadow(ctx, false);
      }
    }
    if (swipe) {
      shadow(ctx, true, 3); setFont(ctx, 800, 26, FONT.body, false, 5); ctx.fillStyle = INK;
      ctx.fillText(fit(ctx, String(f.swipeText || 'SWIPE FOR THE STATS').toUpperCase() + '  →', W - mx * 2), W / 2, H - M - 14);
      shadow(ctx, false);
    }
    ctx.textAlign = 'left';
  }


  // ------------------------------------------------------------ reel / tiktok thumbnails
  // Covers for the four series, laid out on a 1080x1920 canvas. Profile
  // grids show the middle 3:4 of it (rows 240 to 1680), so everything that
  // matters stays between TOP and BOTTOM, and the 3:4 size is that middle.
  const TSAFE = { l: 76, top: 300, bottom: 1600 };
  const lum = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 0; const v = parseInt(m[1], 16); return (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; };
  function stackText(ctx, text, x, y, depth, color) {
    shadow(ctx, false); ctx.fillStyle = color;
    for (let d = depth; d >= 2; d -= 2) ctx.fillText(text, x + d, y + d);
  }
  // Rounded tag. y is the top; returns its width and height.
  function pillTag(ctx, text, x, y, fill, color, size = 30) {
    setFont(ctx, 800, size, FONT.body, false, 4);
    const tw = ctx.measureText(text).width, h = size + 30, w = tw + 60;
    shadow(ctx, false); ctx.fillStyle = fill; rrect(ctx, x, y, w, h, h / 2); ctx.fill();
    ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.fillText(text, x + 30, y + h / 2 + size * 0.36);
    return { w, h };
  }
  // Words split into lines to fit maxW, in the font already set. Words
  // wrapped in *asterisks* are marked to be highlighted.
  function wordsOf(text) {
    const out = []; let hi = false;
    String(text || '').split(/(\*)/).forEach(part => {
      if (part === '*') { hi = !hi; return; }
      part.split(/\s+/).filter(Boolean).forEach(w => out.push({ w, hi }));
    });
    return out;
  }
  function wrapWords(ctx, words, maxW) {
    const sp = ctx.measureText(' ').width, lines = [[]]; let cur = 0;
    words.forEach(wd => {
      const w = ctx.measureText(wd.w).width;
      if (cur && cur + sp + w > maxW) { lines.push([]); cur = 0; }
      lines[lines.length - 1].push(wd); cur += (cur ? sp : 0) + w;
    });
    return lines.filter(l => l.length);
  }
  function thumbMark(ctx, wordmark) {
    if (!wordmark) return TSAFE.top + 50;
    const w = 300, h = w * wordmark.naturalHeight / wordmark.naturalWidth;
    shadow(ctx, true, 3); ctx.drawImage(wordmark, (W - w) / 2, TSAFE.top - 10, w, h); shadow(ctx, false);
    return TSAFE.top - 10 + h;
  }

  async function thumb(ctx, L, g, H, im, wordmark) {
    const f = g.f, X = TSAFE.l, maxW = W - X * 2, series = f.series || 'perf';
    const onA = lum(L.a) > 0.62 ? '#16081a' : INK;
    const pill = (t, y, fill = L.a, col = onA) => pillTag(ctx, String(t).toUpperCase(), X, y, fill, col);
    ctx.textAlign = 'left';
    if (series === 'numbers') {
      // Top: a block of the category color with the term huge on it.
      const split = 980;
      ctx.fillStyle = L.a; ctx.fillRect(0, 0, W, split);
      ctx.fillStyle = 'rgba(0,0,0,0.0)';
      const my = thumbMark(ctx, wordmark);
      pillTag(ctx, String(f.kicker || 'Learning the numbers').toUpperCase(), X, my + 36, L.bg, INK);
      const term = String(f.term || '').toUpperCase().trim();
      if (term) {
        const t = sized(ctx, term, 400, 90, maxW - 20, s => setFont(ctx, 800, s, FONT.head, true, -s * 0.01));
        const by = Math.round((my + 36 + 90 + split) / 2 + t.size * 0.36);
        ctx.textAlign = 'center';
        stackText(ctx, t.text, W / 2, by, Math.max(10, t.size * 0.05), L.bg);
        ctx.fillStyle = INK; ctx.fillText(t.text, W / 2, by);
        ctx.textAlign = 'left';
      }
      let y = split + 80;
      if (f.explain) {
        shadow(ctx, true, 3); setFont(ctx, 800, 64, FONT.body, false, -2);
        const lines = wrapWords(ctx, wordsOf(f.explain), maxW).slice(0, 4), sp = ctx.measureText(' ').width;
        lines.forEach((ln, i) => {
          let x = X; ln.forEach(wd => { ctx.fillStyle = wd.hi ? L.a : INK; ctx.fillText(wd.w, x, y + 64 + i * 80); x += ctx.measureText(wd.w).width + sp; });
        });
        y += lines.length * 80 + 50;
      }
      shadow(ctx, false);
      if (f.formula) {
        setFont(ctx, 700, 34, FONT.body, false, -0.5);
        const w = Math.min(maxW, ctx.measureText(f.formula).width + 64), h = 82;
        ctx.strokeStyle = L.a; ctx.lineWidth = 4; rrect(ctx, X, y, w, h, h / 2); ctx.stroke();
        ctx.fillStyle = INK; ctx.fillText(fit(ctx, f.formula, w - 64), X + 32, y + h / 2 + 12);
      }
      return;
    }

    const my = thumbMark(ctx, wordmark);
    if (series === 'recap') {
      pill(f.kicker || 'Game recap', my + 36);
      const rows = [[f.teamA, f.scoreA], [f.teamB, f.scoreB]];
      const a = parseFloat(f.scoreA), b = parseFloat(f.scoreB);
      const logos = await Promise.all(rows.map(r => r[0] ? loadImg(logoSrc(g.look, r[0])) : null));
      const y0 = my + 36 + 90 + 50, rh = 290;
      rows.forEach((r, i) => {
        const cy = y0 + i * rh + rh / 2, win = !isNaN(a) && !isNaN(b) ? (i === 0 ? a >= b : b >= a) : true;
        if (i) { ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(X, y0 + i * rh, maxW, 2); }
        if (logos[i]) { shadow(ctx, false); logoFit(ctx, logos[i], X + 110, cy, 200); }
        shadow(ctx, true, 5);
        const right = W - X, sc = String(r[1] || '');
        setFont(ctx, 800, 250, FONT.head, false, -8); ctx.textAlign = 'right';
        ctx.globalAlpha = win ? 1 : 0.55; ctx.fillStyle = win ? INK : INK; ctx.fillText(sc, right, cy + 90);
        const sw = ctx.measureText(sc).width; ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
        const nx = X + 250, nm = sized(ctx, String(r[0] || '').toUpperCase(), 76, 36, right - sw - nx - 30, s => setFont(ctx, 800, s, FONT.head, true, -1));
        ctx.fillStyle = INK; ctx.fillText(nm.text, nx, cy + nm.size * 0.34);
        if (win && sc) { ctx.fillStyle = L.a; ctx.fillRect(nx, cy + nm.size * 0.34 + 16, 90, 8); }
      });
      let y = y0 + rh * 2 + 70;
      if (f.headline) {
        shadow(ctx, true, 4);
        let size = 100, lines;
        for (; size > 56; size -= 4) { setFont(ctx, 800, size, FONT.head, true, -1); lines = wrapWords(ctx, wordsOf(f.headline), maxW); if (lines.length <= 2) break; }
        lines.slice(0, 2).forEach((ln, i) => {
          let x = X; const sp = ctx.measureText(' ').width;
          ln.forEach(wd => { ctx.fillStyle = wd.hi ? L.a : INK; ctx.fillText(wd.w, x, y + size * 0.8 + i * size * 0.98); x += ctx.measureText(wd.w).width + sp; });
        });
        y += Math.min(2, lines.length) * size * 0.98 + 30;
      }
      if (f.context) { shadow(ctx, true, 3); setFont(ctx, 800, 42, FONT.body, false, -1); ctx.fillStyle = L.a; accentText(ctx, String(f.context).toUpperCase(), X, y + 44, 42, true); }
      shadow(ctx, false);
      return;
    }

    if (series === 'news') {
      const t = pill(f.kicker || 'Player news', my + 36);
      if (f.note) { shadow(ctx, true, 3); setFont(ctx, 700, 32, FONT.body, false, -0.5); ctx.fillStyle = INK; ctx.textAlign = 'right'; ctx.fillText(f.note, W - X, my + 36 + t.h / 2 + 11); ctx.textAlign = 'left'; shadow(ctx, false); }
      let yb = TSAFE.bottom - 20;
      const who = [f.player, f.team].filter(Boolean).join('  •  ').toUpperCase();
      if (who) {
        shadow(ctx, true, 3); ctx.fillStyle = L.a; ctx.fillRect(X, yb - 44, 10, 56);
        setFont(ctx, 800, 40, FONT.body, false, 2); ctx.fillStyle = INK; ctx.fillText(fit(ctx, who, maxW - 30), X + 30, yb);
        yb -= 110;
      }
      if (f.headline) {
        shadow(ctx, false);
        let size = 140, lines;
        for (; size > 60; size -= 4) { setFont(ctx, 800, size, FONT.head, true, -size * 0.02); lines = wrapWords(ctx, wordsOf(String(f.headline).toUpperCase()), maxW); if (lines.length <= 4 && lines.every(l => ctx.measureText(l.map(x => x.w).join(' ')).width <= maxW)) break; }
        const lh = size * 0.94, n = Math.min(4, lines.length), depth = Math.max(8, size * 0.06);
        lines.slice(0, 4).forEach((ln, i) => {
          const y = yb - (n - 1 - i) * lh, text = ln.map(x => x.w).join(' ');
          let x = X; const sp = ctx.measureText(' ').width;
          ln.forEach(wd => {
            stackText(ctx, wd.w, x, y, depth, 'rgba(8,10,24,0.8)');
            ctx.fillStyle = wd.hi ? L.a : INK; ctx.fillText(wd.w, x, y);
            x += ctx.measureText(wd.w).width + sp;
          });
        });
      }
      return;
    }

    // Standout performance
    pill(f.kicker || 'Standout performance', my + 36);
    let yb = TSAFE.bottom - 30;
    const game = [f.result, f.score].filter(Boolean).join(' ');
    const opp = f.opp ? `${f.where || 'vs'} ${f.opp}` : '';
    if (game || opp) {
      shadow(ctx, true, 3); let x = X; setFont(ctx, 800, 48, FONT.body, false, -1.5);
      if (f.result) { ctx.fillStyle = /^w/i.test(f.result) ? '#22c55e' : /^l/i.test(f.result) ? '#ef4444' : INK; ctx.fillText(f.result, x, yb); x += ctx.measureText(f.result + ' ').width; }
      ctx.fillStyle = INK; ctx.fillText(fit(ctx, [f.score, opp].filter(Boolean).join('   '), W - X - x), x, yb);
      yb -= 84;
    }
    if (f.player) {
      shadow(ctx, true, 5);
      const n = sized(ctx, f.player, 130, 56, maxW, s => setFont(ctx, 800, s, FONT.head, true, -1));
      ctx.fillStyle = INK; ctx.fillText(n.text, X, yb);
      yb -= n.size * 0.82 + 30;
    }
    if (f.line) {
      shadow(ctx, true, 3); setFont(ctx, 800, 46, FONT.body, false, -1); ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillText(fit(ctx, f.line, maxW), X, yb); yb -= 46 * 0.9 + 50;
    }
    if (f.value) {
      const label = String(f.label || '').toUpperCase();
      setFont(ctx, 800, 150, FONT.head, true, 0);
      const lw = label ? ctx.measureText(label).width + 28 : 0;
      const v = sized(ctx, String(f.value), 560, 160, maxW - lw, s => setFont(ctx, 800, s, FONT.head, false, -s * 0.04));
      const vw = ctx.measureText(v.text).width;
      stackText(ctx, v.text, X, yb, Math.max(10, v.size * 0.04), 'rgba(8,10,24,0.8)');
      ctx.fillStyle = L.a; accentText(ctx, v.text, X, yb, v.size, true);
      if (label) { setFont(ctx, 800, 150, FONT.head, true, 0); shadow(ctx, true, 5); ctx.fillStyle = INK; ctx.fillText(label, X + vw + 28, yb); }
    }
    shadow(ctx, false);
  }


  // ------------------------------------------------------------ screenshot
  // A photo, the wordmark, and a screenshot (a Real App stat line, say)
  // laid over it. The screenshot is the person's own image, drawn as it is.
  async function screenshot(ctx, L, g, H, wordmark, shot) {
    const f = g.f;
    if (wordmark) {
      const w = 300, h = w * wordmark.naturalHeight / wordmark.naturalWidth;
      shadow(ctx, true, 3); ctx.drawImage(wordmark, (W - w) / 2, 52, w, h); shadow(ctx, false);
    }
    const sw = W * Math.max(30, Math.min(100, num(f.shotSize, 78))) / 100, X = (W - sw) / 2;
    if (!shot) {
      const h = sw * 0.6, y = H - H * num(f.shotY, 7) / 100 - h;
      ctx.save(); ctx.setLineDash([16, 12]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.55)'; rrect(ctx, X, y, sw, h, 8); ctx.stroke(); ctx.restore();
      setFont(ctx, 600, 34, FONT.body, false, 0); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.textAlign = 'center';
      ctx.fillText('Paste or upload your screenshot', W / 2, y + h / 2 + 10); ctx.textAlign = 'left';
      return;
    }
    const sh = sw * shot.naturalHeight / shot.naturalWidth, y = H - H * num(f.shotY, 7) / 100 - sh, r = num(f.shotR, 0);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#111'; rrect(ctx, X, y, sw, sh, r); ctx.fill();
    ctx.restore();
    ctx.save(); rrect(ctx, X, y, sw, sh, r); ctx.clip();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(shot, X, y, sw, sh);
    ctx.restore();
  }

  // ------------------------------------------------------------ post
  // A tweet laid over the photo like a screenshot would be, but drawn crisp
  // from the post's text, with "via @handle / X" under it.
  function wrapPlain(ctx, text, maxW) {
    const out = [];
    String(text || '').split(/\n/).forEach(par => {
      const words = par.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); return; }
      let line = '';
      words.forEach(w => {
        const t = line ? line + ' ' + w : w;
        if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }
  const clean = t => String(t || '').replace(/\s*https?:\/\/t\.co\/\S+/g, '').trim();
  async function post(ctx, L, g, H, wordmark, avatar, media) {
    const f = g.f, light = f.theme === 'light';
    const C = light ? { card: '#ffffff', ink: '#0f1419', mute: '#536471', line: 'rgba(15,20,25,0.12)' } : { card: '#16181c', ink: '#e7e9ea', mute: '#71767b', line: 'rgba(255,255,255,0.12)' };
    if (wordmark) {
      const w = 300, h = w * wordmark.naturalHeight / wordmark.naturalWidth;
      shadow(ctx, true, 3); ctx.drawImage(wordmark, (W - w) / 2, 52, w, h); shadow(ctx, false);
    }
    // Size scales the whole card (text, photo, credit) about its bottom edge;
    // past the frame's width the card stops widening and the text wraps more.
    const k = Math.max(0.4, Math.min(1.6, num(f.cardS, 100) / 100));
    const CW = Math.min(W * Math.max(50, Math.min(100, num(f.cardW, 86))) / 100, W * 0.96 / k), X = (W - CW) / 2, PAD = 44, IW = CW - PAD * 2;
    const handle = String(f.handle || '').replace(/^@/, '');
    const via = handle ? `via @${handle} / X` : 'via X';
    const bottom = H - H * num(f.cardY, 7) / 100 - 56, maxH = (bottom - 190) / k;
    ctx.save(); ctx.translate(W / 2, bottom); ctx.scale(k, k); ctx.translate(-W / 2, -bottom);
    const text = clean(f.text), useMedia = media && !f.noImage;
    const mh = useMedia ? Math.min(IW * 0.62, IW * media.naturalHeight / media.naturalWidth) : 0;
    let size = 54, lines, lh, ch;
    for (; size >= 28; size -= 2) {
      setFont(ctx, 500, size, FONT.body, false, -0.3);
      lines = wrapPlain(ctx, text, IW); lh = size * 1.32;
      ch = PAD + 96 + 26 + lines.length * lh + (useMedia ? 26 + mh : 0) + 30 + 34 + PAD - 10;
      if (ch <= maxH) break;
    }
    const y0 = bottom - ch;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 10;
    ctx.fillStyle = C.card; rrect(ctx, X, y0, CW, ch, 36); ctx.fill();
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    // Header: avatar, name (with the check), handle.
    const AR = 42, ax = X + PAD + AR, ay = y0 + PAD + AR;
    ctx.save(); ctx.beginPath(); ctx.arc(ax, ay, AR, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = light ? '#e1e8ed' : '#2f3336'; ctx.fillRect(ax - AR, ay - AR, AR * 2, AR * 2);
    if (avatar) ctx.drawImage(avatar, ax - AR, ay - AR, AR * 2, AR * 2);
    else { setFont(ctx, 700, 36, FONT.body, false, 0); ctx.fillStyle = C.mute; ctx.textAlign = 'center'; ctx.fillText((String(f.name || handle || '?')[0] || '?').toUpperCase(), ax, ay + 13); }
    ctx.restore(); ctx.textAlign = 'left';
    const tx = ax + AR + 22, tw = X + CW - PAD - tx;
    const nm = sized(ctx, f.name || handle, 38, 26, tw - (f.verified ? 40 : 0), z => setFont(ctx, 700, z, FONT.body, false, -0.4));
    ctx.fillStyle = C.ink; ctx.fillText(nm.text, tx, ay - 6);
    if (f.verified) {
      const vx = tx + ctx.measureText(nm.text).width + 24, vy = ay - 17;
      ctx.fillStyle = '#1d9bf0'; ctx.beginPath(); ctx.arc(vx, vy, 15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(vx - 7, vy + 1); ctx.lineTo(vx - 2, vy + 6); ctx.lineTo(vx + 8, vy - 6); ctx.stroke();
    }
    setFont(ctx, 400, 30, FONT.body, false, 0); ctx.fillStyle = C.mute;
    ctx.fillText(fit(ctx, handle ? '@' + handle : '', tw), tx, ay + 32);
    // Body.
    let y = y0 + PAD + 96 + 26;
    setFont(ctx, 500, size, FONT.body, false, -0.3); ctx.fillStyle = C.ink;
    lines.forEach((l, i) => ctx.fillText(l, X + PAD, y + size + i * lh - size * 0.18));
    y += lines.length * lh;
    if (useMedia) {
      y += 26;
      ctx.save(); rrect(ctx, X + PAD, y, IW, mh, 22); ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      const sc = Math.max(IW / media.naturalWidth, mh / media.naturalHeight), iw = media.naturalWidth * sc, ih = media.naturalHeight * sc;
      ctx.drawImage(media, X + PAD + (IW - iw) / 2, y + (mh - ih) / 2, iw, ih);
      ctx.restore();
      ctx.strokeStyle = C.line; ctx.lineWidth = 2; rrect(ctx, X + PAD, y, IW, mh, 22); ctx.stroke();
      y += mh;
    }
    if (f.date) { setFont(ctx, 400, 28, FONT.body, false, 0); ctx.fillStyle = C.mute; ctx.fillText(fit(ctx, f.date, IW), X + PAD, y + 26 + 28); }
    // The credit, under the card.
    shadow(ctx, true, 3); setFont(ctx, 500, 30, FONT.body, false, 0.2); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.textAlign = 'center';
    ctx.fillText(via, W / 2, bottom + 52); ctx.textAlign = 'left'; shadow(ctx, false);
    ctx.restore();
  }

  // A color pulled up in brightness until it reads on a near-black card.
  function shadeHex(hex, m) {
    const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16);
    return 'rgb(' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.round(c * m)).join(',') + ')';
  }
  function lift(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return hex;
    let c = [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16));
    const lum = a => { const l = a.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
    for (let i = 0; i < 14 && lum(c) < 0.2; i++) c = c.map(v => Math.round(v + (255 - v) * 0.12));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  }

  // ------------------------------------------------------------ Torvik profile
  // A player profile built from numbers pasted off a Barttorvik player page.
  const BART_STATS = {
    g: ['G', 'GAMES'], min: ['MIN%', 'MIN%'], prpg: ['PRPG!', 'PRPG!'], bpm: ['BPM', 'BPM'], obpm: ['OBPM', 'OBPM'], dbpm: ['DBPM', 'DBPM'],
    ortg: ['ORtg', 'ORTG'], usg: ['USG%', 'USG%'], efg: ['eFG%', 'EFG%'], ts: ['TS%', 'TS%'], or: ['OR%', 'OREB%'], dr: ['DR%', 'DREB%'],
    ast: ['AST%', 'AST%'], to: ['TO%', 'TO%'], blk: ['BLK%', 'BLK%'], stl: ['STL%', 'STL%'], ftr: ['FTR', 'FTR'], tpr: ['3PR', '3P RATE'], fc: ['FC/40', 'FOULS/40'], fd: ['FD/40', 'DRAWN/40']
  };
  const seasonLabel = y => { const n = +y; return n > 1900 ? `${n - 1}-${String(n).slice(2)}` : String(y || ''); };
  const pctShow = v => { const n = parseFloat(v); return isNaN(n) ? '–' : (n < 1.5 ? (n * 100).toFixed(1) : String(v)) + '%'; };
  function bartData(f) {
    const ss = Array.isArray(f.seasons) ? f.seasons : [];
    const se = ss[Math.min(ss.length - 1, Math.max(0, f.yi === '' || f.yi == null ? ss.length - 1 : num(f.yi, ss.length - 1)))];
    if (!se) return null;
    const sp = se.splits[Math.min(se.splits.length - 1, Math.max(0, num(f.si, 0)))] || se.splits[0];
    return sp ? { yr: se.yr, label: sp.label, v: sp.v } : null;
  }
  // The play-by-play tables, as rows of columns to draw. Empty columns (0-0) are left out.
  function pbpCells(f) {
    const p = f.pbp, on = ['types', 'sits'].includes(f.pbpOn) ? f.pbpOn : 'both';
    if (!p) return [];
    const out = [];
    const used = c => c && c.tot && !/^0-0$/.test(c.tot);
    if (on === 'types' || on === 'both') {
      const T = [['rim', 'AT THE RIM', 'AT RIM'], ['mid', 'OTHER 2-PT', 'OTHER 2'], ['three', '3-PT JUMPERS', '3-PT']];
      const cells = T.filter(([k]) => used(p.types && p.types[k])).map(([k, label, short]) => {
        const c = p.types[k];
        return { label, short, big: c.pct, l1: c.tot + ' FG', dk: k === 'rim' && used(p.types.dunk) ? p.types.dunk.tot : '', l2: c.share && c.share + ' of shots', l3: c.ast && c.ast + ' ast\'d' };
      });
      if (cells.length) out.push({ cells });
    }
    if (on === 'sits' || on === 'both') {
      const T = [['trans', 'TRANSITION', 'TRANS.'], ['half', 'HALF-COURT', 'HALF-CT'], ['second', '2ND CHANCE', '2ND CH.'], ['tov', 'OFF TURNOVER', 'OFF TO'], ['clutch', 'CLUTCH', 'CLUTCH']];
      const cells = T.filter(([k]) => used(p.sits && p.sits[k])).map(([k, label, short]) => {
        const c = p.sits[k];
        return { label, short, big: c.efg, l1: c.tot + ' FG · eFG%', l2: c.freq && c.freq + ' freq', l3: c.ast && c.ast + ' ast\'d' };
      });
      if (cells.length) out.push({ cells });
    }
    return out;
  }
  // NBA numbers from DataBallr: key (the label on the page, upper case) -> [name in the picker, caption on the card].
  const NBA_STATS = {
    'DPM': ['DPM', 'DPM'], 'O-DPM': ['O-DPM', 'O-DPM'], 'D-DPM': ['D-DPM', 'D-DPM'], 'RAPM': ['RAPM (3 yr)', 'RAPM'], 'ORAPM': ['ORAPM', 'O-RAPM'], 'DRAPM': ['DRAPM', 'D-RAPM'],
    'MIN': ['Minutes', 'MIN'], 'MPG': ['MPG', 'MPG'],
    'OTS': ['oTS', 'OFF. SHOOTING'], 'OTOV': ['oTOV', 'OFF. TURNOVERS'], 'OREB': ['oREB', 'OFF. REBOUNDING'], 'DTS': ['dTS', 'DEF. SHOOTING'], 'DTOV': ['dTOV', 'DEF. TURNOVERS'], 'DREB': ['dREB', 'DEF. REBOUNDING'],
    'RTS%': ['rTS%', 'REL. TS%'], 'ZTS%': ['zTS%', 'zTS%'], 'DIFFICULTY': ['Difficulty', 'DIFFICULTY'], 'TS%': ['TS%', 'TS%'], 'SHOTS': ['Shots', 'SHOTS'],
    '3PR': ['3PR', '3P RATE'], '3P%': ['3P%', '3P%'], 'FTR': ['FTR', 'FTR'], 'STOV%': ['sTOV%', 'sTOV%'], 'CTOV%': ['cTOV%', 'cTOV%'],
    'POTAST': ['Potential ast', 'POT. AST'], 'ASTEFG': ['AstEFG', 'AST EFG'], 'PASSTOV': ['Pass TOV', 'PASS TOV'], 'ONBALL': ['On-ball', 'ON-BALL'], 'PA/1M': ['PA/1M', 'PA/1M'], 'RIMAST': ['Rim ast', 'RIM AST'],
    'OREB%': ['OREB%', 'OREB%'], 'DRB%': ['DRB%', 'DREB%'], 'OWNMISS': ['Own miss', 'OWN MISS'], 'TEAMMISS': ['Team miss', 'TEAM MISS'], 'ORB': ['ORB', 'ORB'], 'LBALLS': ['Loose balls', 'LOOSE BALLS'],
    'DFGA': ['Defended FGA', 'DEF. FGA'], 'DIFF': ['Contest diff', 'DIFF%'], 'RIMDFGA': ['Rim DFGA', 'RIM DFGA'], 'RIMDIFF': ['Rim diff', 'RIM DIFF%'], 'FOUL%': ['Foul%', 'FOUL%'],
    'STL': ['STL', 'STL'], 'OFFD': ['Off. deflections', 'OFFD'], 'BLK': ['BLK', 'BLK'], 'STOP%': ['Stop%', 'STOP%'], 'RFTOV': ['rFTOV', 'rFTOV'], 'DEFL': ['Deflections', 'DEFL'], 'RECOV%': ['Recovery%', 'RECOV%'],
    'PTS': ['PTS', 'PTS'], 'ASTPTS': ['AST pts', 'AST PTS'], 'REB': ['REB', 'REB'], 'TOV': ['TOV', 'TOV'], 'STLCHG': ['STL + CHG', 'STL+CHG'], 'BLK/75': ['BLK (counting)', 'BLK'], 'DEFL/75': ['Deflections (counting)', 'DEFL'],
    'FTA': ['FTA', 'FTA'], 'RIM': ['Rim att.', 'RIM FGA'], 'SMR': ['Short mid att.', 'SHORT MID'], 'LMR': ['Long mid att.', 'LONG MID'], '3PA': ['3PA', '3PA'],
    'FT%': ['FT%', 'FT%'], 'RIM%': ['Rim%', 'RIM%'], 'SMR%': ['Short mid%', 'SHORT MID%'], 'LMR%': ['Long mid%', 'LONG MID%'],
    'NET RTG ONCOURT': ['Net rtg, on court', 'NET RTG'], 'NET RTG ON-OFF': ['Net rtg, on-off', 'NET ON-OFF'],
    'RORTG ONCOURT': ['Off rtg, on court', 'OFF RTG'], 'RORTG ON-OFF': ['Off rtg, on-off', 'OFF ON-OFF'], 'RDRTG ONCOURT': ['Def rtg, on court', 'DEF RTG'], 'RDRTG ON-OFF': ['Def rtg, on-off', 'DEF ON-OFF']
  };
  // The extra rows on the NBA splits card: playtypes, the six factors, and on/off.
  function nbaSplitRows(f) {
    const V = f.nbaV || {}, on = ['play', 'six', 'onoff', 'all'].includes(f.nbaSplits) ? f.nbaSplits : 'play';
    const out = [], g = k => (V[k] && V[k].v) || '';
    if ((on === 'play' || on === 'all') && (f.nbaPlay || []).length) {
      out.push({ h: 194, cells: f.nbaPlay.map(c => ({ label: c.k, short: c.k.slice(0, 5), big: c.rts, l1: c.freq + ' of plays', l2: 'rTS%' })) });
    }
    if (on === 'six' || on === 'all') {
      const six = ks => ({ h: 138, cells: ks.filter(k => g(k[0])).map(k => ({ label: k[1], short: k[2], big: g(k[0]), l1: '' })) });
      const o = six([['OTS', 'OFF. SHOOTING', 'oTS'], ['OTOV', 'OFF. TURNOVERS', 'oTOV'], ['OREB', 'OFF. REBOUNDING', 'oREB']]);
      const d = six([['DTS', 'DEF. SHOOTING', 'dTS'], ['DTOV', 'DEF. TURNOVERS', 'dTOV'], ['DREB', 'DEF. REBOUNDING', 'dREB']]);
      if (o.cells.length) out.push(o);
      if (d.cells.length) out.push(d);
    }
    if (on === 'onoff' || on === 'all') {
      const T = [['NET RTG', 'NET RATING', 'NET'], ['RORTG', 'OFF. RATING', 'OFF'], ['RDRTG', 'DEF. RATING', 'DEF']];
      const cells = T.filter(([k]) => g(k + ' ONCOURT')).map(([k, label, short]) => ({ label, short, big: g(k + ' ONCOURT'), l1: 'on court', l2: g(k + ' ON-OFF') && g(k + ' ON-OFF') + ' on-off' }));
      if (cells.length) out.push({ h: 194, cells });
    }
    return out;
  }
  const tprOf = v => {
    const att = x => { const m = /-(\d+)$/.exec(x && x.ma || ''); return m ? +m[1] : 0; };
    const t = att(v.p2) + att(v.p3);
    return t ? (att(v.p3) / t * 100).toFixed(1) : '';
  };
  const PBP_H0 = 222;
  async function bart(ctx, L, g, H, wordmark, logoImg) {
    const f = g.f, nba = f.src === 'nba', d = nba ? (f.nbaV && Object.keys(f.nbaV).length ? { yr: '', label: '', v: f.nbaV } : null) : bartData(f), land = W > H, A = lift(L.a), splits = f.mode === 'splits';
    const STAT = nba ? NBA_STATS : BART_STATS, bars = nba && !!f.bars;
    if (wordmark) {
      const w = land ? 180 : 300, h = w * wordmark.naturalHeight / wordmark.naturalWidth;
      shadow(ctx, true, 3); ctx.drawImage(wordmark, land ? 40 : (W - w) / 2, land ? 34 : 52, w, h); shadow(ctx, false);
    }
    const MUTE = 'rgba(255,255,255,0.58)', CW = land ? 640 : 960, PAD = 48, IW = CW - PAD * 2;
    const v = d ? d.v : {}, val = k => { if (nba) return v[k] ? v[k].v : '–'; const x = k === 'tpr' ? tprOf(v) : v[k]; return x === '' || x == null ? '–' : String(x); };
    const pctOf = k => (nba && v[k] && v[k].p != null ? +v[k].p : null);
    const bar = (cx, by, w, p) => { if (p == null) return; ctx.fillStyle = 'rgba(255,255,255,0.16)'; rrect(ctx, cx - w / 2, by, w, 6, 3); ctx.fill(); ctx.fillStyle = A; rrect(ctx, cx - w / 2, by, Math.max(6, w * p / 100), 6, 3); ctx.fill(); };
    const lay = ['full', 'compact', 'mini'].includes(f.layout) ? f.layout : 'compact';
    const head = splits ? [] : String((nba ? f.nbaHead : f.head) || (nba ? 'DPM,O-DPM,D-DPM,RAPM' : 'ortg,usg,ts,bpm')).split(',').filter(k => STAT[k] && (!nba || v[k])).slice(0, 4);
    const show = lay === 'full' && !splits ? String((nba ? f.nbaShow : f.show) == null ? '' : (nba ? f.nbaShow : f.show)).split(',').filter(k => STAT[k] && (!nba || v[k])) : [];
    const rows = Math.ceil(show.length / 4);
    const hasShoot = !splits && lay !== 'mini' && d && (nba ? (v['FT%'] || v['RIM%'] || v['3P%']) : (v.ft || v.p2 || v.p3));
    const pbpRows = splits ? (nba ? nbaSplitRows(f) : pbpCells(f)) : [];
    const HH = bars ? 168 : 150, GH = bars ? 118 : 104;
    pbpRows.forEach(r => { if (!r.h) r.h = PBP_H0; });
    const noSplits = splits && !pbpRows.length;
    const ch = PAD + 196 + (head.length ? HH : 0) + (rows ? rows * GH + 10 : 0) + (hasShoot ? 170 : 0) + pbpRows.reduce((a, r) => a + r.h, 0) + (noSplits ? 120 : 0) + 56;
    const S = Math.max(0.4, Math.min(1, num(f.cardS, 100) / 100));
    let k, X, top;
    ctx.save();
    if (land) {
      k = Math.min(S, (H - 64) / ch); const ax = W - 40, ay = H / 2;
      ctx.translate(ax, ay); ctx.scale(k, k); ctx.translate(-ax, -ay);
      X = ax - CW; top = ay - ch / 2;
    } else {
      k = Math.min(S, (H - 190 - 56) / ch); const ax = W / 2, ay = H - 56;
      ctx.translate(ax, ay); ctx.scale(k, k); ctx.translate(-ax, -ay);
      X = (W - CW) / 2; top = ay - ch;
    }
    const sty = ['panel', 'editorial'].includes(f.cstyle) ? f.cstyle : 'broadcast';
    ctx.save();
    if (sty === 'panel') {
      ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 10;
      ctx.fillStyle = '#14161a'; rrect(ctx, X, top, CW, ch, 36); ctx.fill();
    } else if (sty === 'broadcast') {
      // No box: the photo fades to black underneath the type, with a bar of the school's color.
      const gx = land ? X - 380 : 0, gy = land ? 0 : top - 380;
      const gr = land ? ctx.createLinearGradient(gx, 0, X + 40, 0) : ctx.createLinearGradient(0, gy, 0, top + 40);
      [[0, 0], [0.18, 0.05], [0.38, 0.2], [0.58, 0.45], [0.78, 0.74], [0.92, 0.9], [1, 0.94]].forEach(([o, a]) => gr.addColorStop(o, 'rgba(8,9,11,' + a + ')'));
      ctx.fillStyle = gr;
      if (land) ctx.fillRect(gx, -H, W * 2, H * 3);
      else ctx.fillRect(-W, gy, W * 3, H * 3);
      ctx.fillStyle = A; ctx.fillRect(X + PAD, top + PAD - 6, 120, 8);
    } else {
      // A slanted block of the school's color, and the name huge and faint behind the player.
      const dk = shadeHex(L.a, 0.38), ys = top - 70;
      ctx.fillStyle = dk;
      ctx.beginPath(); ctx.moveTo(-W, ys + 90); ctx.lineTo(W * 2, ys - 50); ctx.lineTo(W * 2, H * 2); ctx.lineTo(-W, H * 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = A; ctx.beginPath(); ctx.moveTo(-W, ys + 90); ctx.lineTo(W * 2, ys - 50); ctx.lineTo(W * 2, ys - 34); ctx.lineTo(-W, ys + 106); ctx.closePath(); ctx.fill();
      const ghost = String(f.name || '').split(' ').slice(-2).join(' ').toUpperCase().replace(/\s+(JR|SR|II|III|IV)\.?$/, '');
      if (ghost) {
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
        const gs = sized(ctx, ghost, 360, 120, W - 40, z => setFont(ctx, 700, z, FONT.head, false, -4));
        ctx.globalAlpha = 0.16; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(gs.text, W / 2, (land ? H * 0.32 : H * 0.34)); ctx.restore();
      }
    }
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    let y = top + PAD;
    const HW = logoImg ? IW - 150 : IW;
    if (logoImg) { shadow(ctx, false); ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.beginPath(); ctx.arc(X + CW - PAD - 66, y + 90, 66, 0, Math.PI * 2); ctx.fill(); logoFit(ctx, logoImg, X + CW - PAD - 66, y + 90, 96); }
    const nm = sized(ctx, String(f.name || 'Player Name'), 82, 40, HW, z => setFont(ctx, 700, z, FONT.head, false, -0.5));
    ctx.fillStyle = INK; ctx.fillText(nm.text, X + PAD, y + 76);
    const l2 = [f.team, f.conf && `(${f.conf})`].filter(Boolean).join(' ');
    setFont(ctx, 600, 32, FONT.body, false, -0.2); ctx.fillStyle = A; ctx.fillText(fit(ctx, l2, HW), X + PAD, y + 124);
    const l3 = [f.cls, [f.ht, f.wt && (/lbs/i.test(f.wt) ? f.wt : f.wt + ' lbs')].filter(Boolean).join(', '), f.role].filter(Boolean).join('  ·  ');
    setFont(ctx, 500, 28, FONT.body, false, 0); ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.fillText(fit(ctx, l3, HW), X + PAD, y + 166);
    y += 196;
    const rule = yy => { ctx.fillStyle = sty === 'panel' ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.2)'; ctx.fillRect(X + PAD, yy, IW, 2); };
    if (head.length) {
      rule(y);
      const cw = IW / head.length;
      const hz = Math.min(...head.map(key => sized(ctx, val(key), 88, 40, cw - 30, z => setFont(ctx, 700, z, FONT.head, false, -1)).size));
      head.forEach((key, i) => {
        const cx = X + PAD + i * cw + cw / 2;
        ctx.textAlign = 'center';
        setFont(ctx, 700, hz, FONT.head, false, -1);
        ctx.fillStyle = A; ctx.fillText(fit(ctx, val(key), cw - 30), cx, y + 94);
        setFont(ctx, 600, 25, FONT.body, false, 1.4); ctx.fillStyle = MUTE; ctx.fillText(fit(ctx, STAT[key][1], cw - 14), cx, y + 136);
        if (bars) bar(cx, y + 150, Math.min(150, cw - 40), pctOf(key));
        ctx.textAlign = 'left';
      });
      y += HH;
    }
    if (rows) {
      rule(y);
      // Rows come out even: 12 is 4+4+4, 9 is 3+3+3, 5 is 3+2, 10 is 4+3+3.
      const base = Math.floor(show.length / rows), extra = show.length % rows;
      const sizes = Array.from({ length: rows }, (_, r) => base + (r < extra ? 1 : 0));
      const cols = Math.max(...sizes), cw = IW / cols;
      const sz = Math.min(...show.map(key => sized(ctx, val(key), 54, 30, cw - 14, z => setFont(ctx, 600, z, FONT.head, false, -0.5)).size));
      show.forEach((key, i) => {
        let rw = 0, at = i; while (at >= sizes[rw]) { at -= sizes[rw]; rw++; }
        const cx = X + PAD + ((cols - sizes[rw]) * cw) / 2 + at * cw + cw / 2, cy = y + 16 + rw * GH;
        ctx.textAlign = 'center';
        setFont(ctx, 600, sz, FONT.head, false, -0.5);
        ctx.fillStyle = INK; ctx.fillText(fit(ctx, val(key), cw - 14), cx, cy + 56);
        setFont(ctx, 500, 22, FONT.body, false, 1.2); ctx.fillStyle = MUTE; ctx.fillText(fit(ctx, STAT[key][1], cw - 8), cx, cy + 86);
        if (bars) bar(cx, cy + 98, Math.min(110, cw - 40), pctOf(key));
        ctx.textAlign = 'left';
      });
      y += rows * GH + 10;
    }
    if (hasShoot) {
      rule(y);
      const gap = 20, tw = (IW - gap * 2) / 3;
      const tiles = nba ? [['FT', 'FT%', 'FTA', 'FTA'], ['RIM', 'RIM%', 'RIM', 'FGA'], ['3P', '3P%', '3PA', '3PA']].map(([lab, pk, ak, sfx]) => [lab, { pct: v[pk] ? v[pk].v : '', ma: v[ak] ? v[ak].v + (tw > 190 ? ' ' + sfx : '') : '' }])
        : [['FT', 'ft'], ['2P', 'p2'], ['3P', 'p3']].map(([lab, key]) => [lab, v[key] || {}]);
      const shown = e => nba ? (e.pct || '–') : pctShow(e.pct);
      const pz = Math.min(...tiles.map(([, e]) => sized(ctx, shown(e), 56, 36, tw - 40, z => setFont(ctx, 700, z, FONT.head, false, -0.5)).size));
      tiles.forEach(([lab, e], i) => {
        const tx = X + PAD + i * (tw + gap), ty = y + 24;
        if (sty === 'panel') { ctx.fillStyle = 'rgba(255,255,255,0.06)'; rrect(ctx, tx, ty, tw, 126, 20); ctx.fill(); }
        const mx = tx + tw / 2;
        ctx.textAlign = 'center';
        setFont(ctx, 600, 24, FONT.body, false, 1.2); ctx.fillStyle = MUTE; ctx.fillText(fit(ctx, [lab, e.ma].filter(Boolean).join('  '), tw - 16), mx, ty + 40);
        setFont(ctx, 700, pz, FONT.head, false, -0.5);
        ctx.fillStyle = INK; ctx.fillText(fit(ctx, shown(e), tw - 40), mx, ty + 98);
        ctx.textAlign = 'left';
      });
      y += 170;
    }
    // Play-by-play splits (shot types, game situations): a row of centered columns each.
    pbpRows.forEach(r => {
      rule(y);
      const cw = IW / r.cells.length, narrow = cw < 150;
      const bz = Math.min(...r.cells.map(c => sized(ctx, c.big, 52, 28, cw - 14, z => setFont(ctx, 700, z, FONT.head, false, -0.5)).size));
      r.cells.forEach((c, i) => {
        const cx = X + PAD + i * cw + cw / 2;
        ctx.textAlign = 'center';
        setFont(ctx, 600, 21, FONT.body, false, 1); ctx.fillStyle = MUTE; ctx.fillText(fit(ctx, narrow ? c.short : c.label, cw - 8), cx, y + 46);
        setFont(ctx, 700, bz, FONT.head, false, -0.5); ctx.fillStyle = INK; ctx.fillText(fit(ctx, c.big, cw - 14), cx, y + 106);
        setFont(ctx, 500, 22, FONT.body, false, 0); ctx.fillStyle = MUTE;
        (narrow ? [c.l1.replace(/ FG.*$/, '') + (c.dk ? ' (' + c.dk + ')' : ''), c.l2 && c.l2.replace(/ of shots$/, ' freq')] : [c.l1.replace(/ FG$/, cw < 230 ? '' : ' FG') + (c.dk ? ' (' + c.dk + (cw < 230 ? '' : ' dunks') + ')' : ''), c.l2, c.l3]).forEach((t, j) => { if (t) ctx.fillText(fit(ctx, t, cw - 8), cx, y + 140 + j * 28); });
        ctx.textAlign = 'left';
      });
      y += r.h;
    });
    if (noSplits) { rule(y); ctx.textAlign = 'center'; setFont(ctx, 500, 26, FONT.body, false, 0); ctx.fillStyle = MUTE; ctx.fillText((nba ? 'No impact numbers in that paste' : 'No play-by-play tables in that paste'), X + CW / 2, y + 70); ctx.textAlign = 'left'; y += 120; }
    // Footer: the credit, and which season and split these numbers are.
    const lab = d ? String(d.label || '').replace(/:$/, '').replace(/^top (\d+) quality games/i, 'Top $1 games').replace(/^conf\. games/i, 'Conf games') : '';
    const nbaTag = [f.nbaSeason, f.nbaUnit && 'PER ' + f.nbaUnit].filter(Boolean).join(' · ').toUpperCase();
    const tag = nba ? nbaTag : splits ? ('PLAY-BY-PLAY' + (f.pbp && f.pbp.yr ? ' · ' + seasonLabel(f.pbp.yr) : '')) : d ? `${seasonLabel(d.yr)}${lab && !/^season$/i.test(lab) ? ' · ' + lab : ''}`.toUpperCase() : '';
    setFont(ctx, 500, 22, FONT.body, false, 0.4); ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillText(nba ? 'Data: databallr.com' : 'Data: barttorvik.com', X + PAD, top + ch - 30);
    if (tag) { setFont(ctx, 600, 22, FONT.body, false, 1.2); ctx.fillStyle = MUTE; ctx.textAlign = 'right'; ctx.fillText(fit(ctx, tag, IW * 0.6), X + CW - PAD, top + ch - 30); ctx.textAlign = 'left'; }
    ctx.restore();
  }

  const TEMPLATES = { statline, awards, leaders, cover };

  // ------------------------------------------------------------ draw
  async function draw(canvas, g, opts = {}) {
    const L = lookFor(g);
    INK = L.text;
    // The video overlay is always 1080x1920. The Reel thumbnail is drawn on
    // that same canvas (LH tall); its 3:4 size is the middle of it, which is
    // the part a profile grid shows, so nothing is cropped or barred there.
    const key = g.tpl === 'overlay' ? '9x16' : g.tpl === 'thumb' ? (g.size === '3x4' ? '3x4' : '9x16') : g.size;
    const H = (SIZES[key] || SIZES['4x5']).h;
    const LH = g.tpl === 'thumb' ? SIZES['9x16'].h : H;
    const cropY = (LH - H) / 2;
    const scale = opts.scale || 1;
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return canvas;
    const f = g.f || {};
    const [wordmark, photo, shotImg, avatarImg, mediaImg] = await Promise.all([loadImg(opts.wordmark || 'assets/logo-header.png'), f.photo ? loadImg(f.photo) : null, f.shot ? loadImg(f.shot) : null, g.tpl === 'post' && f.avatar ? loadImg(String(f.avatar).replace('_normal.', '_400x400.')) : null, g.tpl === 'post' && f.image ? loadImg(f.image) : null, fontsReady()]);
    // How sharp the photo will be: pixels it has against pixels it must fill.
    if (photo && g.tpl !== 'overlay') { const z = Math.max(1, num(f.zoom, 100) / 100), need = Math.max(W / photo.naturalWidth, LH / photo.naturalHeight) * z; canvas.photoScale = need; canvas.photoPx = photo.naturalWidth; } else { canvas.photoScale = 0; }
    ctx.setTransform(scale, 0, 0, scale, 0, -cropY * scale);
    if (g.tpl === 'overlay') {
      // Transparent: only the card is drawn.
      await overlay(ctx, L, { ...g, f }, H, photo);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      return canvas;
    }
    // A frame is a solid border with a thin darker keyline inside it; the
    // content moves in so it keeps the same breathing room.
    const F = L.frame && g.tpl !== 'thumb' ? 38 : 0;
    M = 64 + F;
    if (F) { ctx.save(); ctx.beginPath(); ctx.rect(F, F, W - F * 2, H - F * 2); ctx.clip(); }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    background(ctx, L, LH, photo, f, g.tpl === 'bart' && W > LH ? Math.round(W * 0.62) : 0);
    if (g.tpl === 'thumb') await thumb(ctx, L, { ...g, f }, LH, photo, wordmark);
    else if (g.tpl === 'cover') await cover(ctx, L, { ...g, f }, H, 0, 0, photo, wordmark);
    else if (g.tpl === 'screenshot') await screenshot(ctx, L, { ...g, f }, H, wordmark, shotImg);
    else if (g.tpl === 'bart') await bart(ctx, L, { ...g, f }, H, wordmark, f.logo && f.team ? await loadImg(logoSrc(f.src === 'nba' ? 'nba' : 'ncaa', f.team)) : null);
    else if (g.tpl === 'post') await post(ctx, L, { ...g, f }, H, wordmark, avatarImg, mediaImg);
    else {
      const top = brandBlock(ctx, L, { ...g, f }, wordmark);
      const bottom = footer(ctx, L, H);
      await (TEMPLATES[g.tpl] || statline)(ctx, L, { ...g, f }, H, top, bottom);
    }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    if (F) {
      ctx.restore();
      ctx.fillStyle = L.frame;
      ctx.fillRect(0, 0, W, F); ctx.fillRect(0, H - F, W, F); ctx.fillRect(0, 0, F, H); ctx.fillRect(W - F, 0, F, H);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 3; ctx.strokeRect(F - 1.5, F - 1.5, W - F * 2 + 3, H - F * 2 + 3);
    }
    return canvas;
  }

  root.GraphicsDraw = { NBA_STATS, draw, SAFE, TSAFE, LOOKS, SIZES, SWATCHES, FRAMES, NBA_TEAMS, nbaTeam, logoSrc, prettyDate, W };
})(typeof window !== 'undefined' ? window : globalThis);
