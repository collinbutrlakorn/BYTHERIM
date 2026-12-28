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

// Small guards who stayed in school: the league rarely spends a lottery
// pick on a junior or senior under 6'2". Only a truly elite season buys
// some of it back.
const SMALL_GUARD = { JR: 10, SR: 15, GR: 17 };
function smallGuardPenalty(player, cls, dominance) {
  if (player.isPro || !/^(PG|SG|CG|G)$/i.test(String(player.pos || ''))) return 0;
  const h = parseHeightInches(player.ht);
  if (!h || h >= 74) return 0;
  const base = SMALL_GUARD[cls] || 0;
  const bpm = num((player.stats || {}).bpm);
  return dominance >= 44 && bpm >= 11 ? base * 0.5 : base;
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
  const hIn = pdm && num(pdm.shoes) > 60 ? num(pdm.shoes) : parseHeightInches(player.ht);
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
  const upside = POTENTIAL_UPSIDE[player.potentialGrade] || 0;
  const intl = internationalUpside(player, pedigree, opts, evidence, production + efficiency);
  const smallGuard = smallGuardPenalty(player, cls, production + efficiency);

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
  return { score: score + stock + bigGames + upside + intl + positionValue + consistency - usagePenalty - midMajorPenalty - smallGuard, smallGuard, consistency, upside, intl, positionValue, usagePenalty, midMajorPenalty, gp, evidence, youth, sizeEdge, production, efficiency, winning, pedigree, level, stock, bigGames };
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
    .slice(0, limit);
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
  if (entry.sizeEdge >= 4) tags.push('Elite positional size');
  else if (entry.sizeEdge <= -3) tags.push('Undersized for position');
  if (p.class === 'FR') tags.push('Young for the class');
  if (num(st.tsPct) >= 0.60) tags.push('Highly efficient scorer');
  else if (num(st.tsPct) > 0 && num(st.tsPct) < 0.48) tags.push('Efficiency concerns');
  if (num(st.p40ast) >= 6) tags.push('Advanced playmaker');
  if (num(st.p40blk) >= 2.5) tags.push('Rim protector');
  if (num(st.p40stl) >= 2.5) tags.push('Disruptive defender');
  if (num(st.threePPct) >= 0.38 && num(st.threePa) >= 3) tags.push('Floor spacer');
  if (num(st.p40reb) >= 11) tags.push('Elite rebounder');
  if (entry.pedigree >= 20 && entry.production < 8) tags.push('Pedigree over production');
  const cons = consistencyOf(p);
  if (cons != null && cons >= 78) tags.push('Highly consistent');
  else if (cons != null && cons <= 22) tags.push('Boom-or-bust');
  return tags.slice(0, 4);
}

const DraftCore = { midMajorDiscount, consistencyOf, internationalUpside, birthYear, ageEligible, PRO_LEVEL, parseHeightInches, scoreProspect, competitionFactor, POWER_SIX, STRONG_MID, buildBigBoard, scoutingTags, CLASS_YOUTH, POS_SIZE_TARGET };

if (typeof module !== 'undefined' && module.exports) module.exports = DraftCore;
else if (typeof window !== 'undefined') window.DraftCore = DraftCore;
