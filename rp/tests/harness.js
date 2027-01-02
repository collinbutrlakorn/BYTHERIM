// Shared test harness. Boots the simulation in a headless DOM with the
// real ncaa.html, so tests exercise the same markup the browser loads.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const RP = path.join(__dirname, '..');
const JS = path.join(RP, 'js');

const SCRIPTS = ['teams-master.js', 'roster-gen.js', 'prestige.js', 'calendar-core.js', 'schedule-core.js', 'game-core.js',
  'tournament-core.js', 'draft-core.js', 'coach-core.js', 'development-core.js',
  'nba-core.js', 'draft-cycle.js', 'cutscene.js', 'live-core.js', 'court.js', 'gamecenter.js', 'recruit-gen.js', 'offer-core.js', 'recruit-live.js', 'torvik-bpm.js', 'summer-core.js', 'leaders-core.js', 'player-core.js', 'script-core.js', 'club-season.js', 'nil-core.js', 'transfer-core.js', 'portal-board.js', 'trapezoid.js', 'injury-core.js', 'recruit-sheet.js', 'roster-sheet.js', 'hs-season.js', 'intl-core.js', 'prep-core.js', 'scout-core.js', 'profile.js', 'engine.js', 'season-views.js', 'ui.js'];

// opts.roster / opts.recruits / opts.coaches are CSV strings; omit one to
// simulate that sheet being unavailable.
function boot(opts = {}) {
  const html = fs.readFileSync(path.join(RP, 'ncaa.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only' });
  const w = dom.window;
  // getInternalVMContext is jsdom's supported way to run scripts against a
  // window created with runScripts: 'outside-only'. vm.createContext(window)
  // only worked on older jsdom releases and throws on current ones.
  const ctx = dom.getInternalVMContext();

  w.confirm = () => true;
  w.__BTR_NO_CUTSCENES = true;   // cutscenes are for people, not tests
  w.__BTR_AUTO_DRAFT = true;     // no Draft RP tab to hand off to: run the draft cycle in place
  w.__BTR_AUTO_SUMMER = true;    // nor a Recruiting page: play the summer here, a step per Continue
  w.alert = () => {};
  const store = {};
  Object.defineProperty(w, 'localStorage', {
    value: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    configurable: true
  });

  w.fetch = (url) => {
    const pick = url.includes('1430573464') ? opts.coaches
      : url.includes('vTWvXoq') ? opts.recruits
      : opts.roster;
    if (pick === undefined) return Promise.resolve({ ok: false, text: () => Promise.resolve('') });
    return Promise.resolve({ ok: true, text: () => Promise.resolve(pick) });
  };

  SCRIPTS.forEach(f => {
    const full = path.join(JS, f);
    if (fs.existsSync(full)) vm.runInContext(fs.readFileSync(full, 'utf8'), ctx, { filename: f });
  });

  return { dom, window: w, Sim: w.SimEngine };
}

// Plays a full regular season plus postseason.
async function playSeason(Sim, guard = 90) {
  let i = 0;
  while (!Sim.state.ncaaDone && i < guard) { await Sim.simulateWeek(); i++; }
  return Sim.state.ncaaDone;
}

// Walks every offseason stage, rolling into the next season.
// The summer circuit takes a click per step, so the offseason is walked
// until the new season starts, plus one more click (the season's first
// week), as it always was.
async function playOffseason(Sim) {
  let guard = 0;
  while (Sim.state.ncaaDone && guard++ < 40) await Sim.simulateWeek();
  await Sim.simulateWeek();
}

let passed = 0;
function ok(cond, msg) {
  if (!cond) throw new Error('FAILED: ' + msg);
  passed++;
  console.log('  ok  ' + msg);
}
function summary() { return passed; }

module.exports = { boot, playSeason, playOffseason, ok, summary, RP, JS };
