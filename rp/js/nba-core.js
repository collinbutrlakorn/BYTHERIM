// ============================================================
// NBA franchises, the draft lottery, and team needs.
//
// Everything the Draft RP needs to turn a prospect ranking into an actual
// mock draft: who picks, in what order, and what each team is looking for.
//
// No DOM access — testable in Node.
// ============================================================

// Logo filenames match the /nbalogos folder exactly, including the few
// that don't follow "City Nickname" (OKC Thunder, Portland Trailblazers).
const NBA_TEAMS = [
  { id: 'ATL', name: 'Atlanta Hawks', logo: 'Atlanta Hawks' },
  { id: 'BOS', name: 'Boston Celtics', logo: 'Boston Celtics' },
  { id: 'BKN', name: 'Brooklyn Nets', logo: 'Brooklyn Nets' },
  { id: 'CHA', name: 'Charlotte Hornets', logo: 'Charlotte Hornets' },
  { id: 'CHI', name: 'Chicago Bulls', logo: 'Chicago Bulls' },
  { id: 'CLE', name: 'Cleveland Cavaliers', logo: 'Cleveland Cavaliers' },
  { id: 'DAL', name: 'Dallas Mavericks', logo: 'Dallas Mavericks' },
  { id: 'DEN', name: 'Denver Nuggets', logo: 'Denver Nuggets' },
  { id: 'DET', name: 'Detroit Pistons', logo: 'Detroit Pistons' },
  { id: 'GSW', name: 'Golden State Warriors', logo: 'Golden State Warriors' },
  { id: 'HOU', name: 'Houston Rockets', logo: 'Houston Rockets' },
  { id: 'IND', name: 'Indiana Pacers', logo: 'Indiana Pacers' },
  { id: 'LAC', name: 'Los Angeles Clippers', logo: 'Los Angeles Clippers' },
  { id: 'LAL', name: 'Los Angeles Lakers', logo: 'Los Angeles Lakers' },
  { id: 'MEM', name: 'Memphis Grizzlies', logo: 'Memphis Grizzlies' },
  { id: 'MIA', name: 'Miami Heat', logo: 'Miami Heat' },
  { id: 'MIL', name: 'Milwaukee Bucks', logo: 'Milwaukee Bucks' },
  { id: 'MIN', name: 'Minnesota Timberwolves', logo: 'Minnesota Timberwolves' },
  { id: 'NOP', name: 'New Orleans Pelicans', logo: 'New Orleans Pelicans' },
  { id: 'NYK', name: 'New York Knicks', logo: 'New York Knicks' },
  { id: 'OKC', name: 'Oklahoma City Thunder', logo: 'OKC Thunder' },
  { id: 'ORL', name: 'Orlando Magic', logo: 'Orlando Magic' },
  { id: 'PHI', name: 'Philadelphia 76ers', logo: 'Philadelphia 76ers' },
  { id: 'PHX', name: 'Phoenix Suns', logo: 'Phoenix Suns' },
  { id: 'POR', name: 'Portland Trail Blazers', logo: 'Portland Trailblazers' },
  { id: 'SAC', name: 'Sacramento Kings', logo: 'Sacramento Kings' },
  { id: 'SAS', name: 'San Antonio Spurs', logo: 'San Antonio Spurs' },
  { id: 'TOR', name: 'Toronto Raptors', logo: 'Toronto Raptors' },
  { id: 'UTA', name: 'Utah Jazz', logo: 'Utah Jazz' },
  { id: 'WAS', name: 'Washington Wizards', logo: 'Washington Wizards' }
];

// The two expansion teams, drafting from 2029 and playing from 2029-30.
const EXPANSION = [
  { id: 'LVS', name: 'Las Vegas Spades', logo: 'Las Vegas Spades' },
  { id: 'SEA', name: 'Seattle SuperSonics', logo: 'Seattle SuperSonics' }
];
const EXPANSION_YEAR = 2029;
const Picks = typeof require === 'function' && typeof module !== 'undefined' ? require('./nba-picks.js')
  : (typeof window !== 'undefined' ? window.NBAPicks : null);
const EAST = ['ATL', 'BOS', 'BKN', 'CHA', 'CHI', 'CLE', 'DET', 'IND', 'MIA', 'MIL', 'NYK', 'ORL', 'PHI', 'TOR', 'WAS'];
// With 32 teams, Las Vegas and Seattle join the West and Minnesota moves East.
const conferenceOf = (id, year) => (EAST.includes(id) || (id === 'MIN' && year > EXPANSION_YEAR) ? 'East' : 'West');

const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];

function rngPick(rng) { return typeof rng === 'function' ? rng : Math.random; }

function seeded(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How good a franchise is in a given season, in wins above average. It
// starts from where teams stand now, fades toward the middle and drifts,
// so good and bad teams don't flip at random from one year to the next.
const START = { OKC: 20, SAS: 17, DET: 12, NYK: 12, CLE: 8, DEN: 9, HOU: 9, BOS: 8, ORL: 6, MIN: 6, ATL: 4, PHI: 3, LAL: 4, MIA: 3,
  TOR: 5, GSW: 0, PHX: -1, CHA: 2, POR: -2, DAL: -3, LAC: -6, MIL: -9, MEM: -9, NOP: -8, IND: -1, CHI: -8, UTA: -5, WAS: -8, BKN: -12, SAC: -13,
  LVS: -18, SEA: -18 };
function power(id, year) {
  let v = START[id] || 0;
  for (let y = 2028; y <= year; y++) {
    const r = seeded(`power|${id}|${y}`);
    if (EXPANSION.some(t => t.id === id) && y <= EXPANSION_YEAR) continue;
    v = v * 0.78 + (r() + r() - 1) * 12;
  }
  return v;
}

function makeTeam(t, year, rng) {
  const expansionDraft = year === EXPANSION_YEAR && EXPANSION.some(x => x.id === t.id);
  const wins = expansionDraft ? 0 : Math.round(Math.max(13, Math.min(68, 41 + (year ? power(t.id, year) : 0) + (rng() - 0.5) * (year ? 18 : 52))));
  // Positional strength 0-100. A low number is a hole to fill.
  const strength = {};
  POSITIONS.forEach(p => { strength[p] = Math.round(35 + rng() * 60); });
  return { ...t, wins, losses: expansionDraft ? 0 : 82 - wins, strength, ...(year ? { year, conf: conferenceOf(t.id, year) } : {}) };
}

// Generates a plausible NBA season: records, plus a positional profile
// per franchise that drives what they need in the draft. Without a real
// NBA sim behind it, this is synthesised once per draft year and stored,
// so the same draft always produces the same lottery and needs.
function generateLeagueState(seed, rng = Math.random) {
  const r = rngPick(rng);
  const year = Number(seed) >= 2000 ? Number(seed) : 0;
  const teams = year >= EXPANSION_YEAR ? NBA_TEAMS.concat(EXPANSION) : NBA_TEAMS;
  return teams.map(t => makeTeam(t, year, r));
}

// Brings a league saved before conferences and expansion up to date, in place.
function completeLeague(league, draftYear) {
  const year = Number(draftYear) || 0;
  if (!Array.isArray(league) || !year) return league;
  league.forEach(t => { t.year = year; t.conf = conferenceOf(t.id, year); });
  if (year >= EXPANSION_YEAR) EXPANSION.forEach(x => {
    if (!league.some(t => t.id === x.id)) league.push(makeTeam(x, year, seeded(`expansion|${x.id}|${year}`)));
  });
  return league;
}

const VETERANS = ['a veteran guard', 'a starting wing', 'a veteran center', 'a former All-Star', 'a high-scoring forward', 'a 3-and-D wing', 'a backup big and salary filler', 'a young guard who needed a change'];

// The sim's own trades, on top of the real ledger. Each season a few teams
// that are winning send future picks to teams that are not. They are worked
// out from the season alone, so every screen and save agrees on them.
function simTrades(draftYear) {
  const out = [], promised = new Set();
  const key = (team, year, round) => `${team}|${year}|${round}`;
  const free = (team, year, round) => !promised.has(key(team, year, round)) && !(Picks && Picks.encumbered(year, round).has(team));
  for (let season = EXPANSION_YEAR; season <= draftYear; season++) {
    const rng = seeded(`trades|${season}`);
    const pick = a => a[Math.floor(rng() * a.length)];
    const teams = NBA_TEAMS.concat(season > EXPANSION_YEAR ? EXPANSION : []).map(t => t.id)
      .sort((a, b) => power(b, season) - power(a, season));
    const buyers = teams.slice(0, 11), sellers = teams.slice(-11), used = new Set();
    const count = 2 + Math.floor(rng() * 3);
    for (let n = 0; n < count; n++) {
      const buyer = pick(buyers.filter(t => !used.has(t))), seller = pick(sellers.filter(t => !used.has(t)));
      if (!buyer || !seller) break;
      used.add(buyer); used.add(seller);
      // No team goes without a first-rounder two drafts in a row.
      const years = [2, 3, 4, 5].map(d => season + d).filter(y => [y - 1, y, y + 1].every(z => free(buyer, z, 1)));
      const picks = [];
      if (years.length) {
        // Picks can't be protected in the 12-15 range.
        const year = pick(years), protect = pick([0, 0, 4, 8, 10]);
        promised.add(key(buyer, year, 1));
        picks.push({ year, round: 1, protect });
      }
      const seconds = [1, 2, 3, 4].map(d => season + d).filter(y => free(buyer, y, 2));
      if (seconds.length && (!picks.length || rng() < 0.55)) {
        const year = pick(seconds);
        promised.add(key(buyer, year, 2));
        picks.push({ year, round: 2, protect: 0 });
      }
      if (picks.length) out.push({ season, buyer, seller, gets: pick(VETERANS), when: rng() < 0.6 ? 'Trade deadline' : 'Offseason', picks });
    }
  }
  return out;
}

function tradeRules(draftYear, round) {
  const rules = [];
  simTrades(draftYear).forEach(t => t.picks.forEach(p => {
    if (p.year !== draftYear || p.round !== round) return;
    rules.push({ refs: [t.buyer], to: [t.seller], ...(p.protect ? { when: [t.buyer, p.protect + 1, 99] } : {}) });
  }));
  return rules;
}

// Draft-night moves: a team or two jumps up a few spots in the first round.
function draftNightTrades(draftYear, order, firstRound) {
  const rng = seeded(`draftnight|${draftYear}`);
  const out = [], swaps = [], touched = new Set();
  const want = 1 + Math.floor(rng() * 2);
  for (let tries = 0; out.length < want && tries < 20; tries++) {
    const i = 5 + Math.floor(rng() * 14), j = i + 2 + Math.floor(rng() * 5);
    if (j >= firstRound || touched.has(i) || touched.has(j) || !order[i] || !order[j] || order[i].id === order[j].id) continue;
    touched.add(i); touched.add(j);
    swaps.push([i, j]);
    out.push({ season: draftYear, when: 'Draft night', up: order[j].id, down: order[i].id, upPick: i + 1, downPick: j + 1 });
  }
  return { trades: out, swaps };
}

// The two positions a team most needs, weakest first.
function teamNeeds(team) {
  return POSITIONS
    .slice()
    .sort((a, b) => team.strength[a] - team.strength[b])
    .slice(0, 2);
}

// Runs the 3-2-1 lottery. Teams that missed the playoffs and play-in get
// three balls, except the three worst, which get two; the 9th and 10th
// seeds get two and the losers of the 7-8 games one. Every lottery pick is
// drawn. opts.history lists each earlier draft's top five (by the team
// whose pick it was), which limits repeat winners.
function runLottery(league, rng = Math.random, opts = {}) {
  const r = rngPick(rng);
  const year = Number(opts.year || (league[0] && league[0].year)) || 0;
  if (year) completeLeague(league, year);
  const byId = {};
  league.forEach(t => { byId[t.id] = t; });
  const expansion = year === EXPANSION_YEAR ? EXPANSION.map(t => t.id) : [];
  const standing = league.filter(t => !expansion.includes(t.id)).sort((a, b) => a.wins - b.wins);

  const balls = {};
  ['East', 'West'].forEach(conf => {
    const seeds = standing.filter(t => (t.conf || conferenceOf(t.id, year)) === conf).reverse();
    seeds.slice(10).forEach(t => { balls[t.id] = 3; });
    seeds.slice(8, 10).forEach(t => { balls[t.id] = 2; });
    const loser = seeds[r() < 0.62 ? 7 : 6];          // the lower seed usually loses
    if (loser) balls[loser.id] = 1;
  });
  const lotteryTeams = standing.filter(t => balls[t.id]);
  const relegated = new Set(lotteryTeams.slice(0, 3).map(t => t.id));
  relegated.forEach(id => { balls[id] = 2; });
  const total = lotteryTeams.reduce((n, t) => n + balls[t.id], 0);

  const history = (opts.history || []).filter(Boolean);
  const last = history[history.length - 1] || [], before = history[history.length - 2] || [];
  const barred = (id, pick) => (pick === 0 && last[0] === id) || (pick < 5 && last.slice(0, 5).includes(id) && before.slice(0, 5).includes(id));
  const pool = lotteryTeams.slice(), drawn = [];
  while (pool.length) {
    const pick = drawn.length;
    // A relegated team can fall no further than 12th.
    const low = pool.filter(t => relegated.has(t.id));
    let from = low.length && low.length >= 12 - pick ? low : pool.filter(t => !barred(t.id, pick));
    if (!from.length) from = pool;
    let roll = r() * from.reduce((n, t) => n + balls[t.id], 0);
    const won = from.find(t => (roll -= balls[t.id]) <= 0) || from[from.length - 1];
    drawn.push(won);
    pool.splice(pool.indexOf(won), 1);
  }

  const rest = standing.filter(t => !balls[t.id]);
  const first = drawn.concat(rest).map(t => t.id);
  // Second round: the lottery teams in reverse of how they were drawn, then
  // everyone else by record.
  const second = drawn.slice().reverse().concat(rest).map(t => t.id);
  if (expansion.length) {
    if (r() < 0.5) expansion.reverse();
    first.splice(3, 0, ...expansion);
    second.splice(3, 0, ...expansion.slice().reverse());
  }

  const firstPos = {};
  first.forEach((id, i) => { firstPos[id] = i + 1; });
  const own = (round, ids, start) => (Picks && year
    ? Picks.resolve(year, round, ids, start, firstPos, opts.rules ? opts.rules(round) : tradeRules(year, round))
    : Object.fromEntries(ids.map(id => [id, id])));
  const owner1 = own(1, first, 1);
  const owner2 = own(2, second, first.length + 1);
  const r1 = first.filter(id => owner1[id]), r2 = second.filter(id => owner2[id]);
  // Expansion picks stay fourth and fifth even if a forfeited pick above them
  // would have pulled them up.
  if (expansion.length) {
    const own45 = r1.filter(id => expansion.includes(id));
    own45.forEach(id => r1.splice(r1.indexOf(id), 1));
    r1.splice(3, 0, ...own45);
  }
  const slots = r1.map(id => [owner1[id], id]).concat(r2.map(id => [owner2[id], id]));

  const winners = r1.slice(0, 4).map((id, i) => (owner1[id] === id ? byId[id]
    : { ...byId[owner1[id]], wins: byId[id].wins, losses: byId[id].losses, via: id }));
  const seed = {};
  lotteryTeams.forEach((t, i) => { seed[t.id] = i + 1; });
  const field = [];
  r1.forEach((id, i) => {
    if (!seed[id] && !expansion.includes(id)) return;
    const t = byId[id];
    field.push({
      id, name: t.name, logo: t.logo, wins: t.wins, losses: t.losses, pick: i + 1,
      seed: seed[id] || null, balls: balls[id] || 0, expansion: expansion.includes(id),
      odds: balls[id] ? Math.round(balls[id] / total * 1000) / 10 : null,
      ...(owner1[id] !== id ? { owner: { id: owner1[id], name: byId[owner1[id]].name, logo: byId[owner1[id]].logo } } : {})
    });
  });

  return {
    order: slots.map(x => byId[x[0]]),
    from: slots.map(x => (x[0] === x[1] ? null : x[1])),
    firstRound: r1.length,
    lotteryWinners: winners,
    field,
    drawSize: lotteryTeams.length,
    top: drawn.slice(0, 5).map(t => t.id),
    byRecord: standing
  };
}

// How well a prospect fits a team, as a bonus added to his board score.
// Teams reach for need, but not far — a clearly better player still goes
// ahead of a worse one who happens to fit.
function fitBonus(team, prospect) {
  if (!team || !prospect) return 0;
  const needs = teamNeeds(team);
  const pos = (prospect.pos || '').toUpperCase();
  const slotMap = {
    PG: ['PG', 'G', 'CG'], SG: ['SG', 'G', 'CG', 'W'],
    SF: ['SF', 'W', 'F', 'G/F'], PF: ['PF', 'F', 'F/C'], C: ['C', 'F/C']
  };
  if ((slotMap[needs[0]] || []).includes(pos)) return 6;
  if ((slotMap[needs[1]] || []).includes(pos)) return 3;
  return 0;
}

// Produces the mock draft: 60 picks, best-available weighted by fit.
// `fixed` optionally pins board entries to overall picks ({ 3: entry }),
// which is how picks scripted in the roster sheet land exactly.
// opts.lottery  — an already-drawn lottery ({ order, lotteryWinners }), so
//                 draft night uses the order revealed on lottery night
// opts.interest  — { teamId: { playerId: bonus } } from team workouts: a
//                 prospect who crushed a team's workout is higher on
//                 their list than on the consensus board
// What being ready to play now is worth to a team picking after the lottery.
const READY_NOW = { JR: 6, SR: 13, GR: 13 };

const DCore = typeof module !== 'undefined' && typeof require === 'function' ? require('./draft-core.js')
  : (typeof window !== 'undefined' ? window.DraftCore : null);

function buildMockDraft(board, league, rng = Math.random, fixed = {}, opts = {}) {
  const r = rngPick(rng);
  const lottery = opts.lottery || runLottery(league, r, { history: opts.history });
  const interest = opts.interest || {};
  // opts.ranged: [{ entry, maxPick }] — a player guaranteed to go somewhere
  // in picks 1..maxPick, with the exact slot left to team need/fit like
  // anyone else. He's added to every shortlist inside his window so a team
  // can take him early, and forced in at maxPick as a last resort if the
  // window closes with him still on the board.
  const ranged = opts.ranged || [];
  const pinned = new Set(Object.values(fixed || {}));
  const available = board.filter(e => !pinned.has(e));
  const drafted = new Set();
  const picks = [];

  const firstRound = lottery.firstRound || 30;
  const teamName = id => { const t = league.find(x => x.id === id); return t ? t.name : id; };
  lottery.order.forEach((team, i) => {
    const pickNum = i + 1;
    const round = pickNum <= firstRound ? 1 : 2;
    const via = lottery.from && lottery.from[i] ? { from: { id: lottery.from[i], name: teamName(lottery.from[i]) } } : {};
    const slot = fixed && fixed[pickNum];
    if (slot) {
      picks.push({ pick: pickNum, round, team, ...via, player: slot.player, boardRank: board.indexOf(slot) + 1, needs: teamNeeds(team), scripted: true });
      drafted.add(slot);
      const si = available.indexOf(slot); if (si >= 0) available.splice(si, 1);
      return;
    }
    // A ranged lock goes out when the window has no room to spare: as many
    // locks still waiting as picks left inside his window (so two players
    // both locked into the top three go at #2 and #3 at the latest, rather
    // than one slipping to #4). Earliest deadline first.
    const waiting = ranged.filter(rl => !drafted.has(rl.entry) && available.includes(rl.entry));
    const overdue = waiting.filter(rl => waiting.filter(o => o.maxPick <= rl.maxPick).length >= rl.maxPick - pickNum + 1)
      .sort((a, b) => a.maxPick - b.maxPick)[0];
    if (overdue) {
      picks.push({ pick: pickNum, round, team, ...via, player: overdue.entry.player, boardRank: board.indexOf(overdue.entry) + 1, needs: teamNeeds(team), scripted: true });
      drafted.add(overdue.entry);
      const oi = available.indexOf(overdue.entry); if (oi >= 0) available.splice(oi, 1);
      return;
    }
    if (available.length === 0) return;
    // Teams consider a shortlist rather than only the top name, which is
    // what lets need and a little randomness move players a few spots.
    // Past the lottery, good teams also want someone who can play now, so
    // the shortlist is a little longer and an upperclassman gets credit for
    // being ready (as in real drafts, where the back of the first round
    // and the second round are full of juniors and seniors).
    const late = pickNum > 14;
    // A small guard who hasn't made his case isn't taken before his range
    // (draft-core.js), whatever a team needs.
    const inRange = e => !e.floorPick || pickNum >= (e.floorPick > 15 ? 27 : 15);
    let shortlist = available.filter(inRange).slice(0, Math.min((opts.interest ? 8 : 6) + (late ? 6 : 0), available.length));
    if (!shortlist.length) shortlist = available.slice(0, 1);
    // Now and then a team swings on tools: it looks past the flaws of a
    // young, gifted player a little further down the board.
    const swing = r() < (pickNum <= 3 ? 0 : 0.22);
    const raw = e => swing && !!DCore && DCore.flawedUpside(e);
    if (swing) available.filter(inRange).slice(0, shortlist.length + 10).forEach(e => { if (raw(e) && !shortlist.includes(e)) shortlist.push(e); });
    // Still-open ranged locks are weighed by every team inside their
    // window, even if their raw score wouldn't put them in the natural
    // shortlist.
    ranged.forEach(rl => {
      if (!drafted.has(rl.entry) && available.includes(rl.entry) && !shortlist.includes(rl.entry)) shortlist.push(rl.entry);
    });
    let best = null, bestScore = -Infinity;
    shortlist.forEach(entry => {
      const liked = (interest[team.id] || {})[entry.player.id] || 0;
      const cls = entry.player.isPro ? '' : String(entry.player.class || '').toUpperCase();
      const ready = late ? (READY_NOW[cls] || 0) : 0;
      const score = entry.score + fitBonus(team, entry.player) + liked + ready + (raw(entry) ? 7 : 0) + (r() - 0.5) * 2.5;
      if (score > bestScore) { bestScore = score; best = entry; }
    });
    const idx = available.indexOf(best);
    available.splice(idx, 1);
    drafted.add(best);
    picks.push({
      pick: pickNum,
      round,
      team,
      ...via,
      player: best.player,
      boardRank: board.indexOf(best) + 1,
      needs: teamNeeds(team)
    });
  });

  return { picks, lottery };
}

const NBACore = { NBA_TEAMS, EXPANSION, EXPANSION_YEAR, generateLeagueState, completeLeague, runLottery, teamNeeds, fitBonus, buildMockDraft,
  simTrades, draftNightTrades, power, conferenceOf };

if (typeof module !== 'undefined' && module.exports) module.exports = NBACore;
else if (typeof window !== 'undefined') window.NBACore = NBACore;
