// ============================================================
// Transfer and eligibility rules (the Protect College Sports Act):
//
//   - Five seasons, counted from high school graduation. A redshirt or a
//     year sat out uses one of the five.
//   - One free transfer. Another one costs a season on the bench, and that
//     season still counts.
//   - A second free transfer for the fifth season, and a free one when the
//     head coach leaves.
//   - Coming from a junior college isn't a transfer under the rule.
//
// Also where junior-college players come from. Pure functions; the engine
// supplies the players (rp/js/engine.js).
// ============================================================
(function (root) {
  const SEASONS = 5;
  const STEP = { FR: 1, SO: 2, JR: 3, SR: 4, GR: 5 };

  // Seasons used, this one included.
  function seasonsUsed(p) {
    const at = STEP[String((p && p.class) || '').toUpperCase()] || 2;
    return Math.min(SEASONS, at + ((p && p.redshirts) || []).length);
  }
  const hasSeasonLeft = p => seasonsUsed(p) < SEASONS;
  // Moves between four-year schools so far.
  const movesUsed = p => Math.max(0, ((p && p.collegeHistory) || []).length - 1);

  // What a transfer now would cost him.
  function ruleFor(p, opts = {}) {
    if (movesUsed(p) === 0) return { free: true, why: 'First transfer' };
    if (seasonsUsed(p) === SEASONS - 1) return { free: true, why: 'Fifth-season transfer' };
    if (opts.coachLeft) return { free: true, why: 'Coach left' };
    return { free: false, why: 'Sits out a season' };
  }

  // How likely a senior with a season left is to use it: regulars mostly
  // do, the end of the bench mostly graduates.
  function fifthYearChance(p) {
    if (!hasSeasonLeft(p)) return 0;
    const mpg = parseFloat(p.stats && p.stats.mpg) || 0;
    return mpg >= 25 ? 0.6 : mpg >= 15 ? 0.48 : mpg >= 8 ? 0.28 : 0.1;
  }

  const JUCOS = ['Indian Hills CC', 'Northwest Florida State', 'Vincennes', 'Salt Lake CC', 'South Plains', 'Hutchinson CC', 'Chipola',
    'John A. Logan', 'Barton CC', 'Triton', 'Snow College', 'Southern Idaho', 'Odessa College', 'Trinity Valley CC', 'Moberly Area CC',
    'Ranger College', 'Daytona State', 'Cowley College', 'Butler CC', 'Kilgore College', 'Shelton State', 'Wabash Valley', 'Coffeyville CC',
    'Dodge City CC', 'Tallahassee State', 'State Fair CC', 'McLennan CC', 'Casper College'];

  // Portal grade for a school's offseason: everyone it added (transfers and
  // signees), less a part of what it lost.
  const worth = r => Math.pow(Math.max(0, (parseFloat(r) || 0) - 60) / 10, 2.2);
  function haul(ins, recruits, outs) {
    const sum = list => list.reduce((n, x) => n + worth(x.rating), 0);
    return Math.round((sum(ins) + sum(recruits) * 0.9 - sum(outs) * 0.6) * 10) / 10;
  }

  const api = { SEASONS, seasonsUsed, hasSeasonLeft, movesUsed, ruleFor, fifthYearChance, JUCOS, haul };
  root.TransferCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
