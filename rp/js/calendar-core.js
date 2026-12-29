// ============================================================
// Calendar: real dates for the simulated weeks.
//
// Everything hangs off Selection Sunday, the third Sunday of March, and
// counts back one week at a time through the regular season, so a 19-week
// schedule tips off at the end of October. Each game gets its own day in
// its week. Pure logic — no DOM.
// ============================================================
(function () {
  const DAY = 864e5;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // `season` is the year the season starts in: 2028 for 2028-29.
  function selectionSunday(season) {
    const march = Date.UTC(season + 1, 2, 1);
    return march + (((7 - new Date(march).getUTCDay()) % 7) + 14) * DAY;
  }
  // Monday of week 1.
  const openingDay = (season, weeks) => selectionSunday(season) - 6 * DAY - (weeks || 19) * 7 * DAY;
  const weekStart = (season, week, weeks) => openingDay(season, weeks) + (Math.max(1, week) - 1) * 7 * DAY;

  const short = t => { const d = new Date(t); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  const long = t => `${DAYS[new Date(t).getUTCDay()]}, ${short(t)}`;
  function range(a, b) {
    const x = new Date(a), y = new Date(b);
    return x.getUTCMonth() === y.getUTCMonth() ? `${short(a)}–${y.getUTCDate()}` : `${short(a)} – ${short(b)}`;
  }
  const weekRange = (season, week, weeks) => { const s = weekStart(season, week, weeks); return range(s, s + 6 * DAY); };

  function hash(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  const gameId = g => `${g.home}|${g.away}`;

  // Days (0 = Monday) for one week's games. A school never plays twice in a
  // day; its two games fall midweek and on the weekend where they can, and a
  // multi-team event runs on back-to-back days.
  function weekDays(games) {
    const out = new Map(), busy = {};
    const used = s => busy[s] || (busy[s] = new Set());
    const take = (g, day) => { out.set(gameId(g), day); used(g.home).add(day); used(g.away).add(day); };
    // An event's later rounds are only drawn once the earlier ones are
    // played, so its first days are held for its teams from the start.
    games.filter(g => g.mte).forEach(g => {
      take(g, Math.min(4, Math.max(1, g.mteRound || 1) - 1));
      [0, 1, 2].forEach(d => { used(g.home).add(d); used(g.away).add(d); });
    });
    games.filter(g => !g.mte).forEach(g => {
      const h = hash(gameId(g));
      const mid = [1, 2, 3], end = [5, 6, 4];
      const rot = (list, n) => list.map((_, i) => list[(i + n) % list.length]);
      const a = used(g.home), b = used(g.away);
      const hasMid = s => mid.some(d => s.has(d));
      const midFirst = hasMid(a) || hasMid(b) ? false : (h & 1) === 0;
      const slow = rot(mid, (h >>> 3) % 2), fast = rot(end, (h >>> 5) % 2);
      const order = midFirst ? slow.concat(fast, 0) : fast.concat(slow, 0);
      const day = order.find(d => !a.has(d) && !b.has(d));
      take(g, day === undefined ? 0 : day);
    });
    return out;
  }

  // Postseason days, counted from Selection Sunday.
  const NCAA_OFFSETS = [4, 6, 11, 13, 20, 22];     // Round of 64 ... title game
  const ncaaDate = (season, round) => selectionSunday(season) + (round < 0 ? 2 : NCAA_OFFSETS[Math.min(round, 5)]) * DAY;
  // Conference tournaments end on the Saturday before Selection Sunday.
  const confDate = (season, fromEnd) => selectionSunday(season) - (1 + Math.max(0, fromEnd)) * DAY;

  const api = { DAY, selectionSunday, openingDay, weekStart, weekRange, range, short, long, weekDays, gameId, ncaaDate, confDate };
  if (typeof window !== 'undefined') window.CalendarCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
