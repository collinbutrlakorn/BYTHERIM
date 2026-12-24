// BYTHERIM Graphics: admin-only graphics maker (graphics.html).
// Pick a look (NBA, Draft or NCAA) and a template (statline, weekly
// awards, top performances), fill in the fields, and download a PNG to
// finish in Canva. Saved graphics are one document, graphics/library,
// which the database rules let only admins read or write.
(function (root) {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const slug = s => String(s || 'graphic').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'graphic';
  const clone = o => JSON.parse(JSON.stringify(o));

  const LOOKS = [['nba', 'NBA'], ['draft', 'Draft'], ['ncaa', 'NCAA']];
  // Five templates. Statline also comes as a transparent video overlay and
  // Cover as a fuller designed cover; those are one pick underneath.
  const TPLS = [['statline', 'Stat line'], ['screenshot', 'Screenshot'], ['awards', 'Weekly awards'], ['leaders', 'Top performances'], ['post', 'X post'], ['bart', 'Torvik profile'], ['cover', 'Cover']];
  const GROUPS = { statline: [['statline', 'Graphic'], ['overlay', 'Video overlay (transparent)']], cover: [['cover', 'Big word'], ['thumb', 'Designed cover']] };
  const groupOf = t => (t === 'overlay' ? 'statline' : t === 'thumb' ? 'cover' : t);
  const TPL_NAMES = { overlay: 'Video overlay', thumb: 'Designed cover' };
  const SIZE_KEYS = ['3x4', '4x5', '1x1', '9x16'];
  // Thumbnails (Cover, Reel thumbnail) start at 3:4, the shape both the
  // TikTok and Instagram profile grids show. The Reel thumbnail is only
  // ever 3:4 or the full 9:16.
  const THUMB_SIZES = ['3x4', '9x16'];
  // Only the Torvik profile has a landscape layout.
  const sizesFor = t => (t === 'thumb' ? THUMB_SIZES : t === 'bart' ? [...SIZE_KEYS, '16x9', '3x2'] : SIZE_KEYS);
  const isGrid = t => t === 'cover' || t === 'thumb' || t === 'screenshot' || t === 'post' || t === 'bart';
  const today = () => root.GraphicsDraw.prettyDate(new Date());
  const CLASS = { FR: 'Freshman', SO: 'Sophomore', JR: 'Junior', SR: 'Senior', INTL: 'International' };

  const AWARDS = {
    nba: ['Player of the Week', 'Rookie of the Week', 'Performance of the Week', 'Defender of the Week', 'Sixth Man of the Week'],
    draft: ['Prospect of the Week', 'Riser of the Week', 'Performance of the Week', 'Defender of the Week', 'Freshman of the Week'],
    ncaa: ['Player of the Week', 'Freshman of the Week', 'Performance of the Week', 'Defender of the Week', 'Upset of the Week']
  };
  const KICKER = { nba: '', draft: '', ncaa: '' };

  function defaults(look, tpl) {
    const k = KICKER[look] || '';
    if (tpl === 'awards') return {
      kicker: 'Week 1', title: 'Weekly Awards', note: today(),
      rows: AWARDS[look].map(award => ({ award, player: 'Player Name', team: '', detail: '00.0 PTS · 00.0 REB · 00.0 AST' }))
    };
    if (tpl === 'leaders') return {
      kicker: 'This week', title: 'Top Performances', note: today(), valueLabel: 'PTS',
      rows: Array.from({ length: 5 }, () => ({ player: 'Player Name', team: '', value: '00', detail: '00 REB · 00 AST' }))
    };
    if (tpl === 'thumb') return {
      series: 'perf', kicker: '', photo: '', tint: '35',
      player: 'Player Name', result: 'W', score: '00-00', where: 'vs', opp: 'Opponent', line: '', value: '00', label: 'PTS',
      term: 'TS%', explain: 'Why *scoring efficiency* beats points per game', formula: '',
      teamA: 'Team A', scoreA: '00', teamB: 'Team B', scoreB: '00', headline: 'What *happened* in the game', context: '',
      team: '', note: ''
    };
    if (tpl === 'bart') return { photo: '', tint: '10', shade: '40', layout: 'compact', cstyle: 'broadcast', mode: 'profile', logo: '', pbp: null, pbpOn: 'both', cardS: '100', name: '', team: '', conf: '', cls: '', ht: '', wt: '', role: '', town: '', rank: '', seasons: [], yi: '', si: '0', src: 'torvik', bars: '', nbaV: {}, nbaPlay: [], nbaSeason: '', nbaUnit: '', nbaHead: 'DPM,O-DPM,D-DPM,RAPM', nbaShow: 'RTS%,3PR,FTR,STOV%,DRB%,STL,BLK,DEFL', nbaSplits: 'play', head: 'ortg,usg,ts,bpm', show: 'min,prpg,obpm,dbpm,efg,ftr,or,dr,ast,to,stl,blk', msg: '' };
    if (tpl === 'post') return { photo: '', tint: '25', shade: '60', link: '', name: '', handle: '', verified: false, text: '', date: '', avatar: '', image: '', noImage: false, theme: 'dark', cardS: '100', cardW: '86', cardY: '7', msg: '' };
    if (tpl === 'screenshot') return { photo: '', tint: '20', shade: '60', shotSize: '78', shotY: '7', shotR: '0', player: '' };
    if (tpl === 'cover') return { title: 'BEAST', sub: '', swipe: true, swipeText: 'Swipe for the stats', player: '', photo: '', tint: '0' };
    if (tpl === 'overlay') return {
      layout: 'stat', pos: 'low', opacity: '', where: 'vs', opp: 'Opponent', result: 'W', score: '00-00',
      player: 'Player Name', team: '', info: '', photo: '',
      stats: ['PTS', 'REB', 'AST', 'MIN'].map(label => ({ label, value: '00' })),
      shooting: 'FG 0-0 • 3P 0-0 • FT 0-0'
    };
    return {
      note: today(), where: 'vs', opp: 'Opponent', result: 'W', score: '00-00',
      player: 'Player Name', team: '', info: '', photo: '',
      stats: ['PTS', 'REB', 'AST', 'MIN'].map(label => ({ label, value: '00' })),
      shooting: 'FG 0-0 • 3P 0-0 • FT 0-0'
    };
  }
  function blank(look = 'nba', tpl = 'statline') {
    return { id: null, name: '', look, tpl, size: tpl === 'overlay' ? '9x16' : isGrid(tpl) || tpl === 'screenshot' ? '3x4' : '4x5', style: { bg: '', frame: '', text: '', accent: '' }, f: defaults(look, tpl) };
  }
  // Graphics saved while the page tried other layouts open in these three.
  const LATER = { single: 'statline', list: 'leaders', columns: 'leaders' };
  function upgrade(item) {
    const g = clone(item);
    g.style = Object.assign({ bg: '', frame: '', text: '', accent: '' }, g.style && LATER[g.tpl] ? {} : g.style || {});
    if (!LATER[g.tpl]) return g;
    const f = g.f || {}, nf = defaults(g.look, LATER[g.tpl]);
    ['kicker', 'title', 'photo', 'player', 'team', 'line'].forEach(k => { if (f[k] && k in nf) nf[k] = f[k]; });
    const rows = g.tpl === 'columns' ? [...((f.left && f.left.rows) || []), ...((f.right && f.right.rows) || [])] : f.rows;
    if (rows) nf.rows = rows.slice(0, 10).map(r => ({ player: r.player || '', team: r.team || '', value: r.value || '', detail: '' }));
    return Object.assign(g, { tpl: LATER[g.tpl], f: nf });
  }

  // A board prospect's newest season as one short line.
  function seasonOf(p) {
    const s = (p.seasons && p.seasons[0] && p.seasons[0].stats) || p.sheetStats || {};
    return s;
  }
  function seasonLine(p) {
    const s = seasonOf(p);
    return ['PTS', 'REB', 'AST'].filter(k => s[k] != null).map(k => `${s[k]} ${k}`).join(' · ');
  }

  // x.com / twitter.com status links, with or without the www, query string or /photo/1.
  function parseTweetUrl(u) {
    const m = /^\s*(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter|fxtwitter|vxtwitter)\.com\/([A-Za-z0-9_]+)\/status(?:es)?\/(\d+)/i.exec(String(u || ''));
    return m ? { user: m[1], id: m[2] } : null;
  }
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function tweetDate(d) {
    if (isNaN(d)) return '';
    const h = d.getHours() % 12 || 12, m = String(d.getMinutes()).padStart(2, '0');
    return `${h}:${m} ${d.getHours() < 12 ? 'AM' : 'PM'} · ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  }
  // FxTwitter and VxTwitter answer in different shapes; both end up as these fields.
  function tweetFields(j) {
    if (!j) return null;
    if (j.tweet) {
      const t = j.tweet, a = t.author || {}, med = (t.media && (t.media.photos || [])[0]) || (t.media && (t.media.videos || [])[0] && { url: t.media.videos[0].thumbnail_url }) || null;
      return {
        name: a.name || '', handle: a.screen_name ? '@' + a.screen_name : '', text: t.text || '', avatar: a.avatar_url || '', verified: !!(a.verification && a.verification.verified),
        date: tweetDate(new Date(t.created_timestamp ? t.created_timestamp * 1000 : t.created_at)), image: med && med.url || ''
      };
    }
    if (j.user_screen_name || j.text) {
      const med = (j.media || []).find(m => m.type === 'image') || (j.media || [])[0];
      return { name: j.user_name || '', handle: j.user_screen_name ? '@' + j.user_screen_name : '', text: j.text || '', avatar: j.user_profile_image_url || '', verified: false, date: tweetDate(new Date((j.date_epoch || 0) * 1000)), image: med ? (med.thumbnail_url || med.url) : '' };
    }
    return null;
  }

  // A Barttorvik player page, copied whole or just the table. Links come
  // through as [text](url) in some browsers, so those are flattened first.
  const BART_KEYS = { 'G': 'g', 'Min%': 'min', 'PRPG!': 'prpg', 'BPM': 'bpm', 'OBPM': 'obpm', 'DBPM': 'dbpm', 'ORtg': 'ortg', 'Usg': 'usg', 'eFG': 'efg', 'TS': 'ts', 'OR': 'or', 'DR': 'dr', 'Ast': 'ast', 'TO': 'to', 'Blk': 'blk', 'Stl': 'stl', 'FTR': 'ftr', 'FC/40': 'fc', 'FD/40': 'fd' };
  function parseBart(raw) {
    const text = String(raw || '').replace(/\r/g, '').replace(/\[([^\]]*)\]\([^)\s]*\)/g, '$1');
    const lines = text.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim());
    const cut = l => l.split(/\t+|\s{2,}/).map(c => c.trim()).filter(c => c !== '');
    const hi = lines.findIndex(l => { const c = cut(l); return c.includes('G') && c.includes('ORtg') && c.includes('Min%'); });
    if (hi < 0) return null;
    const cols = cut(lines[hi]), iG = cols.indexOf('G'), iFD = cols.indexOf('FD/40');
    const names = cols.slice(iG, iFD < 0 ? undefined : iFD + 1).map(c => BART_KEYS[c] || '');
    const pair = (ma, pct) => (ma || pct) ? { ma: ma || '', pct: pct || '' } : '';
    const read = cells => {
      const v = {};
      names.forEach((k, i) => { if (k) v[k] = cells[i] == null ? '' : cells[i]; });
      const tail = cells.slice(names.length);
      v.ft = pair(tail[0], tail[1]); v.p2 = pair(tail[2], tail[3]); v.p3 = pair(tail[4], tail[5]);
      return v;
    };
    const out = { name: '', team: '', conf: '', cls: '', ht: '', wt: '', role: '', town: '', rank: '', seasons: [] };
    // The profile block above the table.
    lines.slice(0, hi).forEach(l => {
      const t = l.trim();
      let m;
      if (/^shot chart/i.test(t)) return;
      if ((m = /RecruiT-Rank:\s*([\d.]+)/i.exec(t))) { out.rank = m[1]; return; }
      if (!out.name && !/\t/.test(l)) { out.name = t.replace(/^#\d+\s*/, ''); return; }
      if (!out.team && (m = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(t)) && !/\d-\d/.test(t)) { out.team = m[1]; out.conf = m[2]; return; }
      if (!out.cls && /^(Fr|So|Jr|Sr|R-?(Fr|So|Jr|Sr))\.?$/i.test(t)) { out.cls = t; return; }
      if (!out.ht && (m = /^(\d-\d{1,2})(?:,\s*(\d+)\s*lbs?)?/i.exec(t))) { out.ht = m[1]; out.wt = m[2] || ''; return; }
      if (!out.role && !/,/.test(t) && out.ht) { out.role = t; return; }
      if (!out.town && /,\s*[A-Za-z .]{2,}$/.test(t) && out.ht) { out.town = t; }
    });
    let cur = null;
    lines.slice(hi + 1).forEach(l => {
      const c = cut(l);
      if (/^20\d\d$/.test(c[0])) {
        cur = { yr: c[0], splits: [{ label: 'Season', v: read(c.slice(iG)) }] };
        out.seasons.push(cur);
        if (!out.cls && c[1]) out.cls = c[1];
        if (!out.ht && c[2]) out.ht = c[2];
      } else if (cur && /:$/.test(c[0] || '')) {
        cur.splits.push({ label: c[0].replace(/:$/, ''), v: read(c.slice(1)) });
      }
    });
    if (!out.seasons.length) return null;
    // Play-by-play shot splits: two rows of numbers, 14 values (shot types) and 20 (situations).
    const num = t => /^(\d+-\d+|-?[\d.]+%)$/.test(t);
    const pbHead = lines.findIndex(l => /play-by-play shot splits/i.test(l));
    const pbYear = pbHead >= 0 ? (lines.slice(pbHead, pbHead + 4).map(l => /\b(20\d\d)\b/.exec(l)).find(Boolean) || [])[1] || '' : '';
    lines.forEach(l => {
      const t = l.trim().split(/\s+/);
      if (!/^\d+-\d+$/.test(t[0]) || !t.every(num)) return;
      if (t.length === 14 && !out.pbp) {
        out.pbp = out.pbp || {}; if (pbYear) out.pbp.yr = pbYear;
        out.pbp.types = { dunk: { tot: t[0], pct: t[1] }, rim: { tot: t[2], pct: t[3], share: t[4], ast: t[5] }, mid: { tot: t[6], pct: t[7], share: t[8], ast: t[9] }, three: { tot: t[10], pct: t[11], share: t[12], ast: t[13] } };
      } else if (t.length === 20) {
        out.pbp = out.pbp || {}; if (pbYear) out.pbp.yr = pbYear;
        const q = i => ({ tot: t[i], efg: t[i + 1], freq: t[i + 2], ast: t[i + 3] });
        out.pbp.sits = { trans: q(0), half: q(4), second: q(8), tov: q(12), clutch: q(16) };
      }
    });
    if (!out.name) { const r = lines[hi + 1] && cut(lines[hi + 1]); if (r) out.name = r[3] || ''; }
    return out;
  }
  // DataBallr player dashboard. Each tab, copied as text, comes out one item per line: a label, then its number
  // (a sign and a % can sit on lines of their own), then the percentile. Tabs pasted together or one at a time add up.
  function parseNba(raw) {
    const lines = String(raw || '').replace(/\r/g, '').split('\n').map(x => x.trim()).filter(Boolean);
    if (lines.length < 8) return null;
    const isNum = t => /^[+-]?\d*\.?\d+%?$/.test(t);
    const toks = [];
    for (let i = 0; i < lines.length; i++) {
      let t = lines[i];
      if (/^[+\-−]$/.test(t) && i + 1 < lines.length && /^\d*\.?\d+%?$/.test(lines[i + 1])) t = (t === '−' ? '-' : t) + lines[++i];
      if (t === '%' && toks.length && isNum(toks[toks.length - 1]) && !/%$/.test(toks[toks.length - 1])) { toks[toks.length - 1] += '%'; continue; }
      toks.push(t);
    }
    const PLAY = ['CREATION', 'SPACING', 'TRANSITION', 'FINISHING'], QUAL = ['ONCOURT', 'ON-OFF', 'FREQ', 'EFG'];
    const V = {}, play = [];
    let mode = '', sec = '', name = '', season = '', unit = '';
    const title = t => t.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i], u = t.toUpperCase().replace(/:$/, '');
      if (isNum(t) || t === '•') continue;
      const hm = /^(.+?)\s+(\d{4})-(\d{4})\s+PER\s+(\d+)$/i.exec(t);
      if (hm) { name = title(hm[1]); season = hm[2] + '-' + hm[3].slice(2); unit = hm[4]; mode = 'COUNTING'; continue; }
      if (/^(ADVANCED|OFFENSE|DEFENSE|COUNTING)$/.test(u) && toks[i - 1] !== '•' && toks[i + 1] !== '•') { mode = u; continue; }
      const nx = toks[i + 1];
      if (PLAY.includes(u) && i > 0 && isNum(toks[i - 1]) && nx && isNum(nx)) { const pe = { k: u, freq: toks[i - 1], rts: nx }, at = play.findIndex(x => x.k === u); if (at >= 0) play[at] = pe; else play.push(pe); i++; continue; }
      if (nx && isNum(nx)) {
        if (u === 'RTS' && toks[i + 2] && PLAY.includes(toks[i + 2].toUpperCase())) continue;   // the playtypes column heading
        let key = u;
        if (QUAL.includes(u)) key = sec + ' ' + u;
        else if (mode === 'COUNTING' && (u === 'BLK' || u === 'DEFL')) key = u + '/75';
        else if (u === 'DIFF' && V.DIFF) key = 'RIMDIFF';
        const e = { v: nx, p: null };
        let used = 1;
        if (toks[i + 2] && /^\d{1,3}$/.test(toks[i + 2]) && !(toks[i + 3] && isNum(toks[i + 3]))) { e.p = +toks[i + 2]; used = 2; }
        V[key] = e; i += used; continue;
      }
      sec = u;
    }
    if (Object.keys(V).length < 5) return null;
    return { v: V, play, name, season, unit };
  }
  const NBA_ALL = () => Object.keys(root.GraphicsDraw.NBA_STATS);
  const NBA_NAME = k => root.GraphicsDraw.NBA_STATS[k][0];
  const BART_ALL = ['g', 'min', 'prpg', 'bpm', 'obpm', 'dbpm', 'ortg', 'usg', 'efg', 'ts', 'or', 'dr', 'ast', 'to', 'blk', 'stl', 'ftr', 'tpr', 'fc', 'fd'];
  const BART_NAMES = { g: 'Games', min: 'Min%', prpg: 'PRPG!', bpm: 'BPM', obpm: 'OBPM', dbpm: 'DBPM', ortg: 'ORtg', usg: 'Usg%', efg: 'eFG%', ts: 'TS%', or: 'OR%', dr: 'DR%', ast: 'Ast%', to: 'TO%', blk: 'Blk%', stl: 'Stl%', ftr: 'FTR', tpr: '3Pr', fc: 'Fouls/40', fd: 'Drawn/40' };

  const Graphics = {
    lib: [], cur: null, byTpl: {}, tab: 'create', filter: 'all', board: null, dirty: false, uploaded: null, shotData: '', hd: true,

    async load() {
      const C = root.Cloud;
      // School colors for the Torvik card's accent; not needed to open the page.
      try { const fe = root.fetch ? root.fetch.bind(root) : (typeof fetch === 'function' ? fetch : null); if (fe) fe('data/school-colors.json').then(r => r.ok ? r.json() : null).then(j => { if (j) { this.colors = j; if (this.cur && this.cur.tpl === 'bart') { const st = document.getElementById('gxStyle'); if (st) st.innerHTML = this.styleHTML(); this.redraw(); } } }).catch(() => {}); } catch (e) { /* colors are optional */ }
      let saved = null;
      try { saved = C && C.getGraphics ? await Promise.race([C.getGraphics(), new Promise((_, rej) => setTimeout(() => rej(new Error('your saved graphics took too long to load, so they aren\'t shown. You can still make and download graphics; reload to try again.')), 9000))]) : null; } catch (e) { console.error('Loading graphics:', e); this.msg = explain(e); }
      this.lib = (saved && Array.isArray(saved.items)) ? saved.items.map(upgrade) : [];
      this.newGraphic('nba', 'statline');
    },
    newGraphic(look, tpl) {
      this.cur = blank(look || (this.cur && this.cur.look) || 'nba', tpl || 'statline');
      this.byTpl = { [this.cur.tpl]: this.cur.f };
      this.uploaded = null; this.shotData = '';
      this.dirty = false;
    },

    // ---------- rendering
    render() {
      if (this.cur && !sizesFor(this.cur.tpl).includes(this.cur.size)) this.cur.size = isGrid(this.cur.tpl) ? '3x4' : '4x5';
      const el = this.el;
      if (!el) return;
      document.querySelectorAll('#gxTabs [data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === this.tab));
      const n = document.querySelector('#gxTabs [data-tab="saved"]');
      if (n) n.textContent = `Saved (${this.lib.length})`;
      el.innerHTML = this.tab === 'saved' ? this.savedHTML() : this.createHTML();
      if (this.tab === 'create') { this.ensureBoard(); this.redraw(); }
      this.showMsg();
    },
    createHTML() {
      const g = this.cur, D = root.GraphicsDraw;
      const seg = (name, list, val) => `<div class="gx-seg" role="group">${list.map(([v, l]) => `<button type="button" data-set="${name}" data-v="${v}" class="${val === v ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
      return `<div class="gx-grid">
        <div class="gx-edit">
          <div class="card gx-panel">
            <div class="gx-row">${seg('look', LOOKS, g.look)}</div>
            <div class="gx-row">${seg('tpl', TPLS, groupOf(g.tpl))}</div>
            ${GROUPS[groupOf(g.tpl)] ? `<div class="gx-row gx-sub">${seg('tpl', GROUPS[groupOf(g.tpl)], g.tpl)}</div>` : ''}
            <div class="gx-fields2">
              ${g.tpl === 'overlay' ? `<div class="site-field"><span>Size</span><div class="gx-fixed">1080 × 1920, transparent</div></div>` : `<label class="site-field"><span>Size</span><select data-set-select="size">${sizesFor(g.tpl).map(k => `<option value="${k}"${g.size === k ? ' selected' : ''}>${esc(D.SIZES[k].label)}</option>`).join('')}</select></label>`}
              <label class="site-field"><span>Saved as</span><input type="text" data-name value="${esc(g.name)}" placeholder="Name it to save (e.g. NBA awards wk 1)"></label>
            </div>
            <div class="gx-actions">
              <button type="button" class="sim-btn btn-sm" data-act="save">${g.id ? 'Save' : 'Save graphic'}</button>
              ${g.id ? '<button type="button" class="sim-btn sim-btn-secondary btn-sm" data-act="copy">Save as copy</button>' : ''}
              <button type="button" class="sim-btn sim-btn-secondary btn-sm" data-act="new">New</button>
              ${g.id ? '<button type="button" class="sim-btn sim-btn-secondary btn-sm gx-danger" data-act="delete">Delete</button>' : ''}
            </div>
          </div>
          <div class="card gx-panel" id="gxStyle">${this.styleHTML()}</div>
          <div class="card gx-panel" id="gxForm">${this.formHTML()}</div>
        </div>
        <div class="gx-preview">
          <div class="gx-canvas-wrap gx-${g.tpl === 'overlay' ? '9x16' : g.size}${g.tpl === 'overlay' ? ' gx-clear' : ''}"><canvas id="gxCanvas" aria-label="Graphic preview"></canvas></div>
          <div class="gx-actions gx-export">
            <button type="button" class="sim-btn" data-act="png">Download PNG</button>
            ${g.tpl === 'overlay' || g.tpl === 'thumb' ? '' : `<button type="button" class="sim-btn sim-btn-secondary" data-act="all-sizes">All ${sizesFor(g.tpl).length} sizes</button>`}
            <label class="gx-check"><input type="checkbox" data-hd ${this.hd ? 'checked' : ''}> 2× size (sharper; recommended)</label>
          </div>
          ${g.tpl === 'overlay' ? `<label class="gx-check"><input type="checkbox" data-guides ${this.guides === false ? '' : 'checked'}> Show the TikTok / Reels safe area (preview only)</label>
          <p class="adm-note">The PNG is transparent. Drop it on top of your clip in CapCut, Premiere or Canva video. Keep it inside the dashed lines so the app's buttons and caption don't cover it.</p>` : ''}
          ${isGrid(g.tpl) && g.tpl !== 'screenshot' ? `<p class="adm-note">TikTok and Instagram both show profile-grid tiles at 3:4. A 4:5 image shows white bars on TikTok and a 9:16 one is cropped on Instagram, so 3:4 is the size that fills both.</p>` : ''}
          <p class="adm-note gx-warn" id="gxWarn" hidden></p>
          <p class="adm-note">In Canva: Uploads, then drag the PNG onto a 1080 px design. A background photo sits behind everything; drag the preview to move it. With no photo, the statline panel stays open for a cutout.</p>
        </div>
      </div>`;
    },
    // Background color and frame: the category's look is the starting point.
    styleHTML() {
      const g = this.cur, D = root.GraphicsDraw, def = D.LOOKS[g.look].bg, cur = g.style.bg || def;
      const list = [def, ...D.SWATCHES.filter(c => c !== def)];
      if (g.tpl === 'overlay') return `<div class="site-field"><span>Card color</span><div class="gx-swatches">${list.map(c => `<button type="button" class="gx-sw${cur.toLowerCase() === c.toLowerCase() ? ' on' : ''}" data-bg="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}
            <input type="color" data-bg-pick value="${esc(cur)}" aria-label="Custom color"></div></div>
        <h3 class="gx-h3">Headshot <small>optional, shows in the top-left of the card (Stat card layout)</small></h3>
        <div class="gx-photo">
          <label class="site-field"><span>Photo URL</span><input type="text" data-k="photo" value="${esc(getPath(g.f, 'photo'))}" placeholder="https://… (optional)"></label>
          <label class="sim-btn sim-btn-secondary btn-sm gx-upload">Upload photo<input type="file" accept="image/*" data-upload hidden></label>
        </div>
        ${this.uploaded ? '<p class="adm-note">Using an uploaded photo. Uploads aren\'t saved with the graphic. <button type="button" class="gx-link" data-act="clear-photo">Remove</button></p>' : ''}`;
      const col = (key, label, defv, extra) => {
        const cur = (g.style[key] || defv).toLowerCase(), all = [defv, ...extra.filter(c => c.toLowerCase() !== defv.toLowerCase())];
        return `<div class="site-field"><span>${label}</span><div class="gx-swatches">${all.map(c => `<button type="button" class="gx-sw${cur === c.toLowerCase() ? ' on' : ''}" data-col="${key}" data-c="${c}" style="background:${c}" aria-label="${label} ${c}"></button>`).join('')}
          <input type="color" data-col-pick="${key}" value="${esc(cur)}" aria-label="Custom ${label.toLowerCase()}"></div></div>`;
      };
      const sc = this.schoolColors(g), accentDef = this.accentDefault(g);
      const colors = g.tpl === 'screenshot' || g.tpl === 'post' ? '' : `<div class="gx-fields2">${col('text', 'Text', '#ffffff', ['#f3ead9', '#111216', '#e2b45a'])}${col('accent', g.tpl === 'bart' && sc.length ? 'Accent (school colors first)' : 'Accent', accentDef, [...sc.slice(1), D.LOOKS[g.look].a, '#e5243b', '#e283cd', '#1d9bf0', '#e2b45a', '#22c55e', '#ffffff'])}</div>`;
      return `${colors}<div class="gx-fields2">
          <div class="site-field"><span>Background</span><div class="gx-swatches">${list.map(c => `<button type="button" class="gx-sw${cur.toLowerCase() === c.toLowerCase() ? ' on' : ''}" data-bg="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}
            <input type="color" data-bg-pick value="${esc(cur)}" aria-label="Custom color"></div></div>
          <label class="site-field"><span>Frame</span><select data-style="frame">${[['', 'No frame'], ['gold', 'Gold'], ['silver', 'Silver'], ['white', 'White']].map(([v, l]) => `<option value="${v}"${(g.style.frame || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>
        ${this.photoHTML()}`;
    },
    // One background photo for every template: full size, behind
    // everything, moved by dragging the preview or with the sliders.
    photoHTML() {
      const f = this.cur.f;
      const fld = (k, label, ph = '') => `<label class="site-field"><span>${label}</span><input type="text" data-k="${k}" value="${esc(getPath(f, k))}" placeholder="${esc(ph)}"></label>`;
      const has = !!(f.photo || this.uploaded);
      const rng = (k, label, min, max, def) => `<label class="site-field gx-range"><span>${label} <b data-out="${k}">${esc(getPath(f, k) === '' ? def : getPath(f, k))}</b></span><input type="range" min="${min}" max="${max}" step="1" data-k="${k}" value="${esc(getPath(f, k) === '' ? def : getPath(f, k))}"></label>`;
      return `<h3 class="gx-h3">Background photo <small>fills the graphic behind everything; drag the preview to move it, scroll on it to zoom</small></h3>
          <div class="gx-photo">
            ${fld('photo', 'Photo URL', 'https://… (optional)')}
            <label class="sim-btn sim-btn-secondary btn-sm gx-upload">Upload photo<input type="file" accept="image/*" data-upload hidden></label>
          </div>
          ${this.uploaded ? '<p class="adm-note">Using an uploaded photo. Uploads aren\'t saved with the graphic. <button type="button" class="gx-link" data-act="clear-photo">Remove</button></p>' : ''}
          ${has ? `<div class="gx-sliders">
            ${rng('zoom', 'Size %', 100, 300, 100)}
            ${rng('tint', 'Darken %', 0, 95, 35)}
            ${rng('shade', 'Edge shadow %', 0, 100, 70)}
            ${rng('photoX', 'Left ↔ right', 0, 100, 50)}
            ${rng('photoY', 'Top ↕ bottom', 0, 100, 30)}
          </div>
          <button type="button" class="gx-link" data-act="reset-photo">Reset size and position</button>` : ''}`;
    },
    formHTML() {
      const g = this.cur, f = g.f;
      const fld = (k, label, ph = '', extra = '') => `<label class="site-field"><span>${label}</span><input type="text" data-k="${k}" value="${esc(getPath(f, k))}" placeholder="${esc(ph)}" ${extra}></label>`;
      const rngf = (k, label, min, max, def) => `<label class="site-field gx-range"><span>${label} <b data-out="${k}">${esc(getPath(f, k) === '' ? def : getPath(f, k))}</b></span><input type="range" min="${min}" max="${max}" step="1" data-k="${k}" value="${esc(getPath(f, k) === '' ? def : getPath(f, k))}"></label>`;
      const players = (g.look === 'draft' || g.look === 'ncaa') && this.board ? 'list="gxProspects"' : '';
      const teamPh = g.look === 'nba' ? 'Lakers, LAL, Boston Celtics…' : 'School (logo loads from the name)';
      const label = `<label class="gx-check"><input type="checkbox" data-k="noLabel" ${f.noLabel ? 'checked' : ''}> Hide “${esc(root.GraphicsDraw.LOOKS[g.look].name.toUpperCase())}” under the logo</label>`;
      const weekBtn = '<button type="button" class="gx-link" data-act="week-of">Use “Week of …” for the date</button>';
      const sel = (k, label, opts, def) => `<label class="site-field"><span>${label}</span><select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}"${(f[k] || def) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
      const ovTop = `<div class="gx-fields2">${sel('layout', 'Layout', [['stat', 'Stat card'], ['big', 'Big number']], 'stat')}${sel('pos', 'Where it sits', [['low', 'Lower (above the caption)'], ['mid', 'Middle'], ['top', 'Top']], 'low')}</div>
        <label class="site-field gx-range"><span>Card opacity <b data-out="opacity">${esc(f.opacity === '' || f.opacity == null ? 96 : f.opacity)}</b></span><input type="range" min="40" max="100" step="1" data-k="opacity" value="${esc(f.opacity === '' || f.opacity == null ? 96 : f.opacity)}"></label>`;
      const top = g.tpl === 'overlay' ? ovTop : g.tpl === 'statline' ? `${fld('note', 'Date', 'Oct 7th, 2026')}${label}` : `<div class="gx-fields2">
          <div>${fld('note', 'Date', 'Oct 7th, 2026')}${weekBtn}</div>
          ${fld('kicker', 'Small line over the title', 'Week 1')}
        </div>
        ${fld('title', 'Title', 'Weekly Awards')}${label}`;
      const datalist = players ? `<datalist id="gxProspects">${this.board.map(p => `<option value="${esc(p.name)}">${esc([p.rank ? '#' + p.rank : '', p.school].filter(Boolean).join(' · '))}</option>`).join('')}</datalist>` : '';
      if (g.tpl === 'thumb') {
        const ser = f.series || 'perf';
        const tabs = [['perf', 'Standout performance'], ['numbers', 'Learning the numbers'], ['recap', 'Game / series recap'], ['news', 'Player news']];
        const hl = '<p class="adm-note">Put *asterisks* around words to color them.</p>';
        const body = {
          perf: `${fld('kicker', 'Tag', 'Standout performance')}${fld('player', 'Player', 'Player name', players + ' data-pick="statline"')}
            ${fld('line', 'Small line (optional)', 'Career night in a big one')}
            <div class="gx-fields2">${fld('value', 'Big number', '48')}${fld('label', 'Label', 'PTS')}</div>
            <div class="gx-game"><label class="site-field"><span>Where</span><select data-k="where">${[['vs', 'vs'], ['@', '@']].map(([v, l]) => `<option value="${v}"${(f.where || 'vs') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            ${fld('opp', 'Opponent', 'Duke')}
            <label class="site-field"><span>Result</span><select data-k="result">${[['W', 'W'], ['L', 'L'], ['', 'None']].map(([v, l]) => `<option value="${v}"${(f.result || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            ${fld('score', 'Score', '92-88')}</div>`,
          numbers: `${fld('kicker', 'Series tag', 'Learning the numbers')}${fld('term', 'Term', 'TS%')}
            ${fld('explain', 'One line explaining it', 'Why *scoring efficiency* beats points per game')}${hl}
            ${fld('formula', 'Formula or example (optional)', 'PTS / (2 × (FGA + 0.44 × FTA))')}
            <p class="adm-note">This one is mostly flat color. A photo is optional and sits behind the lower part.</p>`,
          recap: `${fld('kicker', 'Tag', 'Game recap')}
            <div class="gx-fields2">${fld('teamA', 'Team', 'Kansas', 'data-logo')}${fld('scoreA', 'Score', '78')}</div>
            <div class="gx-fields2">${fld('teamB', 'Team', 'Duke', 'data-logo')}${fld('scoreB', 'Score', '74')}</div>
            ${fld('headline', 'Headline', 'Kansas *survives* a late run')}${hl}
            ${fld('context', 'Small line (optional)', 'Series tied 1-1')}`,
          news: `${fld('kicker', 'Tag', 'Player news')}
            ${fld('headline', 'Headline', '*Declares* for the draft')}${hl}
            <div class="gx-fields2">${fld('player', 'Player', 'Player name', players + ' data-pick="statline"')}${fld('team', 'Team', 'Kentucky')}</div>
            ${fld('note', 'Top-right note (optional)', 'Oct 20')}`
        }[ser];
        return `<div class="gx-seg" role="tablist">${tabs.map(([v, l]) => `<button type="button" class="gx-seg-b${ser === v ? ' on' : ''}" data-series="${v}">${l}</button>`).join('')}</div>
          ${body}<p class="adm-note">Everything important stays inside the middle of the cover so it survives the profile-grid crop.</p>${datalist}`;
      }
      if (g.tpl === 'cover') return `${fld('player', 'Player (fills the photo from the board)', 'Optional', players + ' data-pick="cover"')}
        ${fld('title', 'Big word', 'BEAST')}
        <p class="adm-note">Two or more words split onto two lines on their own. Keep it short so it reads on the grid.</p>
        ${fld('sub', 'Small line over it (optional)', '48 PTS ON 17 SHOTS')}
        <label class="gx-check"><input type="checkbox" data-k="swipe" ${f.swipe !== false ? 'checked' : ''}> Show the swipe line</label>
        ${f.swipe !== false ? fld('swipeText', 'Swipe line', 'Swipe for the stats') : ''}${datalist}`;

      if (g.tpl === 'bart') {
        const nba = f.src === 'nba';
        const ss = f.seasons || [], yi = f.yi === '' || f.yi == null ? ss.length - 1 : +f.yi, se = ss[yi];
        const head = String(f.head || '').split(','), show = String(f.show || '').split(',');
        const nHead = String(f.nbaHead || '').split(','), nShow = String(f.nbaShow || '').split(','), have = k => f.nbaV && f.nbaV[k];
        const seg = (attr, cur, items) => `<div class="gx-seg">${items.map(([v, l]) => `<button type="button" class="${cur === v ? 'on' : ''}" ${attr}="${v}">${l}</button>`).join('')}</div>`;
        return `<div class="site-field"><span>Stats from</span>${seg('data-bart-src', nba ? 'nba' : 'torvik', [['torvik', 'College (Barttorvik)'], ['nba', 'NBA (DataBallr)']])}</div>
        ${nba ? `<h3 class="gx-h3">DataBallr dashboard <small>open a tab, select all, copy, paste. Paste the tabs you want, one at a time or together</small></h3>
        <label class="site-field"><textarea data-nba rows="4" placeholder="Paste a tab of the player dashboard (Advanced, Offense, Counting…)"></textarea></label>
        <button type="button" class="sim-btn btn-sm" data-act="read-nba">Read it</button>`
        : `<h3 class="gx-h3">Barttorvik page <small>copy the player page (Ctrl+A, Ctrl+C) and paste it here</small></h3>
        <label class="site-field"><textarea data-bart rows="4" placeholder="Paste the player page, or just its stat table"></textarea></label>
        <button type="button" class="sim-btn btn-sm" data-act="read-bart">Read it</button>`}
        ${f.msg ? `<p class="adm-note">${esc(f.msg)}</p>` : ''}
        <h3 class="gx-h3">Card</h3>
        <div class="site-field"><span>Card type</span>${seg('data-bart-mode', f.mode || 'profile', [['profile', 'Profile'], ['splits', nba ? 'Impact & playtypes' : 'Play-by-play splits']])}</div>
        ${f.mode === 'splits' ? (nba ? `<div class="site-field"><span>Show</span>${seg('data-bart-nsplit', f.nbaSplits || 'play', [['play', 'Playtypes'], ['six', 'Six-factor'], ['onoff', 'On/off'], ['all', 'All']])}</div>` : `<div class="site-field"><span>Show <small>${f.pbp ? '' : '(paste the whole page, down to the Play-by-Play tables)'}</small></span>${seg('data-bart-pbp', f.pbpOn || 'both', [['both', 'Both'], ['types', 'Shot types'], ['sits', 'Situations']])}</div>`) : ''}
        <div class="site-field"><span>Style</span>${seg('data-bart-style', f.cstyle || 'broadcast', [['broadcast', 'Broadcast'], ['editorial', 'Editorial'], ['panel', 'Panel']])}</div>
        ${f.mode === 'splits' ? '' : `<div class="site-field"><span>Layout</span>${seg('data-bart-layout', f.layout || 'compact', [['full', 'Full'], ['compact', 'Compact'], ['mini', 'Mini']])}</div>`}
        <div class="gx-sliders">${rngf('cardS', 'Size %', 40, 100, 100)}</div>
        ${nba && f.mode !== 'splits' ? `<h3 class="gx-h3">Which numbers</h3>
          <div class="site-field"><span>Big numbers <small>up to four; pick (none) for fewer</small></span><div class="gx-fields2">${[0, 1, 2, 3].map(i => `<select data-bart-head="${i}"><option value=""${nHead[i] ? '' : ' selected'}>(none)</option>${NBA_ALL().filter(k => have(k) || nHead[i] === k).map(k => `<option value="${k}"${nHead[i] === k ? ' selected' : ''}>${esc(NBA_NAME(k))}</option>`).join('')}</select>`).join('')}</div></div>
          <div class="site-field"><span>Smaller numbers <small>(Full layout only)</small></span><div class="gx-chips">${NBA_ALL().filter(have).map(k => `<button type="button" class="gx-chip${nShow.includes(k) ? ' on' : ''}" data-bart-show="${k}">${esc(NBA_NAME(k))}</button>`).join('') || '<small>Paste a dashboard tab first.</small>'}</div></div>
          <label class="gx-check"><input type="checkbox" data-k="bars" ${f.bars ? 'checked' : ''}> Percentile bars under the numbers</label>` : ''}
        ${!nba && se && f.mode !== 'splits' ? `<h3 class="gx-h3">Which numbers</h3>
          ${ss.length > 1 ? `<div class="site-field"><span>Season</span><div class="gx-seg">${ss.map((x, i) => `<button type="button" class="${i === yi ? 'on' : ''}" data-bart-yi="${i}">${esc(x.yr)}</button>`).join('')}</div></div>` : ''}
          <div class="site-field"><span>Split</span><div class="gx-seg">${se.splits.map((x, i) => `<button type="button" class="${i === (+f.si || 0) ? 'on' : ''}" data-bart-si="${i}">${esc(x.label)}</button>`).join('')}</div></div>
          <div class="site-field"><span>Big numbers <small>up to four; pick (none) for fewer</small></span><div class="gx-fields2">${[0, 1, 2, 3].map(i => `<select data-bart-head="${i}"><option value=""${head[i] ? '' : ' selected'}>(none)</option>${BART_ALL.map(k => `<option value="${k}"${head[i] === k ? ' selected' : ''}>${BART_NAMES[k]}</option>`).join('')}</select>`).join('')}</div></div>
          <div class="site-field"><span>Smaller numbers <small>(Full layout only)</small></span><div class="gx-chips">${BART_ALL.map(k => `<button type="button" class="gx-chip${show.includes(k) ? ' on' : ''}" data-bart-show="${k}">${BART_NAMES[k]}</button>`).join('')}</div></div>` : ''}
        <h3 class="gx-h3">Player</h3>
        ${fld('name', 'Name', nba ? 'Victor Wembanyama' : 'Jeremy Fears Jr.', nba ? '' : players + ' data-pick="bart"')}
        <div class="gx-fields2">${fld('team', 'Team', nba ? 'Spurs' : 'Michigan St.')}${nba ? '' : fld('conf', 'Conference', 'B10')}</div>
        <label class="gx-check"><input type="checkbox" data-k="logo" ${f.logo ? 'checked' : ''}> ${nba ? 'Team' : 'School'} logo next to the name</label>
        <div class="gx-fields2">${fld('cls', nba ? 'Position' : 'Class', nba ? 'C' : 'Sr')}${fld('role', nba ? 'Note' : 'Role', nba ? 'Defensive Player of the Year' : 'Pure PG')}</div>
        <div class="gx-fields2">${fld('ht', 'Height', nba ? '7-4' : '6-2')}${fld('wt', 'Weight (lbs)', nba ? '235' : '190')}</div>
        ${nba ? '' : datalist}`;
      }
      if (g.tpl === 'post') return `<h3 class="gx-h3">Post <small>paste an X link and the post fills in</small></h3>
        <div class="gx-linkrow"><label class="site-field"><span>X link</span><input type="text" data-k="link" value="${esc(f.link)}" placeholder="https://x.com/user/status/…"></label>
        <button type="button" class="sim-btn btn-sm" data-act="get-post">Get post</button></div>
        ${f.msg ? `<p class="adm-note">${esc(f.msg)}</p>` : ''}
        <div class="gx-fields2">${fld('name', 'Name', 'BYTHERIM')}${fld('handle', 'Handle', '@bytherimhoops')}</div>
        <label class="site-field"><span>Post text</span><textarea data-k="text" rows="5">${esc(f.text)}</textarea></label>
        <div class="gx-fields2">${fld('date', 'Date line', '10:15 AM · Dec 2, 2026')}${fld('avatar', 'Profile photo URL')}</div>
        ${fld('image', 'Photo in the post (URL)')}
        <div class="gx-checks"><label class="gx-check"><input type="checkbox" data-k="verified" ${f.verified ? 'checked' : ''}> Verified check</label>
        <label class="gx-check"><input type="checkbox" data-k="noImage" ${f.noImage ? 'checked' : ''}> Leave out the post's photo</label></div>
        <div class="site-field"><span>Card</span><div class="gx-seg">${[['dark', 'Dark'], ['light', 'Light']].map(([v, l]) => `<button type="button" class="${(f.theme || 'dark') === v ? 'on' : ''}" data-theme="${v}">${l}</button>`).join('')}</div></div>
        <div class="gx-sliders">${rngf('cardS', 'Size %', 40, 160, 100)}${rngf('cardW', 'Card width %', 50, 100, 86)}${rngf('cardY', 'Distance from the bottom %', 0, 40, 7)}</div>`;
      if (g.tpl === 'screenshot') return `<h3 class="gx-h3">Screenshot <small>over the photo, at the bottom</small></h3>
        <div class="gx-photo">
          <label class="sim-btn btn-sm gx-upload">${this.shotData ? 'Replace screenshot' : 'Upload screenshot'}<input type="file" accept="image/*" data-upload-shot hidden></label>
          ${this.shotData ? '<button type="button" class="gx-link" data-act="clear-shot">Remove</button>' : ''}
        </div>
        <p class="adm-note">Or paste it: copy the screenshot, then press Ctrl+V (⌘+V on a Mac) anywhere on this page. It is drawn exactly as it is, and isn't saved with the graphic.</p>
        <div class="gx-sliders">
          ${rngf('shotSize', 'Width %', 30, 100, 78)}
          ${rngf('shotY', 'Distance from the bottom %', 0, 40, 7)}
          ${rngf('shotR', 'Rounded corners', 0, 60, 0)}
        </div>
        ${fld('player', 'Player (fills the photo from the board)', 'Optional', players + ' data-pick="cover"')}${datalist}`;
      if (g.tpl === 'statline' || g.tpl === 'overlay') {
        return `${top}
          <h3 class="gx-h3">Game</h3>
          <div class="gx-game">
            <label class="site-field"><span>Where</span><select data-k="where">${[['vs', 'vs'], ['@', '@']].map(([v, l]) => `<option value="${v}"${(f.where || 'vs') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            ${fld('opp', 'Opponent', g.look === 'nba' ? 'ORL (logo loads from the name)' : 'Pittsburgh St.')}
            <label class="site-field"><span>Result</span><select data-k="result">${[['W', 'W'], ['L', 'L'], ['', 'None']].map(([v, l]) => `<option value="${v}"${(f.result || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            ${fld('score', 'Score', '122-118')}
          </div>
          <h3 class="gx-h3">Player</h3>
          ${fld('player', 'Name', 'Player name', players + ' data-pick="statline"')}
          <div class="gx-fields2">
            ${fld('team', 'Team', teamPh)}
            ${fld('info', 'More (optional)', g.look === 'nba' ? 'Guard' : 'SF • Freshman')}
          </div>
          <h3 class="gx-h3">Stats <small>leave a box empty to drop it; up to ${g.tpl === 'overlay' ? 4 : 5}; the first is in the accent color${g.tpl === 'overlay' ? ' (the Big number layout features the first)' : ''}</small></h3>
          <div class="gx-stats">${(f.stats || []).map((s, i) => `<div class="gx-stat">
              <input type="text" data-k="stats.${i}.value" value="${esc(s.value)}" placeholder="00" aria-label="Value ${i + 1}">
              <input type="text" data-k="stats.${i}.label" value="${esc(s.label)}" placeholder="LABEL" aria-label="Label ${i + 1}">
            </div>`).join('')}
            ${(f.stats || []).length < (g.tpl === 'overlay' ? 4 : 5) ? '<button type="button" class="gx-add" data-act="add-stat" aria-label="Add a stat">+</button>' : ''}</div>
          ${g.tpl === 'overlay' && f.layout === 'big' ? '' : fld('shooting', 'Shooting line', 'FG 4-7 • 3P 2-3 • FT 6-7')}
          ${datalist}`;
      }
      const rows = f.rows || [];
      const max = g.tpl === 'awards' ? 6 : 10;
      return `${top}
        ${g.tpl === 'leaders' ? `<div class="gx-fields2">${fld('valueLabel', 'Number label', 'PTS')}</div>` : ''}
        <h3 class="gx-h3">${g.tpl === 'awards' ? 'Awards' : 'Rows'} <small>${rows.length} of ${max}${g.tpl === 'leaders' ? ' · in order, #1 first' : ''}</small></h3>
        <ol class="gx-rows">${rows.map((r, i) => `<li>
          <div class="gx-rowf ${g.tpl}">
            ${g.tpl === 'awards' ? `<input type="text" data-k="rows.${i}.award" value="${esc(r.award)}" placeholder="Award" aria-label="Award">` : ''}
            <input type="text" data-k="rows.${i}.player" value="${esc(r.player)}" placeholder="Player" aria-label="Player" ${players} data-pick="row" data-i="${i}">
            <input type="text" data-k="rows.${i}.team" value="${esc(r.team)}" placeholder="Team" aria-label="Team">
            ${g.tpl === 'leaders' ? `<input type="text" data-k="rows.${i}.value" value="${esc(r.value)}" placeholder="00" aria-label="Number" class="gx-num">` : ''}
            <input type="text" data-k="rows.${i}.detail" value="${esc(r.detail)}" placeholder="Stat line" aria-label="Detail" class="gx-detail">
          </div>
          <span class="gx-rowbtns">
            <button type="button" class="lg-x" data-act="up" data-i="${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button>
            <button type="button" class="lg-x" data-act="del-row" data-i="${i}" aria-label="Remove">×</button>
          </span></li>`).join('')}</ol>
        ${rows.length < max ? '<button type="button" class="sim-btn sim-btn-secondary btn-sm" data-act="add-row">Add row</button>' : ''}
        ${datalist}`;
    },
    savedHTML() {
      const list = this.lib.filter(x => this.filter === 'all' || x.look === this.filter)
        .slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const chips = [['all', 'All'], ...LOOKS].map(([v, l]) => `<button type="button" data-filter="${v}" class="${this.filter === v ? 'on' : ''}">${l}</button>`).join('');
      return `<div class="site-bar gx-bar"><div class="gx-seg">${chips}</div>
          <button type="button" class="sim-btn btn-sm" data-act="new-open">New graphic</button></div>
        ${list.length ? `<div class="gx-lib">${list.map(x => `<button type="button" class="gx-item" data-open="${esc(x.id)}">
            <span class="gx-item-top"><i class="gx-dot" style="background:${esc((x.style && x.style.bg) || root.GraphicsDraw.LOOKS[x.look].bg)}"></i><span class="gx-chip gx-chip-${esc(x.look)}">${esc((LOOKS.find(l => l[0] === x.look) || ['', x.look])[1])}</span></span>
            <b>${esc(x.name || 'Untitled')}</b>
            <small>${esc((TPLS.find(t => t[0] === x.tpl) || ['', TPL_NAMES[x.tpl] || x.tpl])[1])} · ${esc(x.f && (x.f.title || x.f.player) || '')}</small>
            <small>${x.updatedAt ? 'Saved ' + new Date(x.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''}</small>
          </button>`).join('')}</div>`
        : `<p class="adm-empty">${this.lib.length ? 'Nothing saved in this look yet.' : 'No saved graphics yet. Make one and press Save graphic.'}</p>`}`;
    },

    // ---------- preview
    redraw() {
      clearTimeout(this.drawTimer);
      this.drawTimer = setTimeout(() => {
        const c = document.getElementById('gxCanvas');
        if (!c || !root.GraphicsDraw) return;
        const token = this.drawToken = (this.drawToken || 0) + 1;
        const off = document.createElement('canvas');
        root.GraphicsDraw.draw(off, this.drawable()).then(() => {
          if (token !== this.drawToken || !off.width) return;
          const warn = document.getElementById('gxWarn');
          if (warn) {
            const low = off.photoScale > 1.2;
            warn.hidden = !low;
            if (low) warn.textContent = `This photo is only ${off.photoPx} px wide and is being stretched to about ${Math.round(off.photoPx * off.photoScale)} px, so it will look soft. A larger copy, or a smaller Size %, keeps it sharp.`;
          }
          c.width = off.width; c.height = off.height;
          const ctx = c.getContext && c.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, c.width, c.height);
            ctx.drawImage(off, 0, 0);
            if (this.cur.tpl === 'overlay' && this.guides !== false) {
              const S = root.GraphicsDraw.SAFE, k = c.width / root.GraphicsDraw.W;
              ctx.save(); ctx.setLineDash([14 * k, 10 * k]); ctx.lineWidth = 3 * k; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
              ctx.strokeRect(S.left * k, S.top * k, (root.GraphicsDraw.W - S.left - S.right) * k, (c.height - (S.top + S.bottom) * k));
              ctx.restore();
            }
          }
        }).catch(e => console.warn('Preview:', e));
      }, 90);
    },
    drawable(size) {
      const g = clone(this.cur);
      if (size) g.size = size;
      if (this.uploaded) g.f.photo = this.uploaded;
      if (g.tpl === 'screenshot') g.f.shot = this.shotData || '';
      if (g.tpl === 'bart' && !g.style.accent) g.style = Object.assign({}, g.style, { accent: this.accentDefault(g) });
      return g;
    },
    async exportPNG(sizes) {
      const g = this.cur;
      for (const size of sizes) {
        const c = document.createElement('canvas');
        await root.GraphicsDraw.draw(c, this.drawable(size), { scale: this.hd ? 2 : 1 });
        let blob;
        try { blob = await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('empty')), 'image/png')); }
        catch (e) { this.msg = 'That photo\'s site doesn\'t allow downloading it in an image. Upload the photo instead, or leave it empty and add it in Canva.'; this.showMsg(true); return; }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `bytherim-${g.look}-${slug(g.name || g.f.title || g.tpl)}-${size}${this.hd ? '@2x' : ''}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    },

    // A pasted X link: the public post data comes from FxTwitter (it allows
    // browser requests; X itself does not), with VxTwitter as the backup.
    async getPost() {
      const f = this.cur.f, ref = parseTweetUrl(f.link);
      const say = m => { f.msg = m; const el = document.getElementById('gxForm'); if (el) el.innerHTML = this.formHTML(); this.redraw(); };
      if (!ref) return say('That does not look like an X post link (x.com/user/status/123…).');
      say('Getting the post…');
      const get = root.fetch ? root.fetch.bind(root) : fetch;
      let got = null;
      for (const url of [`https://api.fxtwitter.com/${ref.user}/status/${ref.id}`, `https://api.vxtwitter.com/${ref.user}/status/${ref.id}`]) {
        try { const r = await get(url); if (r.ok) { got = tweetFields(await r.json()); if (got) break; } } catch (e) { /* try the next */ }
      }
      if (!got) return say('Could not get that post. It may be private or deleted, or the lookup service is down. You can still type it in below.');
      Object.assign(f, got, { msg: 'Filled from the link. Edit anything below.' });
      this.dirty = true; say(f.msg);
    },

    // The two main colors of the player's school, pulled from its logo
    // (data/school-colors.json, made by tools/school-colors.py).
    schoolColors(g) {
      const B = root.BTR, p = B && B.schoolLogo && g.f.team ? B.schoolLogo(g.f.team) : '', m = /([^\/]+)\.png$/.exec(p || '');
      return (g.tpl === 'bart' && g.f.src !== 'nba' && m && this.colors && this.colors[m[1]]) || [];
    },
    accentDefault(g) { const sc = this.schoolColors(g); return sc[0] || root.GraphicsDraw.LOOKS[g.look].a; },

    readBart() {
      const f = this.cur.f, box = document.querySelector('[data-bart]'), got = parseBart(box && box.value);
      const say = m => { f.msg = m; const el = document.getElementById('gxForm'); if (el) el.innerHTML = this.formHTML(); this.redraw(); };
      if (!got) return say('Could not find the stat table in that. Copy the whole player page (Ctrl+A, Ctrl+C) and paste it again.');
      Object.keys(got).forEach(k => { if (k === 'seasons' || got[k]) f[k] = got[k]; });
      f.pbp = got.pbp || null; if (!got.pbp) f.pbpOn = 'off';
      f.yi = ''; f.si = '0'; this.dirty = true;
      say(`Read ${got.name || 'the player'}: ${got.seasons.length} season${got.seasons.length > 1 ? 's' : ''}, ${got.seasons[got.seasons.length - 1].splits.length} splits.`);
    },

    readNba() {
      const f = this.cur.f, box = document.querySelector('[data-nba]'), got = parseNba(box && box.value);
      const say = m => { f.msg = m; const el = document.getElementById('gxForm'); if (el) el.innerHTML = this.formHTML(); this.redraw(); };
      if (!got) return say('Could not find the numbers in that. Open a tab on the player dashboard, select all, copy, and paste it again.');
      f.nbaV = Object.assign({}, f.nbaV || {}, got.v);
      if (got.play.length) f.nbaPlay = got.play;
      if (got.name) f.name = got.name;
      if (got.season) f.nbaSeason = got.season;
      if (got.unit) f.nbaUnit = got.unit;
      this.dirty = true;
      say(`Read ${Object.keys(got.v).length} numbers${got.name ? ' for ' + got.name : ''}. Paste another tab to add more (${Object.keys(f.nbaV).length} so far).`);
    },

    readShot(file) {
      if (!file || !/^image\//.test(file.type || '')) return;
      const rd = new FileReader();
      rd.onload = () => { this.shotData = rd.result; this.dirty = true; if (this.cur.tpl === 'screenshot') { const f = document.getElementById('gxForm'); if (f) f.innerHTML = this.formHTML(); this.redraw(); } };
      rd.readAsDataURL(file);
    },

    // ---------- board prospects (Draft and NCAA looks)
    ensureBoard() {
      if (this.board || this.boardLoading || !(this.cur.look === 'draft' || this.cur.look === 'ncaa')) return;
      const B = root.BOARD;
      if (!B || !B.loadBoard) return;
      this.boardLoading = true;
      B.loadBoard().then(rows => {
        this.board = rows;
        if (this.tab === 'create') { const form = document.getElementById('gxForm'); if (form) form.innerHTML = this.formHTML(); }
      }).catch(() => {}).finally(() => { this.boardLoading = false; });
    },
    pick(input) {
      const p = (this.board || []).find(x => x.name.toLowerCase() === input.value.trim().toLowerCase());
      if (!p) return false;
      const f = this.cur.f, isPh = v => !v || /^(team|0+|00\.0.*|00 .*|player name)$/i.test(String(v).trim());
      if (input.dataset.pick === 'cover') {
        f.player = p.name;
        if (p.image && !this.uploaded) f.photo = p.image;
      } else if (input.dataset.pick === 'bart') {
        f.name = p.name; if (p.image && !this.uploaded) f.photo = p.image;
        if (p.school && !f.team) f.team = p.school;
      } else if (input.dataset.pick === 'statline') {
        f.player = p.name;
        f.team = p.isPro ? 'Pro' : p.school;
        f.info = [p.pos, CLASS[p.cls] || p.cls].filter(Boolean).join(' • ');
        if (p.image && !this.uploaded) f.photo = p.image;
        const s = seasonOf(p);
        if (s.PTS != null && f.stats.every(x => isPh(x.value))) {
          f.stats = ['PTS', 'REB', 'AST', 'MIN'].map(label => { const v = s[label === 'MIN' ? 'MP' : label]; return { label, value: v != null ? String(v) : '' }; });
          const sh = [['TS%', 'TS'], ['3P%', '3P'], ['FT%', 'FT']].filter(([k]) => s[k] != null).map(([k, l]) => `${l} ${s[k]}${/%$/.test(s[k]) ? '' : '%'}`);
          if (sh.length) f.shooting = sh.join(' • ');
          if (p.seasons && p.seasons[0] && p.seasons[0].label) f.line = `${p.seasons[0].label} season · per game`;
        }
      } else {
        const r = f.rows[+input.dataset.i];
        r.player = p.name;
        if (isPh(r.team)) r.team = p.isPro ? 'Pro' : p.school;
        if (isPh(r.detail)) r.detail = seasonLine(p);
      }
      return true;
    },

    // ---------- events
    onInput(e) {
      const t = e.target;
      if (t.matches('[data-hd]')) { this.hd = t.checked; return; }
      if (t.matches('[data-guides]')) { this.guides = t.checked; this.redraw(); return; }
      if (t.matches('[data-style]')) { this.cur.style[t.dataset.style] = t.value; this.dirty = true; this.redraw(); return; }
      if (t.matches('[data-bg-pick]')) {
        this.cur.style.bg = t.value; this.dirty = true; this.redraw();
        if (e.type === 'change') document.getElementById('gxStyle').innerHTML = this.styleHTML();
        return;
      }
      if (t.matches('[data-bart-head]')) {
        const hk = this.cur.f.src === 'nba' ? 'nbaHead' : 'head'; const h = String(this.cur.f[hk] || '').split(','); h[+t.dataset.bartHead] = t.value; this.cur.f[hk] = h.join(','); this.dirty = true; this.redraw(); return;
      }
      if (t.matches('[data-bart]') && e.type === 'change' && /ORtg/.test(t.value)) { this.readBart(); return; }
      if (t.matches('[data-nba]') && e.type === 'change' && /DPM|RAPM/.test(t.value)) { this.readNba(); return; }
      if (t.matches('[data-col-pick]')) {
        this.cur.style[t.dataset.colPick] = t.value; this.dirty = true; this.redraw();
        if (e.type === 'change') document.getElementById('gxStyle').innerHTML = this.styleHTML();
        return;
      }
      if (t.matches('[data-name]')) { this.cur.name = t.value; this.dirty = true; return; }
      if (t.matches('[data-set-select]')) {
        this.cur.size = t.value; this.dirty = true;
        const w = this.el.querySelector('.gx-canvas-wrap'); if (w) w.className = `gx-canvas-wrap gx-${t.value}`;
        this.redraw(); return;
      }
      if (t.matches('[data-upload-shot]') && e.type === 'change') { this.readShot(t.files && t.files[0]); return; }
      if (t.matches('[data-upload]') && e.type === 'change') {
        const file = t.files && t.files[0];
        if (!file) return;
        const rd = new FileReader();
        rd.onload = () => { this.uploaded = rd.result; this.cur.f.photo = ''; document.getElementById('gxStyle').innerHTML = this.styleHTML(); this.redraw(); };
        rd.readAsDataURL(file);
        return;
      }
      if (!t.dataset.k) return;
      setPath(this.cur.f, t.dataset.k, t.type === 'checkbox' ? t.checked : t.value);
      if (t.dataset.k === 'photo' && t.value) this.uploaded = null;
      if (t.dataset.k === 'link' && e.type === 'change' && this.cur.tpl === 'post' && parseTweetUrl(t.value)) { this.redraw(); this.getPost(); return; }
      if (t.type === 'range') { const o = this.el.querySelector(`[data-out="${t.dataset.k}"]`); if (o) o.textContent = t.value; }
      if (t.dataset.k === 'photo' && e.type === 'change') document.getElementById('gxStyle').innerHTML = this.styleHTML();
      this.dirty = true;
      if ((t.dataset.k === 'layout' || t.dataset.k === 'swipe') && e.type === 'change') document.getElementById('gxForm').innerHTML = this.formHTML();
      if (t.dataset.pick && e.type === 'change' && this.pick(t)) { document.getElementById('gxForm').innerHTML = this.formHTML(); document.getElementById('gxStyle').innerHTML = this.styleHTML(); }
      this.redraw();
    },
    async onClick(e) {
      const set = e.target.closest('[data-set]');
      if (set) {
        const g = this.cur, v = set.dataset.v;
        if (set.dataset.set === 'look' && g.look !== v) {
          // A new look keeps everything you typed; only untouched eyebrows,
          // award names and the default stat set follow the new look.
          const was = g.look; g.look = v; g.style.bg = ''; g.style.accent = '';
          Object.values(this.byTpl).forEach(f => {
            if (f.kicker && f.kicker.startsWith(KICKER[was])) f.kicker = KICKER[v] + f.kicker.slice(KICKER[was].length);
            (f.rows || []).forEach((r, i) => { if (r.award === AWARDS[was][i]) r.award = AWARDS[v][i]; });
          });
        } else if (set.dataset.set === 'tpl' && g.tpl !== v) {
          this.byTpl[g.tpl] = g.f;
          const was0 = g.tpl;
          g.tpl = v;
          const fresh = !this.byTpl[v];
          g.f = this.byTpl[v] || (this.byTpl[v] = defaults(g.look, v));
          // The background photo comes along to the new template.
          (fresh && v === 'cover' ? ['photo', 'zoom', 'photoX', 'photoY'] : ['photo', 'zoom', 'photoX', 'photoY', 'tint', 'shade']).forEach(k => { g.f[k] = this.byTpl[was0][k] ?? ''; });
          // Statline and Video overlay share a player, so a new one starts from the other's.
          if (fresh && ['statline', 'overlay'].includes(was0) && ['statline', 'overlay'].includes(v)) ['where', 'opp', 'result', 'score', 'player', 'team', 'info', 'stats', 'shooting'].forEach(k => { g.f[k] = clone(this.byTpl[was0][k]); });
          // Video overlay is always 9:16; thumbnails start at 3:4; the other
          // templates go back to the size they had before.
          const special = t => t === 'overlay' || isGrid(t);
          if (v === 'overlay') { if (!special(was0)) this.sizeBefore = g.size; g.size = '9x16'; }
          else if (isGrid(v)) {
            if (!special(was0)) this.sizeBefore = g.size;
            if (!isGrid(was0) || (v === 'thumb' && !THUMB_SIZES.includes(g.size))) g.size = '3x4';
          } else if (special(was0)) g.size = this.sizeBefore && !['9x16', '3x4'].includes(this.sizeBefore) ? this.sizeBefore : '4x5';
        } else return;
        this.dirty = true;
        this.render();
        return;
      }
      const sb = e.target.closest('button[data-series]');
      if (sb) { this.cur.f.series = sb.dataset.series; this.dirty = true; this.render(); return; }
      const cs = e.target.closest('button[data-col]');
      if (cs) {
        const d = cs.dataset.col === 'text' ? '#ffffff' : this.accentDefault(this.cur);
        this.cur.style[cs.dataset.col] = cs.dataset.c.toLowerCase() === d.toLowerCase() ? '' : cs.dataset.c;
        this.dirty = true; document.getElementById('gxStyle').innerHTML = this.styleHTML(); this.redraw(); return;
      }
      const bb = e.target.closest('[data-bart-yi],[data-bart-si],[data-bart-show],[data-bart-layout],[data-bart-style],[data-bart-pbp],[data-bart-mode],[data-bart-src],[data-bart-nsplit]');
      if (bb) {
        const f = this.cur.f;
        if (bb.dataset.bartLayout) f.layout = bb.dataset.bartLayout;
        if (bb.dataset.bartStyle) f.cstyle = bb.dataset.bartStyle;
        if (bb.dataset.bartPbp) f.pbpOn = bb.dataset.bartPbp;
        if (bb.dataset.bartMode) f.mode = bb.dataset.bartMode;
        if (bb.dataset.bartYi != null) { f.yi = bb.dataset.bartYi; f.si = '0'; }
        if (bb.dataset.bartSi != null) f.si = bb.dataset.bartSi;
        if (bb.dataset.bartSrc) f.src = bb.dataset.bartSrc;
        if (bb.dataset.bartNsplit) f.nbaSplits = bb.dataset.bartNsplit;
        if (bb.dataset.bartShow) { const nb = f.src === 'nba', fk = nb ? 'nbaShow' : 'show', all = nb ? NBA_ALL() : BART_ALL, on = String(f[fk] || '').split(',').filter(Boolean), k = bb.dataset.bartShow; f[fk] = (on.includes(k) ? on.filter(x => x !== k) : all.filter(x => on.includes(x) || x === k)).join(','); }
        this.dirty = true; document.getElementById('gxForm').innerHTML = this.formHTML(); this.redraw(); return;
      }
      const th = e.target.closest('button[data-theme]');
      if (th) { this.cur.f.theme = th.dataset.theme; this.dirty = true; document.getElementById('gxForm').innerHTML = this.formHTML(); this.redraw(); return; }
      const sw = e.target.closest('button[data-bg]');
      if (sw) {
        this.cur.style.bg = sw.dataset.bg === root.GraphicsDraw.LOOKS[this.cur.look].bg ? '' : sw.dataset.bg;
        this.dirty = true; document.getElementById('gxStyle').innerHTML = this.styleHTML(); this.redraw(); return;
      }
      const f = e.target.closest('[data-filter]');
      if (f) { this.filter = f.dataset.filter; this.render(); return; }
      const open = e.target.closest('[data-open]');
      if (open) {
        const item = this.lib.find(x => x.id === open.dataset.open);
        if (item && (!this.dirty || confirm('Open this graphic? Unsaved changes to the current one will be lost.'))) {
          this.cur = upgrade(item); this.byTpl = { [this.cur.tpl]: this.cur.f }; this.uploaded = null; this.dirty = false;
          this.tab = 'create'; this.render();
        }
        return;
      }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const g = this.cur, rows = g.f.rows;
      switch (b.dataset.act) {
        case 'save': return this.save(false);
        case 'copy': return this.save(true);
        case 'new': case 'new-open':
          if (this.dirty && b.dataset.act === 'new' && !confirm('Start a new graphic? Unsaved changes will be lost.')) return;
          this.newGraphic(g.look, g.tpl); this.tab = 'create'; this.render(); return;
        case 'delete':
          if (!confirm(`Delete "${g.name || 'this graphic'}" from your saved graphics?`)) return;
          this.lib = this.lib.filter(x => x.id !== g.id);
          await this.persist();
          this.newGraphic(g.look, g.tpl); this.render(); return;
        case 'png': return this.exportPNG([g.size]);
        case 'all-sizes': return this.exportPNG(sizesFor(g.tpl));
        case 'clear-photo': this.uploaded = null; document.getElementById('gxStyle').innerHTML = this.styleHTML(); this.redraw(); return;
        case 'reset-photo': Object.assign(g.f, { zoom: '', photoX: '', photoY: '', tint: '', shade: '' }); document.getElementById('gxStyle').innerHTML = this.styleHTML(); this.redraw(); return;
        case 'week-of': {
          const d = new Date(), day = (d.getDay() + 6) % 7, a = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day), z = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6);
          const m = x => x.toLocaleDateString('en-US', { month: 'short' });
          g.f.note = `Week of ${m(a)} ${a.getDate()}–${m(z) === m(a) ? '' : m(z) + ' '}${z.getDate()}`;
          break;
        }
        case 'get-post': this.getPost(); return;
        case 'read-bart': this.readBart(); return;
        case 'read-nba': this.readNba(); return;
        case 'clear-shot': this.shotData = ''; document.getElementById('gxForm').innerHTML = this.formHTML(); this.redraw(); return;
        case 'add-stat': g.f.stats.push({ label: '', value: '' }); break;
        case 'add-row': rows.push(g.tpl === 'awards' ? { award: '', player: '', team: '', detail: '' } : { player: '', team: '', value: '', detail: '' }); break;
        case 'del-row': rows.splice(+b.dataset.i, 1); break;
        case 'up': { const i = +b.dataset.i; if (i > 0) [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; break; }
        default: return;
      }
      this.dirty = true;
      document.getElementById('gxForm').innerHTML = this.formHTML();
      this.redraw();
    },

    // ---------- saving
    async save(asCopy) {
      const g = this.cur;
      if (!g.name.trim()) g.name = [LOOKS.find(l => l[0] === g.look)[1], g.f.title || (TPLS.find(t => t[0] === g.tpl) || ['', TPL_NAMES[g.tpl] || g.tpl])[1], new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })].join(' · ');
      const item = clone(g);
      if (/^(data:|blob:)/.test(item.f.photo || '')) item.f.photo = '';
      delete item.f.shot;
      if (asCopy || !item.id) { item.id = uid(); if (asCopy) item.name = g.name + ' (copy)'; }
      item.updatedAt = Date.now();
      const i = this.lib.findIndex(x => x.id === item.id);
      if (i >= 0) this.lib[i] = item; else this.lib.push(item);
      if (await this.persist()) {
        this.cur = clone(item); this.byTpl = { [item.tpl]: this.cur.f }; this.dirty = false;
        this.msg = `Saved "${item.name}".`; this.render();
      }
    },
    async persist() {
      const C = root.Cloud;
      if (!C || !C.admin || !C.saveGraphics) { this.msg = 'Sign in with an admin account to save.'; this.showMsg(true); return false; }
      try { await C.saveGraphics({ items: this.lib }); return true; }
      catch (e) { console.error('Saving graphics:', e); this.msg = 'Not saved: ' + explain(e); this.showMsg(true); return false; }
    },
    showMsg(err) {
      const el = document.getElementById('gxMsg');
      if (!el) return;
      el.textContent = this.msg || '';
      el.classList.toggle('err', !!err);
      clearTimeout(this.msgTimer);
      if (this.msg && !err) this.msgTimer = setTimeout(() => { this.msg = ''; el.textContent = ''; }, 4000);
    },

    syncSliders() {
      ['zoom', 'photoX', 'photoY', 'tint', 'shade'].forEach(k => {
        const v = this.cur.f[k];
        if (v === '' || v == null) return;
        const r = this.el.querySelector(`input[type=range][data-k="${k}"]`); if (r) r.value = v;
        const o = this.el.querySelector(`[data-out="${k}"]`); if (o) o.textContent = v;
      });
    },
    wire(el) {
      if (el.dataset.wired) return;
      el.dataset.wired = '1';
      el.addEventListener('input', e => this.onInput(e));
      el.addEventListener('change', e => this.onInput(e));
      el.addEventListener('click', e => this.onClick(e));
      // Drag the preview to move the background photo; scroll to zoom it.
      el.addEventListener('pointerdown', e => {
        if (e.target.id !== 'gxCanvas' || this.cur.tpl === 'overlay' || !(this.cur.f.photo || this.uploaded)) return;
        const f = this.cur.f, num = (v, d) => (v === '' || v == null ? d : +v);
        const start = { x: e.clientX, y: e.clientY, px: num(f.photoX, 50), py: num(f.photoY, 30), w: e.target.clientWidth, h: e.target.clientHeight };
        e.target.setPointerCapture(e.pointerId);
        const move = ev => {
          const k = 1.4;
          f.photoX = String(Math.round(Math.max(0, Math.min(100, start.px - (ev.clientX - start.x) / start.w * 100 * k))));
          f.photoY = String(Math.round(Math.max(0, Math.min(100, start.py - (ev.clientY - start.y) / start.h * 100 * k))));
          this.syncSliders(); this.dirty = true; this.redraw();
        };
        const up = () => { e.target.removeEventListener('pointermove', move); e.target.removeEventListener('pointerup', up); };
        e.target.addEventListener('pointermove', move); e.target.addEventListener('pointerup', up);
      });
      el.addEventListener('wheel', e => {
        if (e.target.id !== 'gxCanvas' || this.cur.tpl === 'overlay' || !(this.cur.f.photo || this.uploaded)) return;
        e.preventDefault();
        const f = this.cur.f, z = f.zoom === '' || f.zoom == null ? 100 : +f.zoom;
        f.zoom = String(Math.max(100, Math.min(300, Math.round(z - Math.sign(e.deltaY) * 5))));
        this.syncSliders(); this.dirty = true; this.redraw();
      }, { passive: false });
      document.addEventListener('paste', e => {
        if (!this.cur || this.cur.tpl !== 'screenshot' || this.tab !== 'create') return;
        const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(x => /^image\//.test(x.type));
        if (it) { e.preventDefault(); this.readShot(it.getAsFile()); }
      });
      const tabs = document.getElementById('gxTabs');
      if (tabs) tabs.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { this.tab = b.dataset.tab; this.render(); } });
      window.addEventListener('beforeunload', e => { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } });
    }
  };

  function getPath(o, p) { return p.split('.').reduce((a, k) => (a == null ? a : a[k]), o) ?? ''; }
  function setPath(o, p, v) {
    const ks = p.split('.'), last = ks.pop();
    const t = ks.reduce((a, k) => a[k], o);
    t[last] = v;
  }
  function explain(e) {
    const code = (e && e.code) || '';
    if (/permission/i.test(code) || /permission/i.test(e && e.message)) return 'the database rules don\'t allow it yet. Paste the updated firestore.rules into Firebase and publish.';
    if (/unavailable|network/i.test(code)) return 'you seem to be offline.';
    return (e && e.message) || 'something went wrong.';
  }

  // Admin accounts only: the page waits for sign-in, then loads.
  Graphics.start = async function (opts = {}) {
    const sum = document.getElementById('gxSummary');
    const body = document.getElementById('gxBody');
    const tabs = document.getElementById('gxTabs');
    const gate = msg => { if (sum) sum.textContent = msg; if (body) body.innerHTML = `<p class="adm-empty">${esc(msg)}</p>`; if (tabs) tabs.hidden = true; this.el = null; };
    const open = async () => {
      try {
        if (!this.cur) await this.load();
        this.el = body;
        this.wire(body);
        if (tabs) tabs.hidden = false;
        if (sum) sum.textContent = 'Download a PNG and finish it in Canva · only admins can see this page';
        this.render();
      } catch (e) { console.error(e); stuck('Something went wrong opening the editor (' + ((e && e.message) || e) + ').'); }
    };
    if (opts.skipGate) return open();
    if (body) body.innerHTML = '<p class="adm-empty">Checking your account…</p>';
    // Never "Loading…" forever: say what is stuck, with a reload link.
    const stuck = what => { gate(what + ' Check your connection, then reload.'); };
    window.addEventListener('error', e => { if (!this.el && body) stuck('Something went wrong loading this page (' + (e.message || 'script error') + ').'); });
    let on = false;
    try {
      on = root.Cloud ? await Promise.race([root.Cloud.init(), new Promise(r => setTimeout(() => r('slow'), 20000))]) : false;
    } catch (e) { console.error(e); on = false; }
    if (on === 'slow') { stuck('Signing in is taking too long (the account service did not answer).'); return; }
    if (!on) { gate('Accounts aren\'t available right now, so this page can\'t check who you are.'); return; }
    root.Cloud.onChange(() => {
      if (root.Cloud.admin) open();
      else { this.cur = null; gate(root.Cloud.user ? (root.Cloud.adminError ? 'You\'re signed in, but the admin check couldn\'t reach the database (a weak connection, maybe). Reload to try again.' : 'This page isn\'t available for this account.') : 'Sign in with an admin account (top right) to view this page.'); }
    });
  };

  Graphics.defaults = defaults;
  Graphics.upgrade = upgrade;
  Graphics.parseTweetUrl = parseTweetUrl;
  Graphics.parseBart = parseBart;
  Graphics.parseNba = parseNba;
  Graphics.tweetFields = tweetFields;
  root.Graphics = Graphics;
  if (typeof document !== 'undefined' && !root.__GRAPHICS_NO_AUTOSTART && document.getElementById('gxBody')) {
    const go = () => Graphics.start();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
})(typeof window !== 'undefined' ? window : globalThis);
