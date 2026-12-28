// ============================================================
// Who owns which NBA draft pick, 2029-2033.
//
// Transcribed from RealGM's future draft ledger as of December 2026,
// including the Clippers' and Bucks' forfeited picks. Every team owns
// its own picks outside these rules.
//
// Each rule pools some picks, sorts them best first, and hands them out
// in order. A name is a team's own pick that year; "@x" holds a pick for
// a later rule. A third item applies the rule only when that team's pick
// lands in a range: [team, from, to, round].
// No DOM access — testable in Node.
// ============================================================

(function () {
  const w = s => s.split(' ');
  const s = (refs, to, when) => ({ refs: w(refs), to: w(to), when });
  const gift = (team, to, when) => s(team, to, when);   // one pick changes hands
  const void_ = team => ({ void: team });               // forfeited

  const RULES = {
    '2029-1': [
      s('BOS POR MIL', 'POR WAS POR'),
      gift('NYK', 'BKN'),
      s('UTA CLE MIN', 'UTA UTA @u', ['MIN', 6, 32]),
      s('UTA CLE', 'UTA @u', ['MIN', 1, 5]),
      s('CHA @u', 'CHA PHX'),                            // Phoenix takes the lesser of Charlotte's two
      s('DAL HOU PHX', 'HOU HOU NOP'),
      gift('LAL', 'DAL'),
      gift('DEN', 'OKC', ['DEN', 6, 32]),
      void_('IND'),                                      // the Clippers' pick from Indiana
      s('PHI LAC', 'PHI LAC', ['LAC', 4, 32]),
      s('MEM ORL', 'MEM ORL', ['ORL', 3, 32])
    ],
    '2029-2': [
      s('ATL MIA', 'CHA OKC'), gift('CLE', 'ATL'), gift('BOS', 'OKC'),
      gift('DAL', 'BKN'), gift('GSW', 'BKN'), gift('MEM', 'BKN'),
      gift('DEN', 'CHA'),
      gift('MIN', 'CHA', ['MIN', 6, 32, 1]), gift('MIN', 'UTA', ['MIN', 1, 5, 1]),
      s('DET MIL NYK', 'DET DET CHI'),
      gift('HOU', 'MEM'), gift('LAL', 'MEM'), gift('POR', 'MEM'), gift('ORL', 'MEM', ['ORL', 1, 2, 1]),
      s('IND WAS', 'IND POR'),
      gift('LAC', 'SAS'), gift('NOP', 'SAS'), gift('PHX', 'NYK'), gift('SAC', 'NYK')
    ],
    '2030-1': [
      s('SAS DAL', '@a @b', ['MIN', 2, 32]),
      s('@a MIN', '@c @m', ['MIN', 2, 32]),
      s('@c @b', 'SAS DAL', ['MIN', 2, 32]),
      gift('@m', 'MIN', ['MIN', 2, 32]),
      s('CHA @m', 'CHA MIN', ['MIN', 2, 32]),
      s('SAS DAL', 'SAS DAL', ['MIN', 1, 1]),
      gift('GSW', 'MEM', ['GSW', 21, 32]),
      void_('LAC'),
      s('UTA LAL', 'UTA LAL'),
      s('PHX WAS', 'WAS @l'), s('MEM @l', 'MEM PHX'),
      gift('ORL', 'MEM'),
      s('MIL POR', 'POR @k'), s('MIA @k', 'MIL MIA')
    ],
    '2030-2': [
      gift('ATL', 'OKC'), gift('NYK', 'ATL'), gift('PHI', 'NYK'),
      gift('BOS', 'BKN'), gift('CHA', 'BOS', ['CHA', 56, 64]),
      s('PHX POR', '@m WAS'), s('@m WAS', 'BOS PHI'),
      gift('DAL', 'BKN'), gift('LAL', 'BKN'),
      s('UTA LAC', 'CHA UTA'),
      s('CHI IND', 'CHI IND'),
      gift('CLE', 'SAS'),
      s('DEN HOU MIA', 'MEM OKC OKC'),
      gift('GSW', 'MEM', ['GSW', 1, 20, 1]),
      gift('MEM', 'MIN', ['MEM', 51, 64]),
      gift('MIN', 'SAC'), gift('SAC', 'SAS'),
      gift('MIL', 'ORL'), s('ORL NOP', 'ORL NOP'),
      gift('TOR', 'LAC')
    ],
    '2031-1': [
      gift('NYK', 'BKN'), void_('LAC'), gift('CLE', 'LAC'), gift('TOR', 'LAC'),
      gift('LAL', 'UTA'), gift('PHX', 'MEM'),
      void_('MIL'), gift('MIA', 'MIL'),
      gift('MIN', 'SAC'), s('SAS SAC', 'SAS SAC'),
      gift('PHI', 'BOS')
    ],
    '2031-2': [
      s('ATL HOU', 'OKC HOU', ['HOU', 31, 55]),
      gift('ATL', 'OKC', ['HOU', 56, 64]), gift('HOU', 'BOS', ['HOU', 56, 64]),
      s('CLE BOS', 'UTA BOS'),
      gift('LAL', 'BKN'),
      gift('MIL', 'CHA'), gift('PHX', 'CHA'),
      s('GSW MIN', 'CHI DET'),
      gift('DEN', 'CHI'), gift('NYK', 'CHI'), gift('SAC', 'DEN'),
      gift('DAL', 'DET'), gift('DET', 'OKC'),
      s('IND MIA', 'WAS @l'), s('MEM @l', 'MEM IND'),
      gift('WAS', 'LAL'),
      s('NOP ORL', 'ORL OKC'), gift('TOR', 'NOP')
    ],
    '2032-1': [ void_('LAC'), void_('MIL'), gift('DEN', 'BKN') ],
    '2032-2': [
      gift('ATL', 'OKC'), gift('LAL', 'OKC'), gift('WAS', 'LAL'),
      gift('DEN', 'BKN'), gift('MIA', 'BKN'), gift('TOR', 'BKN'),
      gift('MIL', 'CHA'), gift('MIN', 'CHA'),
      s('HOU PHX', 'CHI @p'), s('@p NOP', 'PHX NOP'),
      gift('CLE', 'UTA'),
      s('MEM PHI', '@m PHI'), s('@m UTA', 'MEM WAS'),
      gift('DAL', 'NYK'),
      gift('GSW', 'MEM', ['GSW', 51, 64]),
      gift('SAC', 'LAC')
    ],
    '2033-1': [
      void_('LAC'), gift('TOR', 'LAC'), gift('LAL', 'UTA'), gift('MIA', 'MIL'),
      gift('MIN', 'CHA'), gift('PHX', 'CHA')
    ],
    '2033-2': [
      gift('SAC', 'ATL'), gift('HOU', 'CHA'), gift('MIN', 'CHA'), gift('DAL', 'WAS'),
      gift('OKC', 'MEM'), gift('WAS', 'MEM'), gift('MIA', 'MIL'),
      gift('PHX', 'NYK'), gift('NOP', 'PHX'), gift('TOR', 'LAC')
    ]
  };

  // Ownership for one round. `order` is the team ids in draft order, `start`
  // the overall number of the first of them, `firstPos` each team's place in
  // round one. Returns { originalTeam: owner }, null for a forfeited pick.
  function resolve(year, round, order, start = 1, firstPos = null, extra = []) {
    const pos = {};
    order.forEach((t, i) => { pos[t] = start + i; });
    const first = firstPos || (round === 1 ? pos : {});
    const owner = {}, held = {};
    order.forEach(t => { owner[t] = t; });
    const token = ref => (ref[0] === '@' ? held[ref] : ref);
    (RULES[`${year}-${round}`] || []).concat(extra).forEach(rule => {
      if (rule.void) { if (rule.void in owner) owner[rule.void] = null; return; }
      if (rule.when) {
        const [team, lo, hi, r] = rule.when;
        const at = (r === 1 ? first : pos)[team];
        if (at == null || at < lo || at > hi) return;
      }
      const picks = rule.refs.map(token).filter(t => t != null && t in pos).sort((a, b) => pos[a] - pos[b]);
      picks.forEach((t, i) => {
        const dest = rule.to[Math.min(i, rule.to.length - 1)];
        if (dest[0] === '@') held[dest] = t; else owner[t] = dest;
      });
    });
    return owner;
  }

  // Teams whose own pick a rule already spoke for, so a new trade can't
  // promise it twice.
  function encumbered(year, round) {
    const out = new Set();
    (RULES[`${year}-${round}`] || []).forEach(r => {
      if (r.void) out.add(r.void); else r.refs.forEach(t => { if (t[0] !== '@') out.add(t); });
    });
    return out;
  }

  const NBAPicks = { RULES, resolve, encumbered, FIRST: 2029, LAST: 2033 };
  if (typeof module !== 'undefined' && module.exports) module.exports = NBAPicks;
  else if (typeof window !== 'undefined') window.NBAPicks = NBAPicks;
})();
