// ============================================================
// Shared NBA draft prospect evaluation.
//
// Used by BOTH the in-season big board on the NCAA RP page and the
// standalone Draft RP page. Keeping it in one place means a prospect
// can't be ranked one way in college and a different way at the draft.
// No DOM access here, so it's testable in Node.
// ============================================================

// Age is the single dominant factor in the modern NBA draft, far more so
// than college production. Calibrated against real results (2020-2026):
//
//   2025 lottery: 10 of 14 picks were freshmen. Khaman Maluach went #10
//   averaging 8.6 ppg on 16.1% usage; Carter Bryant went #14 on 6.5 ppg.
//   Meanwhile Johni Broome (18.6 pts, 10.8 reb, 14.3 BPM, senior) fell to
//   #35, Maxime Raynaud (20.2 pts, 10.6 reb) to #42, and Eric Dixon
//   (23.3 ppg) went undrafted entirely.
//
// A young player with modest production outranks an older one with far
// better numbers, because teams are drafting the projection rather than
// the season. The previous spread (FR +10 down to GR -1.5) was nowhere
// near steep enough to reproduce that.
// Youth still matters most at the top. Late in the first round, teams
// picking there also value a player who's ready now (nba-core.js).
const CLASS_YOUTH = { FR: 20, SO: 11, JR: 3, SR: -4, GR: -7 };
const POS_SIZE_TARGET = { PG: 75, SG: 78, SF: 80, PF: 82, C: 84,
  G: 76, F: 81, W: 79, 'F/C': 83, 'G/F': 79, CG: 76 };

// Accepts 6'7, 6-7, 6’7, or a plain inch count.
function parseHeightInches(ht) {
  if (!ht) return null;
  const m = String(ht).match(/(\d+)\s*['\u2019-]\s*(\d+)?/);
  if (m) return parseInt(m[1], 10) * 12 + parseInt(m[2] || '0', 10);
  const n = parseFloat(ht);
  return isNaN(n) ? null : n;
}

// The roster sheet's Potential grade, read the way NBA teams read upside:
// they draft the ceiling. B is a typical draftable prospect. It never
// decays with evidence — a great season doesn't change how high a player
// can go, only whether he's getting there.
const POTENTIAL_UPSIDE = { 'A+': 7, A: 5.5, 'A-': 4, 'B+': 2.5, B: 1, 'B-': 0, 'C+': -1, C: -2, 'C-': -3, 'D+': -4, D: -4.5, 'D-': -5, F: -6 };

function num(v, fallback = 0) {
  const n = parseFloat(v);
  return isNaN(n) ? fallback : n;
}

// Scores a single prospect.
//   player      - a player record (needs stats, class, pos, ht, rating)
//   teamWinPct  - his team's win rate this season (0-1), 0.5 if unknown
// Returns the score plus its components, so the UI can explain a ranking
// rather than just asserting one.
// Strength of the competition a player faced. Scouts discount production
// against weaker opposition: a mid-major has to dominate to earn the same
// grade a high-major earns by being merely very good. Prestigious
// mid-majors sit between the two because they schedule and recruit up.
const POWER_SIX = new Set(['ACC', 'Big Ten', 'Big 12', 'SEC', 'Big East', 'Pac-12']);
const STRONG_MID = new Set(['American', 'A-10', 'Mountain West', 'West Coast', 'Missouri Valley', 'Conference USA']);

// A teenager holding his own against grown men in a pro league is a
// stronger signal than the same numbers in college.
const PRO_LEVEL = 1.25;

// A pro's league sets it when it's known (club-season.js): a teenager's
// minutes in the EuroLeague say more than the same minutes in a junior
// league.
function competitionFactor(conference, player) {
  if (conference === 'Pro') return player && Number(player.proLevel) > 0 ? Number(player.proLevel) : PRO_LEVEL;
  if (POWER_SIX.has(conference)) return 1.0;
  if (STRONG_MID.has(conference)) return 0.80;
  return 0.62;
}

// International pros: teams draft what they might become. Their stat
// lines against men are modest, so a pedigree that fades with evidence
// (as it should for a college player) undersold them. Instead they keep a
// share of it, the younger the more, plus how scouts happen to see him
// this year (the same for a player all year, leaning toward the upside).
// A weak class leans on them harder still (see buildBigBoard).
function scoutHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}
function internationalUpside(player, pedigree, opts, evidence = 0, dominance = 0) {
  if (!player.isPro) return 0;
  const yrs = num(player.proYears, 1);
  const young = yrs <= 0 ? 4 : yrs === 1 ? 2 : 0;
  const swing = (scoutHash(`${player.id || player.name}|${opts.draftYear || ''}`) - 0.35) * 7;
  // His recruiting rating is what scouts project (an 85 is a first-round
  // flier, a 93 a top-five talent); a breakout season adds to it.
  const rec = num(player.recRating, 0) || (70 + (num(player.rating, 70) - 70) / 1.15);
  const promise = 2 + Math.min(18, Math.max(0, rec - 80) * 1.1) + young;
  // Projection only carries so far: the longer he's played without
  // producing, the less of it scouts keep believing.
  const quiet = 1 - Math.max(0, Math.min(1, (dominance - 4) / 18));
  return promise * (1 - 0.65 * evidence * quiet) + num(player.breakout) * 0.5 + swing;
}

// Guards under 6'2". The league almost never spends a lottery pick on one,
// and rarely a first-rounder: he needs insane impact numbers and a great
// box score together, not one or the other. smallGuardCase() says how far
// he makes that case, 0 to 1; what he's missing costs him on the board and
// decides the highest he can be taken (see smallGuardPlacement).
const SMALL_GUARD = { FR: 9, SO: 11, JR: 13, SR: 16, GR: 17 };
const SMALL_GUARD_BAR = { lottery: 0.75, first: 0.4 };
function isSmallGuard(player, measured) {
  if (!/^(PG|SG|CG|G)$/i.test(String(player.pos || ''))) return 0;
  const h = measured || parseHeightInches(player.ht);
  return h && h < (measured ? 73.25 : 74) ? h : 0;
}
function smallGuardCase(player, evidence = 1) {
  const st = player.stats || {};
  const c01 = v => Math.max(0, Math.min(1, v));
  const conf = player.conference;
  const soft = player.isPro ? 0 : !conf || POWER_SIX.has(conf) ? 0 : STRONG_MID.has(conf) ? 1.5 : 3;
  const impact = player.isPro ? c01((num(st.bpm) + 0.5) / 5) : c01((num(st.bpm) - soft - 6) / 5.5);
  const rpg = num(st.rpg);
  let box = c01((num(st.ppg) + num(st.apg) * 1.5 + rpg - 22 - soft) / 12);
  if (rpg < 3) box *= 0.7;                       // gives a team nothing on the glass
  if (num(st.tsPct) && num(st.tsPct) < 0.54) box *= 0.8;
  const shown = Math.min(impact, box) * 0.7 + (impact + box) / 2 * 0.3;
  // Before there are games to go on, only his recruiting rank speaks for him.
  const rsci = num(player.rsci, 0);
  const promise = rsci > 0 && rsci <= 5 ? 0.76 : rsci > 0 && rsci <= 15 ? 0.5 : rsci > 0 && rsci <= 30 ? 0.35 : 0.1;
  return shown * evidence + promise * (1 - evidence);
}
function smallGuardPenalty(player, cls, evidence, measured) {
  const h = isSmallGuard(player, measured);
  if (!h) return { penalty: 0, floorPick: 0 };
  const made = smallGuardCase(player, evidence);
  // An international's stat line already works against him.
  const base = ((SMALL_GUARD[cls] || 11) + Math.max(0, 73 - h) * 2.5) * (player.isPro ? 0.4 : 1);
  // Listed at 6'2" or better but measuring a shade under at the combine is a
  // smaller surprise than being listed small: the penalty ramps in with how
  // far short he came up.
  const surprise = measured && !isSmallGuard(player) ? Math.min(1, 0.35 + Math.max(0, 73.25 - measured) * 0.45) : 1;
  const floorPick = made >= SMALL_GUARD_BAR.lottery ? 0 : made >= SMALL_GUARD_BAR.first ? 15 : 31;
  return {
    penalty: base * Math.max(0, 1 - made * 1.1) * surprise,
    floorPick: surprise < 0.7 ? Math.min(floorPick, 15) : floorPick
  };
}

// Physical tools a team can't teach: a tall wing, forward or big with a
// massive wingspan who tests like an athlete, and is still very young. He
// can go well above his numbers. Judged on the combine once he's been
// measured there; before that, on his listing and the sheet's athleticism
// grade, at half weight.
const TOOLS_YOUTH = { FR: 1, SO: 0.6, JR: 0.2 };
function physicalTools(player, cls, measured, dominance, pd) {
  const c1 = v => Math.max(-1, Math.min(1, v));
  const pos = String(player.pos || '').toUpperCase();
  const h = measured || parseHeightInches(player.ht);
  if (!h || (/^(PG|SG|CG|G)$/.test(pos) && h < 77)) return 0;
  const m = pd && pd.meas;
  const target = POS_SIZE_TARGET[pos] || 79;
  const parts = [[c1((h - target + 1.5) / 3), 0.3]];
  const ws = m ? num(m.wingspan) : parseHeightInches(player.wingspan);
  const tall = m ? num(m.barefoot) : h - 1;
  if (ws) parts.push([c1((ws - tall - 3) / 4.5), 0.35]);
  const ath = pd && pd.athletic != null ? c1((num(pd.athletic) - 45) / 42) : num(player.athleticism) ? c1((num(player.athleticism) - 78) / 16) : null;
  if (ath != null) parts.push([ath, 0.35]);
  if (parts.length < 2) return 0;
  const w = parts.reduce((n, x) => n + x[1], 0);
  const t = Math.max(0, (parts.reduce((n, x) => n + x[0] * x[1], 0) / w - 0.12) / 0.55);
  if (!t) return 0;
  const age = birthYear(player) && pd && pd.year ? pd.year - birthYear(player) : null;
  const young = (TOOLS_YOUTH[cls] || 0) * (age != null && age <= 19 ? 1.15 : 1);
  // The less he has produced, the more of his case is the tools.
  const quiet = Math.max(0, Math.min(1, (30 - dominance) / 18));
  // It's a bet teams make on forwards and bigs more than on guards, and an
  // international's upside is already counted (internationalUpside).
  const kind = (player.isPro ? 0.35 : 1) * (/^(PG|SG|CG|G)$/.test(pos) ? 0.5 : 1);
  return Math.min(1.2, t) * young * (6 + 11 * quiet) * (m ? 1 : 0.5) * kind;
}

// How consistent a prospect is, 0-100, or null when unknown (a pro, or the
// shared module isn't loaded). Published prospects carry it as `cons`.
function consistencyOf(player) {
  if (!player) return null;
  if (player.cons != null && isFinite(Number(player.cons))) return Number(player.cons);
  if (player.isPro || typeof PlayerCore === 'undefined') return null;
  return PlayerCore.consistencyOf(player);
}

// How far a mid-major's score drops (see scoreProspect). `dominance` is
// his production plus efficiency before the level discount: a typical
// power-conference first-rounder sits around 30, the very top of a class 40+.
const MID_MAJOR_BASE = { strong: 7, other: 11 };
const EXCEPTIONAL = { from: 31, full: 43 };
function midMajorDiscount(player, dominance, evidence) {
  const conf = player && player.conference;
  if (!conf || player.isPro || conf === 'Pro' || POWER_SIX.has(conf)) return 0;
  const base = STRONG_MID.has(conf) ? MID_MAJOR_BASE.strong : MID_MAJOR_BASE.other;
  const relief = Math.max(0, Math.min(1, (num(dominance) - EXCEPTIONAL.from) / (EXCEPTIONAL.full - EXCEPTIONAL.from))) * Math.min(1, num(evidence));
  const rsci = num(player.rsci, 0);
  const shield = rsci > 0 && rsci <= 15 ? 0.5 : rsci > 0 && rsci <= 35 ? 0.75 : 1;
  return +(base * (1 - relief) * shield).toFixed(2);
}

function scoreProspect(player, teamWinPct = 0.5, opts = {}) {
  const st = player.stats || {};
  const gp = st.gp || 0;

  // How much real evidence exists yet. Early on, pedigree and raw ability
  // carry the board; by March, production dominates.
  //
  // Minutes matter as much as games: per-40 rates are violently unstable
  // for a player who barely plays (one rebound in two minutes projects to
  // 20 per 40), and without this the board was topped by garbage-time
  // players with absurd extrapolated rates while genuine prospects with
  // real minutes were buried.
  const totalMin = num(st.mpg) * gp;
  const minutesReliability = Math.min(1, totalMin / 450);
  const evidence = Math.min(1, gp / 15) * minutesReliability;

  // A pro is aged by his seasons since high school (draftClass), not by a
  // college class he doesn't have.
  const cls = player.draftClass || player.class;
  const youth = CLASS_YOUTH[cls] !== undefined ? CLASS_YOUTH[cls] : 3;

  // The combine's measurement (in shoes, the closest match to a listed
  // height) replaces the listing once he has been measured for this draft.
  const pdm = player.predraft && player.predraft.meas && (!opts.draftYear || player.predraft.year === opts.draftYear) ? player.predraft.meas : null;
  // Teams trust what they saw on tape too, so it moves them part of the way.
  const listedHt = parseHeightInches(player.ht);
  const hIn = pdm && num(pdm.shoes) > 60 ? (listedHt ? listedHt + (num(pdm.shoes) - listedHt) * 0.65 : num(pdm.shoes)) : listedHt;
  const target = POS_SIZE_TARGET[player.pos] || 79;
  // Positional size: taller than typical for the position helps, undersized
  // hurts, with diminishing returns either way.
  const sizeEdge = hIn ? Math.max(-6, Math.min(8, (hIn - target) * 1.6)) : 0;

  // Bigs are measured against bigs: rebounds, blocks, efficiency at the
  // rim and box plus-minus all come naturally to a college centre, so
  // they count for less from him. The NBA also values centres less than
  // wings and guards, and only spends a high pick on a low-usage player
  // who was a top recruit or plainly changed games.
  const posU = String(player.pos || '').toUpperCase();
  const isC = posU === 'C' || posU === 'F/C';
  const isPF = posU === 'PF';
  const bigK = isC ? 1 : isPF ? 0.5 : 0;
  const production = num(st.p40pts) * 0.55
                   + num(st.p40reb) * (0.45 - 0.2 * bigK)
                   + num(st.p40ast) * 0.70
                   + num(st.p40stl) * 1.1
                   + num(st.p40blk) * (1.0 - 0.35 * bigK)
                   - num(st.p40tov) * 0.9
                   + num(st.bpm) * (1.3 - 0.4 * bigK);

  // Efficiency separates prospects more than volume does: Maluach shot
  // .736 TS on low usage and went top ten. A big's is judged against the
  // easier shots bigs take.
  const efficiency = (num(st.tsPct) - (0.53 + 0.05 * bigK)) * 65;
  // Usage below a featured role costs a player who wasn't a top recruit
  // and didn't dominate.
  const usg = num(st.usg, 0) > 1 ? num(st.usg) / 100 : num(st.usg);
  const rsciU = num(player.rsci, 0);
  const shield = Math.max(rsciU > 0 && rsciU <= 15 ? 0.75 : rsciU > 0 && rsciU <= 40 ? 0.4 : 0, num(st.bpm) >= 11 ? 0.6 : 0);
  const lowUsage = usg > 0 && usg < 0.2 && !player.isPro ? (0.2 - usg) * 100 * 0.9 * (1 - shield) : 0;
  const positionValue = isC ? -3.5 : isPF ? -1 : 0;
  const winning = (teamWinPct - 0.5) * 8;

  // Recruit pedigree: national (RSCI) ranking when the sheet supplies one,
  // otherwise incoming rating. Heavy before games, light once production
  // exists — a highly-ranked recruit who plays badly does slide.
  const rsci = num(player.rsci, 0) || null;
  const pedigree = rsci
    ? Math.max(0, 30 - Math.log2(rsci + 1) * 5)
    : (num(player.rating, 70) - 70) * 0.9;

  // Pedigree is a tiebreaker, not a verdict. A recruit ranked 20th who
  // produces will pass one ranked 7th who doesn't, so the pedigree term is
  // both smaller and decays harder as real evidence accumulates, while the
  // production term carries more weight.
  // Production is discounted by the level it was produced against, so a
  // high-major doesn't need gaudy numbers to rank highly and a mid-major
  // does. Ability, pedigree and physical tools are level-independent and
  // are not discounted.
  const level = competitionFactor(player.conference, player);
  const scaledProduction = (production + efficiency + winning) * level;

  // Production counts for less as a player gets older: a freshman's
  // numbers are evidence of upside, a senior's are close to his ceiling.
  const ageDiscount = cls === 'FR' ? 1.0
    : cls === 'SO' ? 0.93
    : cls === 'JR' ? 0.84
    : 0.76;

  // Size is weighted more heavily than before — seven-footers with thin
  // statistical profiles are routinely lottery picks.
  const score = num(player.rating, 70) * 0.62
              + youth
              + sizeEdge * 1.6
              + pedigree * 0.55 * (1 - evidence * 0.85)
              + scaledProduction * evidence * ageDiscount * 1.45;

  // What the pre-draft process did to his stock: combine testing,
  // interviews and team workouts (see draft-cycle.js). Only counts for the
  // draft it happened in — a player who withdrew starts fresh next year.
  const pd = player.predraft;
  const stock = pd && (!opts.draftYear || pd.year === opts.draftYear) ? num(pd.stock) : 0;
  // Big games: performances against ranked teams and in March, measured
  // against the player's own standard (see noteBigGame in the engine).
  // Reset every season.
  const bigGames = num(player.bigGameStock);
  // A deep tournament run (see applyRunStock in the engine).
  const run = num(player.runStock);
  const upside = POTENTIAL_UPSIDE[player.potentialGrade] || 0;
  const intl = internationalUpside(player, pedigree, opts, evidence, production + efficiency);
  const measuredHt = pdm && num(pdm.shoes) > 60 ? num(pdm.shoes) : 0;
  const sg = smallGuardPenalty(player, cls, evidence, measuredHt);
  const smallGuard = sg.penalty;
  const tools = physicalTools(player, cls, measuredHt, production + efficiency, pdm ? player.predraft : null);

  // Low usage is judged on real evidence only.
  const usagePenalty = lowUsage * evidence;
  // A mid-major needs exceptional numbers to be a first-round pick: scouts
  // don't take good production against weaker teams at face value, so the
  // discount above isn't the whole of it. Exceptional production (a top-ten
  // pick's line from a power conference) clears it; a top national recruit
  // keeps part of his billing. Pros and the power six are exempt.
  const midMajorPenalty = midMajorDiscount(player, production + efficiency, evidence);
  // A player who gives you the same thing every night is worth more to a
  // front office than one with the same average built from big nights and
  // bad ones; the read firms up as the games pile up.
  const cons = consistencyOf(player);
  const consistency = cons != null ? (cons - 50) * 0.10 * (0.4 + 0.6 * evidence) : 0;
  return { score: score + stock + bigGames + run + upside + tools + intl + positionValue + consistency - usagePenalty - midMajorPenalty - smallGuard, smallGuard, floorPick: sg.floorPick, tools, consistency, upside, intl, positionValue, usagePenalty, midMajorPenalty, gp, evidence, youth, sizeEdge, production, efficiency, winning, pedigree, level, stock, bigGames };
}

// Ranks a list of players. `winPctFor` maps a school name to that team's
// win percentage; pass a function so callers can source it however they
// like (live team objects in-season, archived history at draft time).
// The draft's age limit: a player must be 19 by the end of the draft
// year, so the youngest in the 2029 draft was born in 2010. A player with
// no birthdate on file is assumed old enough.
function birthYear(p) {
  const m = String((p && p.dob) || '').match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}
function ageEligible(p, draftYear) {
  const y = birthYear(p);
  return !y || !draftYear || y <= draftYear - 19;
}

function buildBigBoard(players, winPctFor, limit = 60, opts = {}) {
  const getWinPct = typeof winPctFor === 'function' ? winPctFor : () => 0.5;
  return players
    .filter(p => ageEligible(p, opts.draftYear))
    .map(p => {
      const parts = scoreProspect(p, getWinPct(p.school), opts);
      return { player: p, ...parts };
    })
    // A prospect needs either a real role this season or genuine ability.
    // Without a minutes floor the board fills up with deep-bench players
    // whose per-40 rates are extrapolation artefacts.
    .filter(x => {
      const st = x.player.stats || {};
      const totalMin = num(st.mpg) * (st.gp || 0);
      const hasRole = totalMin >= 250 || num(st.mpg) >= 14;
      // A teenage pro barely plays against men; scouts watch every
      // draft-eligible one anyway, so they're always on the board.
      // A player the roster sheet's script puts in this draft is on the
      // board however little he played (opts.keep says who), or a benched
      // one would never be drafted.
      return hasRole || num(x.player.rating, 0) >= 82 || x.player.isPro || !!(opts.keep && opts.keep(x.player));
    })
    .sort((a, b) => b.score - a.score)
    .map((x, i, all) => {
      // In a thin class, teams swing for the international upside.
      if (i === 0) {
        const top = all.filter(e => !e.player.isPro).slice(0, 8);
        const strength = top.reduce((n, e) => n + e.score, 0) / Math.max(1, top.length);
        // Judged on how much of a season there is to go on: in November
        // every class looks thin.
        const seen = top.reduce((n, e) => n + e.evidence, 0) / Math.max(1, top.length);
        all.weakBonus = Math.max(0, Math.min(12, (WEAK_DRAFT_REF - strength) * 0.8)) * seen * seen;
      }
      if (x.player.isPro && all.weakBonus) { x.score += all.weakBonus; x.intl += all.weakBonus; }
      return x;
    })
    .sort((a, b) => b.score - a.score)
    .map(stashPlacement(opts.draftYear))
    .sort((a, b) => b.score - a.score)
    .map(pedigreePlacement(opts.draftYear))
    .sort((a, b) => b.score - a.score)
    .map(smallGuardPlacement())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// A top recruit who was only decent as a freshman is still talked about near
// where he came in: scouts don't drop a top-ten name to the second round
// over a quiet but respectable season. [RSCI up to, board spot he holds]
const PEDIGREE_SPOTS = [[5, 12], [8, 16], [12, 19], [16, 24], [20, 28]];
function pedigreePlacement(draftYear) {
  let scores = null;
  return (x, i, all) => {
    if (!scores) scores = all.map(e => e.score);
    const p = x.player, st = p.stats || {};
    const rsci = num(p.rsci, 0);
    const spot = rsci > 0 && PEDIGREE_SPOTS.find(s => rsci <= s[0]);
    if (!spot || p.isPro || x.floorPick || (p.draftClass || p.class) !== 'FR') return x;
    // Decent means a real role and numbers that don't argue against him.
    if (!(num(st.gp) >= 15 && num(st.mpg) >= 22 && num(st.ppg) >= 9 && num(st.bpm) >= 1.5)) return x;
    if (all.length < spot[1] + 5) return x;
    // A bad pre-draft process can still cost him some of that.
    const pd = p.predraft && (!draftYear || p.predraft.year === draftYear) ? p.predraft : null;
    const score = scores[spot[1] - 1] - 0.05 - rsci * 0.01 + Math.min(0, pd ? num(pd.stock) : 0) * 0.5;
    return score > x.score ? { ...x, score, pedigreeLift: score - x.score } : x;
  };
}

// Board tiers follow the talent in the class, not fixed spots: how far a
// prospect stands above the 30th name decides his tier, so one year has
// several franchise players and another has none.
const TIER_GAPS = [[27, 'Franchise talent', 4], [19, 'All-Star upside', 8], [11, 'Starter upside', 20]];
function boardTiers(entries) {
  const list = entries.map((e, i) => ({ e, rank: i + 1 }));
  const has = list.length >= 30 && list.every(x => Number.isFinite(x.e.score));
  const ref = has ? list[29].e.score : 0;
  const names = [];
  let level = 0, count = 0;
  return list.map(x => {
    let name;
    if (x.rank > 60) name = 'Watch list';
    else if (x.rank > 30) name = 'Second round';
    else {
      // Never climbs back up: a tier closes once someone falls short of it.
      while (level < TIER_GAPS.length && (!has || x.e.score - ref < TIER_GAPS[level][0] || count >= TIER_GAPS[level][2])) { level++; count = 0; }
      count++;
      name = level < TIER_GAPS.length ? TIER_GAPS[level][1] : x.rank <= 14 ? 'Rest of the lottery' : 'First round';
    }
    if (name !== 'Watch list' && !names.includes(name)) names.push(name);
    return { rank: x.rank, name, label: name === 'Watch list' ? '' : 'Tier ' + (names.indexOf(name) + 1) };
  });
}

// Raw but gifted: young, long or explosive, and not yet an efficient player.
// Some team will talk itself into him on draft night.
function flawedUpside(entry) {
  const p = entry.player, st = p.stats || {};
  const cls = p.draftClass || p.class;
  if (p.isPro || (cls !== 'FR' && cls !== 'SO') || num(st.gp) < 15) return false;
  const ht = parseHeightInches(p.ht), ws = parseHeightInches(p.wingspan);
  const gifted = entry.tools > 0 || num(p.athleticism) >= 82 || (ht && ws && ws - ht >= 3);
  const ts = num(st.tsPct);
  return !!gifted && num(st.ppg) >= 9 && ts > 0 && ts < 0.53;
}

// A small guard who hasn't made his case sits no higher than the end of
// the lottery (15th) or the start of the second round (31st), in the order
// his score had him.
function smallGuardPlacement() {
  let open = null;
  const seen = {};
  return (x, i, all) => {
    if (!open) open = all.filter(e => !e.floorPick).map(e => e.score);
    if (!x.floorPick || open.length < x.floorPick + 5) return x;
    const above = seen[x.floorPick] = (seen[x.floorPick] || 0) + 1;
    const cap = open[x.floorPick - 2] - 0.05 - (above - 1) * 0.45;
    return x.score <= cap ? x : { ...x, smallGuard: x.smallGuard + (x.score - cap), score: cap };
  };
}

// The older professionals teams draft and leave overseas: their club
// numbers never match a college senior's, so in the draft they're
// expected to go, they hold the second-round spot scouts have them in.
// Workouts still move them up or down from there.
function stashPlacement(draftYear) {
  return (x, i, all) => {
    const p = x.player;
    if (!p.stashRank || p.stashYear !== draftYear || all.length < p.stashRank + 15) return x;
    const score = all[p.stashRank - 1].score + (x.stock || 0) * 0.6 + num(p.breakout);
    return { ...x, score, intl: x.intl + (score - x.score) };
  };
}
// What the domestic top eight of a typical class scores (measured on the
// live universe): below it, the class is thin.
const WEAK_DRAFT_REF = 136;

// A short, human-readable read on what drives a prospect's stock. Derived
// from the same components as the score so it can't contradict the number.
function scoutingTags(entry) {
  const tags = [];
  const p = entry.player;
  const st = p.stats || {};
  const guard = /^(PG|SG|CG|G)$/i.test(String(p.pos || ''));
  if (entry.tools >= 5) tags.push('Upside bet: elite physical tools');
  else if (entry.sizeEdge >= 4) tags.push('Elite positional size');
  else if (entry.smallGuard > 0 || isSmallGuard(p)) tags.push(entry.floorPick ? 'Small guard' : 'Small guard, elite production');
  else if (entry.sizeEdge <= -3) tags.push('Undersized for position');
  if (num(st.gp) >= 5) {
    if (/^(PF|C|F\/C)$/i.test(String(p.pos || '')) && (num(st.astPct) >= 16 || num(st.apg) >= 3)) tags.push('Playmaking big');
    if (flawedUpside(entry)) tags.push('Raw, high ceiling');
    if (num(st.bpm) >= 10) tags.push('Dominant two-way impact');
    if (num(st.p40ast) >= 6 && !tags.includes('Playmaking big')) tags.push('Advanced playmaker');
    if (num(st.p40blk) >= 2.5) tags.push('Rim protector');
    if (num(st.threePPct) >= 0.38 && num(st.threePa) >= 3) tags.push('Knockdown shooter');
    if (num(st.p40stl) >= 2.5) tags.push('Disruptive defender');
    if (num(st.p40pts) >= 25) tags.push('Go-to scorer');
    if (num(st.tsPct) >= 0.62) tags.push('Highly efficient scorer');
    if (num(st.p40reb) >= (guard ? 8 : 11)) tags.push(guard ? 'Rebounds his position' : 'Elite rebounder');
    if (num(st.rimPct) >= 0.7 && num(st.rimA) >= 3) tags.push('Finishes everything at the rim');
    if (num(st.tsPct) > 0 && num(st.tsPct) < 0.5) tags.push('Efficiency concerns');
    if (num(st.threePPct) > 0 && num(st.threePPct) < 0.29 && num(st.threePa) >= 2.5) tags.push('Jumper is the swing skill');
    if (guard && num(st.rpg) < 2) tags.push('Little help on the glass');
    if (entry.pedigree >= 20 && entry.production < 8) tags.push('Pedigree over production');
  }
  if ((p.draftClass || p.class) === 'FR') tags.push('Young for the class');
  return tags.slice(0, 4);
}

const DraftCore = { boardTiers, flawedUpside, isSmallGuard, smallGuardCase, physicalTools, midMajorDiscount, consistencyOf, internationalUpside, birthYear, ageEligible, PRO_LEVEL, parseHeightInches, scoreProspect, competitionFactor, POWER_SIX, STRONG_MID, buildBigBoard, scoutingTags, CLASS_YOUTH, POS_SIZE_TARGET };

if (typeof module !== 'undefined' && module.exports) module.exports = DraftCore;
else if (typeof window !== 'undefined') window.DraftCore = DraftCore;
