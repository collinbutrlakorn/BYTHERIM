// Runs every check. From the rp/ directory:   node tests/run-all.js
const { execFileSync } = require('child_process');
const path = require('path');

const TESTS = ['no-duplicate-members.js', 'league-stats.js', 'torvik-bpm.js', 'season-cycle.js', 'postseason.js', 'team-pages.js', 'live-games.js', 'big-games.js', 'watch-weeks.js', 'day-sim.js', 'draft-cycle.js', 'shots-and-draft.js', 'twok.js', 'hs-season.js', 'prep-season.js', 'prestige.js', 'recruit-gen.js', 'recruit-quota.js', 'recruit-live.js', 'recruit-stats.js', 'summer-circuit.js', 'club-season.js', 'portal-room.js', 'transfer-rules.js', 'injuries.js', 'awards-events.js', 'autosave.js', 'admin-page.js', 'cloud.js', 'draft-and-save.js', 'nba-lottery.js', 'save-integrity.js', 'rp-integration.js', 'rp-pages.js', 'recruiting-page.js', 'recruiting-branding.js', 'recruiting-mobile.js', 'site-pages.js', 'site-content.js', 'compliance.js', 'leaders.js', 'player-makeup.js', 'script-players.js', 'league-page.js', 'nba-rp.js', 'graphics-page.js', 'stats-updater.js'];
let failed = 0;

TESTS.forEach(t => {
  console.log('\n=== ' + t + ' ===');
  try {
    execFileSync(process.execPath, [path.join(__dirname, t)], { stdio: 'inherit' });
  } catch (e) {
    failed++;
    console.error('*** ' + t + ' FAILED ***');
  }
});

console.log('\n' + (failed ? `${failed} of ${TESTS.length} suites failed.` : `All ${TESTS.length} suites passed.`));
process.exit(failed ? 1 : 0);
