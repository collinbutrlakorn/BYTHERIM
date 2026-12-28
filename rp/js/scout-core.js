// ============================================================
// Scouting reports for draft prospects, written from the numbers.
//
// Used by the player profile in the NCAA RP and the Draft RP. Every line
// comes from a stat, a measurement or the roster sheet's own notes, so the
// report can't say something the numbers don't.
// No DOM access here, so it's testable in Node.
// ============================================================

const ScoutCore = (() => {
  // Stats arrive as numbers or as "13.6%" / ".577" strings.
  const val = (st, k) => {
    const s = st ? st[k] : null;
    if (s === undefined || s === null || s === '') return null;
    const n = parseFloat(String(s).replace('%', ''));
    return isNaN(n) ? null : n;
  };
  const v0 = (st, k) => val(st, k) || 0;
  const pctText = x => `${Math.round(x * 100)}%`;
  const one = x => (Math.round(x * 10) / 10).toFixed(1);

  const hash = s => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  function heightInches(ht) {
    const m = String(ht || '').match(/(\d+)\s*['\u2019-]\s*(\d+)?/);
    if (m) return parseInt(m[1], 10) * 12 + parseInt(m[2] || '0', 10);
    const n = parseFloat(ht);
    return isNaN(n) ? null : n;
  }
  const fmtHt = n => (n ? `${Math.floor(n / 12)}'${Math.round(n % 12)}` : '');
  const TARGET = { PG: 75, SG: 78, G: 76, CG: 76, SF: 80, W: 79, 'G/F': 79, F: 81, PF: 82, 'F/C': 83, C: 84 };

  const POSITION = { PG: 'point guard', SG: 'shooting guard', G: 'guard', CG: 'combo guard', SF: 'small forward', W: 'wing',
    'G/F': 'guard-forward', F: 'forward', PF: 'power forward', 'F/C': 'forward-center', C: 'center' };
  const ordinal = n => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
  function groupOf(pos) {
    const p = String(pos || '').toUpperCase();
    if (p === 'PG' || p === 'SG' || p === 'G' || p === 'CG') return 'guards';
    if (p === 'C' || p === 'PF' || p === 'F/C') return 'bigs';
    return 'wings';
  }

  // ---------- where he ranks ----------

  // Three-point percentage pulled toward an ordinary mark until he has
  // taken enough of them to trust it.
  const shrunk3 = st => {
    const gp = v0(st, 'gp'), made = v0(st, 'threePm') * gp, att = v0(st, 'threePa') * gp;
    return (made + 0.31 * 40) / (att + 40);
  };
  // Counting numbers go per 100 possessions, so a player on a slow team or
  // in fewer minutes is compared fairly.
  const per100 = (st, per40) => per40 * 100 / (v0(st, 'tempo') || 67.5);
  const per40of = (st, perGame) => (v0(st, 'mpg') ? perGame * 40 / v0(st, 'mpg') : 0);
  const MEASURES = [
    ['Scoring', st => per100(st, v0(st, 'p40pts')) + ((val(st, 'tsPct') || 0.5) - 0.55) * 60],
    ['Shooting', st => shrunk3(st) * 100 + ((val(st, 'ftPct') || 0.65) - 0.7) * 30 + Math.min(per100(st, per40of(st, v0(st, 'threePa'))), 14) * 0.5],
    ['Playmaking', st => v0(st, 'astPct') - v0(st, 'tovPct') * 0.4 + per100(st, per40of(st, v0(st, 'apg')))],
    ['Rebounding', st => v0(st, 'orebPct') + v0(st, 'drebPct')],
    ['Defense', st => per100(st, v0(st, 'p40stl') * 2 + v0(st, 'p40blk') * 1.6) + v0(st, 'dbpm') * 1.8]
  ];
  // Percentile of each skill among the prospects at his position group.
  function percentiles(player, peers) {
    const st = player.stats || {};
    if (!v0(st, 'gp')) return [];
    const group = groupOf(player.pos);
    let pool = (peers || []).filter(p => p && p.stats && v0(p.stats, 'gp') > 0 && groupOf(p.pos) === group);
    if (pool.length < 8) pool = (peers || []).filter(p => p && p.stats && v0(p.stats, 'gp') > 0);
    if (pool.length < 5) return [];
    return MEASURES.map(([label, f]) => {
      const mine = f(st);
      let below = 0, equal = 0;
      pool.forEach(p => { if (p.id === player.id) return; const x = f(p.stats); if (x < mine) below++; else if (x === mine) equal++; });
      const n = pool.filter(p => p.id !== player.id).length || 1;
      return { label, pct: Math.max(1, Math.min(99, Math.round(((below + equal / 2) / n) * 100))) };
    });
  }

  // ---------- what he is ----------

  function roleOf(player) {
    const st = player.stats || {};
    const g = groupOf(player.pos);
    const threePa = v0(st, 'threePa'), three = val(st, 'threePPct') || 0;
    const ast = v0(st, 'astPct'), usg = v0(st, 'usg'), p40 = v0(st, 'p40pts');
    const stocks = v0(st, 'p40stl') + v0(st, 'p40blk'), dbpm = v0(st, 'dbpm');
    if (!v0(st, 'gp')) return g === 'guards' ? 'Guard prospect' : g === 'bigs' ? 'Frontcourt prospect' : 'Wing prospect';
    if (g === 'guards') {
      if (ast >= 26) return 'Lead guard';
      if (p40 >= 23 && usg >= 25) return 'Scoring guard';
      if (threePa >= 5 && three >= 0.36) return 'Off-ball shooter';
      if (dbpm >= 2.5 && stocks >= 2.3) return 'Defensive guard';
      return 'Combo guard';
    }
    if (g === 'wings') {
      if (threePa >= 3.5 && three >= 0.35 && dbpm >= 1) return '3-and-D wing';
      if (p40 >= 22 && usg >= 25) return 'Shot-creating wing';
      if (ast >= 18) return 'Connector wing';
      if (threePa >= 5 && three >= 0.36) return 'Floor-spacing wing';
      if (dbpm >= 2) return 'Defensive wing';
      return 'Two-way wing';
    }
    if (threePa >= 2.5 && three >= 0.33) return 'Stretch big';
    if (v0(st, 'blkPct') >= 6) return 'Rim protector';
    if (ast >= 18) return 'Playmaking big';
    if ((val(st, 'rimRate') || 0) >= 0.6 && v0(st, 'blkPct') >= 2) return 'Rim-running big';
    if (v0(st, 'orebPct') >= 11) return 'Energy big';
    return 'Interior big';
  }

  function rangeOf(rank) {
    if (!rank) return 'Off the board';
    if (rank <= 5) return 'Top five';
    if (rank <= 14) return 'Lottery';
    if (rank <= 30) return 'First round';
    if (rank <= 45) return 'Early second round';
    if (rank <= 60) return 'Late second round';
    return 'Undrafted for now';
  }

  const UPSIDE = { 'A+': 6, A: 5, 'A-': 4, 'B+': 3, B: 2, 'B-': 1.5, 'C+': 1, C: 0.5 };
  // How far the season itself stands out, whatever the scouting grade
  // says: 3 historic, 2 elite, 1 great, 0 otherwise. Judged on box-score
  // production and impact (BPM) together; a smaller conference asks more.
  function seasonTier(player) {
    const st = player.stats || {};
    if (v0(st, 'gp') < 10 || v0(st, 'mpg') < 20) return 0;
    const conf = player.conference;
    const extra = !conf || player.isPro || POWER.includes(conf) ? 0 : 1;
    const bpm = v0(st, 'bpm') - extra * 2;
    const dom = v0(st, 'p40pts') * 0.55 + v0(st, 'p40reb') * 0.4 + v0(st, 'p40ast') * 0.7 + v0(st, 'p40stl') * 1.1
      + v0(st, 'p40blk') * 0.85 - v0(st, 'p40tov') * 0.9 + v0(st, 'bpm') * 1.1 + (v0(st, 'tsPct') - 0.54) * 65 - extra * 4;
    if (bpm >= 13 || (bpm >= 11.5 && dom >= 40)) return 3;
    if (bpm >= 10.5 || (bpm >= 9 && dom >= 36)) return 2;
    if ((bpm >= 8 && dom >= 30) || (bpm >= 6 && dom >= 38)) return 1;
    return 0;
  }
  const CEILINGS = ['Rotation player', 'Starter', 'High-end starter', 'All-Star', 'All-NBA'];
  const FLOORS = ['Two-way contract', 'Bench contributor', 'Rotation player', 'Solid starter'];

  function ceilingOf(player, ctx) {
    const st = player.stats || {};
    let u = UPSIDE[player.potentialGrade] !== undefined ? UPSIDE[player.potentialGrade] : 1.5;
    if (ctx.age != null) u += ctx.age <= 19.4 ? 1.5 : ctx.age <= 20.4 ? 0.5 : ctx.age >= 22.5 ? -1.5 : 0;
    const bpm = v0(st, 'bpm');
    u += bpm >= 11 ? 2 : bpm >= 7 ? 1 : 0;
    u += ctx.rank && ctx.rank <= 5 ? 2 : ctx.rank && ctx.rank <= 14 ? 1 : ctx.rank && ctx.rank > 45 ? -1 : 0;
    let level = u >= 9 ? 4 : u >= 7 ? 3 : u >= 5 ? 2 : u >= 3 ? 1 : 0;
    // A season like that raises what he could become: a young player who
    // dominates has a star's ceiling even without a star's scouting grade.
    const tier = seasonTier(player), age = ctx.age;
    let proven = tier === 3 ? (age == null || age <= 21.5 ? 4 : 3) : tier === 2 ? (age == null || age <= 22 ? 3 : 2) : tier === 1 ? 2 : 0;
    // The smallest guards have less room above them.
    if (ctx.htIn && ctx.htIn < 74) proven = Math.min(proven, 3);
    return CEILINGS[Math.max(level, proven)];
  }
  function floorOf(player, ctx) {
    const st = player.stats || {};
    const bpm = v0(st, 'bpm');
    let f = bpm >= 9 ? 3 : bpm >= 5 ? 2 : bpm >= 2 ? 1 : 0;
    if ((val(st, 'ftPct') || 0) >= 0.75) f++;
    if (player.cons != null && player.cons >= 65) f++;
    if (ctx.sizeEdge >= 2) f++;
    if (ctx.rank && ctx.rank <= 5) f++;
    const tier = seasonTier(player);
    const proven = tier === 3 ? (ctx.age == null || ctx.age < 22.5 ? 3 : 2) : tier === 2 ? 2 : tier === 1 ? 1 : 0;
    return FLOORS[Math.max(f >= 5 ? 3 : f >= 4 ? 2 : f >= 2 ? 1 : 0, proven)];
  }

  // ---------- the write-up ----------

  function scoring(st, first) {
    const ppg = v0(st, 'ppg'), usg = v0(st, 'usg'), ts = val(st, 'tsPct') || 0;
    const load = usg >= 28 ? 'as the first option' : usg >= 23 ? 'in a featured role' : usg >= 18 ? 'as a secondary option' : 'on a light workload';
    let t = `${first} scores ${one(ppg)} a game ${load} (${one(usg)}% usage) with a ${one(ts * 100)}% true shooting mark, ${ts >= 0.62 ? 'elite efficiency' : ts >= 0.57 ? 'good efficiency' : ts >= 0.52 ? 'about average efficiency' : 'well short of what NBA teams want'}.`;
    const rimRate = val(st, 'rimRate'), rimPct = val(st, 'rimPct'), midRate = val(st, 'midRate'), midPct = val(st, 'midPct');
    const fga = v0(st, 'fga'), threeRate = fga ? v0(st, 'threePa') / fga : null;
    if (rimRate != null && threeRate != null && fga && rimRate + (midRate || 0) > 0) {
      t += ` His shots split ${pctText(rimRate)} at the rim, ${pctText(midRate || 0)} other twos and ${pctText(threeRate)} threes.`;
      if (rimPct != null && v0(st, 'rimA') >= 2) t += ` He converts ${pctText(rimPct)} at the basket${rimPct >= 0.65 ? ', a finisher who can play through contact' : rimPct < 0.52 ? ' and struggles to finish over length' : ''}.`;
      if (midPct != null && v0(st, 'midA') >= 3) t += midPct >= 0.42 ? ` The in-between game is real (${pctText(midPct)}).` : midPct < 0.34 ? ` The in-between shot (${pctText(midPct)}) is one to trim.` : '';
    }
    const ftr = val(st, 'ftr');
    if (ftr != null && ftr >= 0.45) t += ` He lives at the line.`;
    else if (ftr != null && ftr <= 0.18 && fga >= 6) t += ` He rarely draws fouls.`;
    return t;
  }

  function shooting(st) {
    const att = v0(st, 'threePa'), pct = val(st, 'threePPct'), ft = val(st, 'ftPct'), fta = v0(st, 'fta');
    if (att < 0.8) {
      return `Not a three-point shooter yet (${one(att)} attempts a game).${ft != null && fta >= 1.5 ? (ft >= 0.75 ? ` The ${pctText(ft)} at the line says there may be touch to build on.` : ` The ${pctText(ft)} at the line doesn't promise much either.`) : ''}`;
    }
    let t = `${one(att)} threes a game at ${pct != null ? pctText(pct) : '—'}. `;
    if (pct >= 0.37 && att >= 4) t += 'A real spacing threat whom defenses have to chase.';
    else if (pct >= 0.37) t += 'Accurate, but the volume has to go up before it bends a defense.';
    else if (pct >= 0.33) t += att >= 4 ? 'A willing, serviceable shooter.' : 'Keeps defenses honest without scaring them.';
    else t += att >= 4 ? 'Takes plenty and misses too many; this is the swing skill.' : 'The jumper is a work in progress.';
    if (ft != null && fta >= 1.5) {
      if (ft >= 0.8) t += ` ${pctText(ft)} from the line backs up the touch.`;
      else if (ft < 0.65) t += ` ${pctText(ft)} from the line is a worry for the projection.`;
      else t += ` He's a ${pctText(ft)} free-throw shooter.`;
    }
    return t;
  }

  function playmaking(st, group) {
    const ast = v0(st, 'astPct'), apg = v0(st, 'apg'), tov = v0(st, 'tov'), rate = v0(st, 'tovPct');
    const ratio = tov ? apg / tov : null;
    const bar = group === 'guards' ? [27, 18] : group === 'wings' ? [20, 13] : [17, 10];
    let t = `${one(apg)} assists to ${one(tov)} turnovers (${one(ast)}% assist rate). `;
    if (ast >= bar[0]) t += ratio != null && ratio >= 2 ? 'Runs an offense and takes care of the ball.' : 'Creates for others, with a loose handle at times.';
    else if (ast >= bar[1]) t += 'Makes the next pass and can handle some creation.';
    else t += group === 'guards' ? "Hasn't shown he can run a team." : 'A play finisher more than a creator.';
    if (rate >= 19) t += ` The ${one(rate)}% turnover rate needs cleaning up.`;
    return t;
  }

  function rebounding(st, group) {
    const o = v0(st, 'orebPct'), d = v0(st, 'drebPct'), rpg = v0(st, 'rpg');
    const bar = group === 'bigs' ? [11, 22] : group === 'wings' ? [7, 16] : [4, 13];
    let t = `${one(rpg)} rebounds a game (${one(o)}% offensive, ${one(d)}% defensive). `;
    if (o >= bar[0] && d >= bar[1]) t += 'Controls both ends of the glass for his position.';
    else if (o >= bar[0]) t += 'A genuine second-chance weapon.';
    else if (d >= bar[1]) t += 'Finishes possessions on the defensive end.';
    else if (d < bar[1] - 6) t += group === 'bigs' ? 'Soft on the glass for a big.' : 'Not much of a factor on the boards.';
    else t += 'About par for his position.';
    return t;
  }

  function defense(st, group) {
    const stl = v0(st, 'stl'), blk = v0(st, 'blk'), dbpm = v0(st, 'dbpm'), drtg = val(st, 'drtg');
    let t = `${one(stl)} steals and ${one(blk)} blocks a game, ${dbpm >= 0 ? '+' : ''}${one(dbpm)} defensive box plus-minus${drtg != null ? `, ${one(drtg)} defensive rating` : ''}. `;
    if (dbpm >= 3) t += 'A clear plus who changes what opponents run.';
    else if (dbpm >= 1.2) t += 'A positive defender with NBA tools showing.';
    else if (dbpm >= -0.5) t += 'Holds his own without making many plays.';
    else t += 'A liability right now; opponents will hunt him.';
    if (group === 'bigs' && v0(st, 'blkPct') >= 6) t += ` The ${one(v0(st, 'blkPct'))}% block rate is real rim protection.`;
    if (group !== 'bigs' && v0(st, 'p40stl') >= 2.3) t += ' Active hands in the passing lanes.';
    if (v0(st, 'p40pf') >= 4.8) t += ' Foul trouble follows him.';
    return t;
  }

  const combineNames = { maxVert: 'max vertical', standVert: 'standing vertical', lane: 'lane agility', shuttle: 'shuttle', sprint: 'three-quarter sprint', bench: 'bench press' };
  function frame(player, ctx) {
    const bits = [];
    const h = ctx.htIn, target = TARGET[String(player.pos || '').toUpperCase()] || 79;
    const pos = POSITION[String(player.pos || '').toUpperCase()] || 'player';
    if (h) {
      const d = h - target;
      bits.push(`${fmtHt(h)}${ctx.wt ? `, ${ctx.wt} lb` : ''}: ${d >= 3 ? `huge for a ${pos}` : d >= 1 ? `good size for a ${pos}` : d >= -1 ? `average size for a ${pos}` : `undersized for a ${pos}`}.`);
    }
    const ws = heightInches(ctx.wingspan);
    if (ws && h) bits.push(`${fmtHt(ws)} wingspan (${ws - h >= 0 ? '+' : ''}${Math.round(ws - h)}).`);
    if (player.athleticismGrade) bits.push(`Athleticism grade: ${player.athleticismGrade}.`);
    const pc = player.predraft && player.predraft.pct;
    if (pc) {
      const keys = Object.keys(combineNames).filter(k => pc[k] != null);
      const best = keys.filter(k => pc[k] >= 80).map(k => combineNames[k]);
      const worst = keys.filter(k => pc[k] <= 20).map(k => combineNames[k]);
      if (best.length) bits.push(`Tested near the top of his group in ${best.slice(0, 3).join(', ')}.`);
      if (worst.length) bits.push(`Tested near the bottom in ${worst.slice(0, 3).join(', ')}.`);
    }
    return bits.join(' ');
  }

  function trajectory(player, ctx, first) {
    const st = player.stats || {};
    const bits = [];
    const cls = player.isPro ? null : { FR: 'freshman', SO: 'sophomore', JR: 'junior', SR: 'senior', GR: 'graduate student' }[player.draftClass || player.class];
    if (ctx.age != null) bits.push(`${first} will be ${ctx.age.toFixed(1)} on draft night${cls ? `, a ${cls}` : ''}${ctx.age <= 19.4 ? ' and one of the youngest in the class' : ctx.age >= 22 ? ', old for a prospect' : ''}.`);
    const prev = ctx.prev;
    if (prev && v0(prev, 'gp') >= 8 && v0(st, 'gp') >= 3) {
      const dp = v0(st, 'ppg') - v0(prev, 'ppg'), db = v0(st, 'bpm') - v0(prev, 'bpm');
      const three = val(st, 'threePPct') != null && val(prev, 'threePPct') != null && v0(st, 'threePa') >= 2 ? (val(st, 'threePPct') - val(prev, 'threePPct')) * 100 : null;
      bits.push(`Year over year: ${dp >= 0 ? '+' : ''}${one(dp)} points and ${db >= 0 ? '+' : ''}${one(db)} BPM${three != null && Math.abs(three) >= 4 ? `, ${three > 0 ? '+' : ''}${Math.round(three)} points of three-point percentage` : ''}. ${db >= 2.5 ? 'A clear leap.' : db <= -2 ? 'A step back.' : dp >= 3 ? 'A bigger role, handled.' : 'Much the same player.'}`);
    }
    if (player.cons != null) bits.push(player.cons >= 75 ? 'You get the same player every night.' : player.cons <= 25 ? 'Swings from brilliant to invisible game to game.' : '');
    const games = player.bigGames || [];
    if (games.length >= 2) {
      const up = games.filter(g => g.delta > 0).length;
      bits.push(up >= games.length * 0.66 ? `Rises to the moment: ${up} of his last ${games.length} big games helped his stock.` : up <= games.length * 0.34 ? `Has shrunk in big games (${games.length - up} of ${games.length} hurt his stock).` : `Mixed results in big games.`);
    }
    return bits.filter(Boolean).join(' ');
  }

  // Each candidate is [weight, the bullet, how the summary names it].
  function strengthsAndConcerns(player, ctx) {
    const st = player.stats || {}, g = groupOf(player.pos);
    const s = [], c = [];
    const gp = v0(st, 'gp');
    const ts = val(st, 'tsPct'), three = val(st, 'threePPct'), att = v0(st, 'threePa'), ft = val(st, 'ftPct'), fta = v0(st, 'fta');
    const rim = val(st, 'rimPct'), bpm = v0(st, 'bpm'), dbpm = v0(st, 'dbpm'), ast = v0(st, 'astPct'), tov = v0(st, 'tovPct'), usg = v0(st, 'usg');
    const signed = x => `${x >= 0 ? '+' : ''}${one(x)}`;
    if (ctx.sizeEdge >= 2) s.push([ctx.sizeEdge * 2, `Size for the position (${fmtHt(ctx.htIn)})`, 'positional size']);
    if (ctx.sizeEdge <= -2) c.push([-ctx.sizeEdge * 2, `Undersized for a ${POSITION[String(player.pos || '').toUpperCase()] || 'player'} (${fmtHt(ctx.htIn)})`, 'his size']);
    if (ctx.age != null && ctx.age <= 19.4) s.push([5, `Young for the class (${ctx.age.toFixed(1)} on draft night)`, 'youth']);
    if (ctx.age != null && ctx.age >= 22) c.push([(ctx.age - 21) * 4, `Age: ${ctx.age.toFixed(1)} on draft night`, 'his age']);
    if (gp) {
      if (bpm >= 8) s.push([bpm, `Dominant overall impact (${signed(bpm)} BPM)`, 'all-around impact']);
      if (bpm < 1) c.push([4 - bpm, `Modest overall impact (${signed(bpm)} BPM)`, 'how little he moves a game so far']);
      if (v0(st, 'p40pts') >= 22) s.push([v0(st, 'p40pts') - 18, `Shot creation: ${one(v0(st, 'p40pts'))} points per 40 on ${one(usg)}% usage`, 'shot creation']);
      if (ts != null && ts >= 0.6 && v0(st, 'fga') >= 5) s.push([(ts - 0.55) * 120, `Efficient scoring (${one(ts * 100)}% true shooting)`, 'efficient scoring']);
      if (ts != null && ts < 0.5 && v0(st, 'fga') >= 5) c.push([(0.55 - ts) * 120, `Inefficient scoring (${one(ts * 100)}% true shooting)`, 'efficiency']);
      if (three >= 0.37 && att >= 3) s.push([(three - 0.3) * 80 + att / 2, `Shooting: ${pctText(three)} on ${one(att)} threes a game`, 'shooting']);
      if (att >= 1 && three != null && three < 0.3) c.push([(0.34 - three) * 80 + 2, `Three-point shot (${pctText(three)} on ${one(att)} attempts)`, 'the three-point shot']);
      if (att < 0.8 && g !== 'bigs') c.push([6, 'No three-point volume yet', 'the lack of a three-point shot']);
      if (ft != null && ft >= 0.82 && fta >= 2) s.push([(ft - 0.75) * 40, `Touch: ${pctText(ft)} at the line`, 'shooting touch']);
      if (ft != null && ft < 0.63 && fta >= 2) c.push([(0.7 - ft) * 60, `Free-throw shooting (${pctText(ft)})`, 'free-throw shooting']);
      if (rim != null && rim >= 0.64 && v0(st, 'rimA') >= 3) s.push([(rim - 0.56) * 60, `Rim finishing (${pctText(rim)} at the basket)`, 'rim finishing']);
      if (rim != null && rim < 0.52 && v0(st, 'rimA') >= 3) c.push([(0.58 - rim) * 60, `Finishing at the rim (${pctText(rim)})`, 'finishing at the rim']);
      if (val(st, 'ftr') >= 0.45) s.push([4, 'Draws fouls and gets to the line', 'knack for drawing fouls']);
      if (ast >= (g === 'guards' ? 27 : g === 'wings' ? 19 : 16)) s.push([ast / 4, `Playmaking (${one(ast)}% assist rate)`, 'playmaking']);
      if (tov >= 19) c.push([tov - 15, `Turnovers (${one(tov)}% turnover rate)`, 'turnovers']);
      if (v0(st, 'orebPct') >= (g === 'bigs' ? 12 : 8)) s.push([v0(st, 'orebPct') / 2, `Offensive glass (${one(v0(st, 'orebPct'))}% rebound rate)`, 'offensive rebounding']);
      if (v0(st, 'drebPct') >= (g === 'bigs' ? 23 : 18)) s.push([v0(st, 'drebPct') / 5, `Defensive rebounding (${one(v0(st, 'drebPct'))}%)`, 'defensive rebounding']);
      if (g === 'bigs' && v0(st, 'trbPct') && v0(st, 'trbPct') < 12) c.push([14 - v0(st, 'trbPct'), 'Rebounding for a big', 'rebounding']);
      if (v0(st, 'blkPct') >= 5) s.push([v0(st, 'blkPct'), `Shot blocking (${one(v0(st, 'blkPct'))}% block rate)`, 'shot blocking']);
      if (v0(st, 'p40stl') >= 2.2) s.push([v0(st, 'p40stl') * 2, `Ball pressure (${one(v0(st, 'p40stl'))} steals per 40)`, 'ball pressure']);
      if (dbpm >= 2.5) s.push([dbpm * 1.6, `Team defense (${one(dbpm)} DBPM)`, 'defense']);
      if (dbpm <= -1) c.push([-dbpm * 3 + 2, `Defensive impact (${one(dbpm)} DBPM)`, 'defense']);
      if (usg && usg < 16) c.push([3, `Never a featured option (${one(usg)}% usage)`, 'his small offensive role']);
      if (v0(st, 'p40pf') >= 4.8) c.push([v0(st, 'p40pf') - 2, `Fouling (${one(v0(st, 'p40pf'))} per 40)`, 'foul trouble']);
      if (gp < 8) c.push([3, `Small sample (${gp} games)`, 'the small sample']);
    }
    if (player.cons >= 75) s.push([4, 'Night-to-night consistency', 'consistency']);
    if (player.cons != null && player.cons <= 25) c.push([4, 'Inconsistency from night to night', 'inconsistency']);
    if (player.conference && !player.isPro && !POWER.includes(player.conference)) c.push([3, `Level of competition (${player.conference})`, 'the level of competition']);
    const top = list => list.sort((a, b) => b[0] - a[0]).slice(0, 5);
    const sTop = top(s), cTop = top(c);
    return {
      strengths: sTop.map(x => x[1]), concerns: cTop.map(x => x[1]),
      phrases: { good: sTop.map(x => x[2]), bad: cTop.map(x => x[2]) }
    };
  }
  const POWER = ['ACC', 'Big Ten', 'Big 12', 'SEC', 'Big East', 'Pac-12', 'Pro'];

  const lower = t => (t && !/^3-/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  // The one-paragraph verdict up top.
  function summary(player, ctx, role, phrases) {
    const pick = hash(String(player.id || player.name)) % 3;
    const where = !ctx.rank ? 'is not on the draft board yet'
      : ctx.rank <= 5 ? `projects in the top five (No. ${ctx.rank})`
      : ctx.rank <= 14 ? `projects as a lottery pick (No. ${ctx.rank})`
      : ctx.rank <= 30 ? `projects in the first round (No. ${ctx.rank})`
      : ctx.rank <= 60 ? `projects in the second round (No. ${ctx.rank})`
      : `sits outside the top 60 (No. ${ctx.rank})`;
    const article = /^[aeiou]/i.test(role) ? 'An' : 'A';
    let t = `${article} ${lower(role)} who ${where}.`;
    if (phrases.good.length) {
      const two = phrases.good.slice(0, 2).join(' and ');
      t += ' ' + [`He wins with ${two}.`, `The calling cards are ${two}.`, `Teams are buying the ${two}.`][pick];
    }
    if (phrases.bad.length) {
      const bad = phrases.bad[0];
      t += ' ' + [`The question is ${bad}.`, `What could hold him back: ${bad}.`, `The swing factor is ${bad}.`][pick];
    }
    return t;
  }

  // player: a player record (stats, pos, ht, ...)
  // ctx: { peers, rank, age, htIn, wt, wingspan, prev (last season's stats) }
  function report(player, ctx = {}) {
    const st = player.stats || {};
    const htIn = ctx.htIn || heightInches(player.ht);
    const target = TARGET[String(player.pos || '').toUpperCase()] || 79;
    const c = {
      ...ctx, htIn, wt: ctx.wt || parseFloat(player.wt) || null,
      wingspan: ctx.wingspan || (player.predraft && player.predraft.meas && player.predraft.meas.wingspan) || player.wingspan,
      sizeEdge: htIn ? htIn - target : 0,
      age: ctx.age != null ? ctx.age : null
    };
    const played = v0(st, 'gp') > 0;
    const first = String(player.name || 'He').split(' ')[0];
    const group = groupOf(player.pos);
    const role = roleOf(player);
    const range = rangeOf(c.rank);
    const { strengths, concerns, phrases } = strengthsAndConcerns(player, c);
    const ranks = percentiles(player, ctx.peers);
    // Nobody is flawless: with nothing glaring, name his weakest skill.
    if (played && !concerns.length && ranks.length) {
      const low = ranks.slice().sort((a, b) => a.pct - b.pct)[0];
      if (low.pct < 70) {
        concerns.push(`${low.label} is the thinnest part of his game (${ordinal(low.pct)} percentile at his position)`);
        phrases.bad.push(low.label.toLowerCase());
      }
    }
    const sections = [];
    if (played) {
      sections.push({ title: 'Scoring', text: scoring(st, first) });
      sections.push({ title: 'Shooting', text: shooting(st) });
      sections.push({ title: 'Playmaking', text: playmaking(st, group) });
      sections.push({ title: 'Rebounding', text: rebounding(st, group) });
      sections.push({ title: 'Defense', text: defense(st, group) });
    }
    const fr = frame(player, c);
    if (fr) sections.push({ title: 'Frame and athleticism', text: fr });
    const tr = trajectory(player, c, first);
    if (tr) sections.push({ title: 'Age and trajectory', text: tr });
    let top;
    if (played) top = summary(player, c, role, phrases);
    else {
      const rsci = Number(player.rsci) || 0;
      top = `Hasn't played a college game yet, so this is a projection from ${rsci ? `his No. ${Math.round(rsci)} national recruiting rank` : 'talent'} and his tools${c.rank ? `; the board has him at No. ${c.rank}` : ''}.`;
    }
    const sheet = player.scout || null;
    return {
      played, role, range, ceiling: ceilingOf(player, c), floor: floorOf(player, c),
      summary: top, sections, strengths, concerns,
      percentiles: ranks,
      group,
      notes: sheet && (sheet.scouting || sheet.strengths || sheet.weaknesses) ? sheet : null
    };
  }

  return { report, percentiles, roleOf, rangeOf, groupOf, heightInches, seasonTier };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ScoutCore;
else if (typeof window !== 'undefined') window.ScoutCore = ScoutCore;
