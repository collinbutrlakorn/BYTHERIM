// Accounts (cloud.js), against an in-memory stand-in for Firebase: sign
// in, the admin list, saves split across documents and put back together,
// draft boards per person, and publishing the official universe.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ok } = require('./harness');

// ---------- a small fake of the Firebase compat API ----------
function fakeFirebase() {
  const store = new Map();
  const merge = (a, b) => {
    const out = { ...(a || {}) };
    Object.keys(b).forEach(k => {
      if (b[k] && b[k].__del) { delete out[k]; return; }
      out[k] = b[k] && b[k].__inc != null ? (Number(out[k]) || 0) + b[k].__inc
        : b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && out[k] && typeof out[k] === 'object' ? merge(out[k], b[k])
        : b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge({}, b[k]) : b[k];
    });
    return out;
  };
  const writes = [];
  let user = null, listener = null;
  const fb = {
    apps: [],
    store, writes,
    initializeApp(cfg) { this.apps.push(cfg); },
    auth: Object.assign(() => ({
      onAuthStateChanged(cb) { listener = cb; setTimeout(() => cb(user), 0); },
      async signInWithPopup() { user = fb._nextUser; await listener(user); },
      async signOut() { user = null; await listener(null); }
    }), { GoogleAuthProvider: function () {} }),
    firestore: Object.assign(() => ({
      settings(s) { fb.settingsUsed = s; },
      doc: p => ({
        async get() {
          if (p === 'config/admins' && fb.failGets > 0) { fb.failGets--; throw Object.assign(new Error('Could not reach Cloud Firestore backend.'), { code: 'unavailable' }); }
          const d = store.get(p); return { exists: !!d, data: () => d };
        },
        async set(data, opts) {
          if (JSON.stringify(data).length > 1048576) throw new Error(`document too large: ${p}`);
          writes.push(p);
          store.set(p, opts && opts.merge ? merge(store.get(p), data) : data);
        },
        async delete() { store.delete(p); }
      })
    }), { FieldValue: { increment: n => ({ __inc: n }), delete: () => ({ __del: true }) } })
  };
  return fb;
}

(async () => {
  const fb = fakeFirebase();
  const ctx = { console, setTimeout, clearTimeout, Blob, Response, TextEncoder, TextDecoder, CompressionStream, DecompressionStream, btoa, atob, Uint8Array,
    localStorage: { _m: new Map(), getItem(k) { return this._m.has(k) ? this._m.get(k) : null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
    firebase: fb, BTR_CLOUD_CONFIG: { apiKey: 'test', projectId: 'bytherim-test' },
    fetch: async url => ({ ok: true, json: async () => ({ from: 'file', url }) }) };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'cloud.js'), 'utf8'), ctx);
  const Cloud = ctx.Cloud;

  ok(await Cloud.init() === true && Cloud.enabled, 'with a config, accounts switch on');
  ok(Cloud.user === null, 'nobody is signed in to start');

  fb._nextUser = { uid: 'u1', email: 'Owner@Example.com', displayName: 'Owner' };
  await Cloud.signIn();
  ok(Cloud.user && Cloud.user.uid === 'u1', 'signing in with Google sets the user');
  ok(Cloud.admin === false, 'not an admin until the admin list says so');
  let threw = false;
  try { await Cloud.publishUniverse('{}'); } catch (e) { threw = true; }
  ok(threw, 'a non-admin cannot publish');

  fb.store.set('config/admins', { emails: ['owner@example.com'] });
  await Cloud.signOut(); await Cloud.signIn();
  ok(Cloud.admin === true, 'an email on the admin list is an admin (case doesn\'t matter)');
  ok(fb.settingsUsed && fb.settingsUsed.experimentalAutoDetectLongPolling === true, 'the database falls back to plain requests on networks that block streaming');
  // A weak connection: the admin lookup fails now and then.
  fb.failGets = 2;
  await Cloud.signOut(); await Cloud.signIn();
  ok(Cloud.admin === true && !Cloud.adminError, 'an admin check that fails twice on a weak connection is tried again, and succeeds');
  fb.failGets = 99;
  await Cloud.signOut(); await Cloud.signIn();
  ok(Cloud.admin === true && Cloud.adminError === true, 'if the database can\'t be reached at all, a device that last found him an admin still treats him as one');
  fb.failGets = 0;
  fb.store.set('config/admins', { emails: ['someone-else@example.com'] });
  await Cloud.signOut(); await Cloud.signIn();
  ok(Cloud.admin === false && !Cloud.adminError, 'and once the list is read again, an account that isn\'t on it is not an admin');
  fb.store.set('config/admins', { emails: ['owner@example.com'] });
  fb.failGets = 99;
  await Cloud.signOut(); await Cloud.signIn();
  ok(Cloud.admin === false && Cloud.adminError === true, 'with nothing remembered and no connection, he isn\'t treated as an admin');
  fb.failGets = 0;
  await Cloud.signOut(); await Cloud.signIn();
  ok(Cloud.admin === true, 'back online, he is again');
  const list = await Cloud.setAdmins(['friend@example.com', ' FRIEND@example.com ', 'not-an-email']);
  ok(list.includes('friend@example.com') && list.includes('owner@example.com') && list.length === 2, 'admins can add others; an admin can\'t remove himself by accident');

  // A save bigger than one document, split and put back together.
  let big = '';
  let seed = 12345;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed.toString(36); };
  for (let i = 0; i < 90000; i++) big += `{"id":"p${i}","s":"${rand()}${rand()}${rand()}${rand()}"},`;
  big = `[${big.slice(0, -1)}]`;
  const meta = await Cloud.putBlob('users/u1/saves/main', big, { summary: 'test' });
  ok(meta.chunks >= 2, `a ${(big.length / 1e6).toFixed(1)} MB save is split across ${meta.chunks} documents, each under Firestore's 1 MB limit`);
  const back = await Cloud.getBlob('users/u1/saves/main');
  ok(back && back.text === big, 'and comes back exactly');
  await Cloud.putBlob('users/u1/saves/main', 'small', {});
  const pieces = [...fb.store.keys()].filter(k => k.startsWith('users/u1/saves/main/chunks/'));
  ok(pieces.length === 1 && !pieces.some(k => k.includes(meta.gen)), 'a new save clears the old pieces');
  ok((await Cloud.getBlob('users/u1/saves/main')).text === 'small', 'and reads back');

  // An upload cut off before it finishes leaves the last save whole.
  const prevMeta = fb.store.get('users/u1/saves/main');
  fb.store.set('users/u1/saves/main/chunks/zzz-0', { d: 'garbage' });   // a half-written new generation
  ok((await Cloud.getBlob('users/u1/saves/main')).text === 'small' && fb.store.get('users/u1/saves/main') === prevMeta, 'an interrupted upload never corrupts the saved copy');
  // Saves written before generations existed still load.
  const legacy = await Cloud.putBlob('users/u1/saves/legacy', 'old save', {});
  const lm = { ...fb.store.get('users/u1/saves/legacy') }; delete lm.gen;
  fb.store.set('users/u1/saves/legacy', lm);
  fb.store.set('users/u1/saves/legacy/chunks/0', fb.store.get(`users/u1/saves/legacy/chunks/${legacy.gen}-0`));
  ok((await Cloud.getBlob('users/u1/saves/legacy')).text === 'old save', 'saves from before read back too');

  // The whole browser save, round-tripped.
  const table = rows => ({ rows: rows.slice(), async toArray() { return this.rows.slice(); }, async clear() { this.rows = []; }, async bulkPut(r) { this.rows.push(...r); } });
  const dbx = { leagueState: table([{ id: 1, currentYear: 2029 }]), teams: table([{ school: 'Duke' }]), players: table([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]),
    async transaction(mode, a, b, c, fn) { return fn(); } };
  await Cloud.uploadSave(dbx, '2029-30 · Week 3');
  dbx.players.rows = []; dbx.leagueState.rows = [{ id: 1, currentYear: 2040 }];
  const got = await Cloud.downloadSave(dbx);
  ok(got.summary === '2029-30 · Week 3' && dbx.players.rows.length === 2 && dbx.leagueState.rows[0].currentYear === 2029, 'a save uploaded from one browser restores exactly in another');

  // Draft boards: one per board key, merged, never clobbering the others.
  await Cloud.setBoard('draft-board-2029', ['x', 'y']);
  await Cloud.setBoard('draft-board-2030', ['z']);
  const data = await Cloud.getUserData();
  ok(data.boards['draft-board-2029'].join() === 'x,y' && data.boards['draft-board-2030'].join() === 'z', 'draft boards are kept per draft year in the account');

  // The official universe: the published one when there is one.
  const fileU = await Cloud.universe('../data/universe.json');
  ok(fileU && fileU.from === 'file', 'before anyone publishes, pages read data/universe.json');
  await Cloud.publishUniverse(JSON.stringify({ version: 1, season: { label: '2029-30' } }));
  const pubU = await Cloud.universe('../data/universe.json');
  ok(pubU && pubU.season && pubU.season.label === '2029-30', 'after an admin publishes, every page reads the published universe');
  // A save uploaded to the repo after that publish takes over, and a later publish wins back.
  const oldFetch = ctx.fetch;
  ctx.fetch = async () => ({ ok: true, json: async () => ({ from: 'file', publishedAt: new Date(Date.now() + 60000).toISOString() }) });
  ok((await Cloud.universe('../data/universe.json')).from === 'file', 'a newer data/universe.json replaces an older publish');
  ctx.fetch = async () => ({ ok: true, json: async () => ({ from: 'file', publishedAt: '2020-01-01T00:00:00.000Z' }) });
  ok((await Cloud.universe('../data/universe.json')).season.label === '2029-30', 'an older file does not override the publish');
  ctx.fetch = oldFetch;

  // Usage counts: daily totals only, once per browser per day for visitors,
  // nothing from admins or browsers that ask not to be tracked.
  {
    const mk = (over = {}) => {
      const fb3 = fakeFirebase();
      const ls = new Map();
      const c = { console, setTimeout: (f) => { c._t = f; return 1; }, clearTimeout() {}, firebase: fb3, BTR_CLOUD_CONFIG: { apiKey: 'test' },
        location: { protocol: 'https:', hostname: 'bytherim.com', pathname: '/rp/ncaa.html' },
        navigator: {}, matchMedia: () => ({ matches: true }),
        localStorage: { getItem: k => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)) }, ...over };
      c.window = c; c.globalThis = c;
      vm.createContext(c);
      vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'cloud.js'), 'utf8'), c);
      return { c, fb3 };
    };
    const { c, fb3 } = mk();
    await c.Cloud.init();
    c.Cloud.countPage();
    c.Cloud.track('rp_sim_week'); c.Cloud.track('rp_sim_week');
    await c.Cloud.flushUsage();
    const day = c.Cloud.usageDay();
    let d = fb3.store.get(`usage/${day}`);
    ok(d && d.views.ncaa_rp === 1 && d.visitors === 1 && d.newVisitors === 1 && d.mobile === 1 && d.events.rp_sim_week === 2 && d.refs.direct === 1,
      'a visit is counted as daily totals: the page, a new visitor on a phone, and what they did');
    c.Cloud._counted = false; c.Cloud.countPage(); await c.Cloud.flushUsage();
    d = fb3.store.get(`usage/${day}`);
    ok(d.views.ncaa_rp === 2 && d.visitors === 1, 'a second page the same day is a view, not another visitor');
    ok(!JSON.stringify(d).includes('@') && !Object.keys(d).some(k => /uid|email|ip/i.test(k)), 'nothing in the totals identifies anyone');
    const dnt = mk({ navigator: { globalPrivacyControl: true } });
    await dnt.c.Cloud.init(); dnt.c.Cloud.countPage(); await dnt.c.Cloud.flushUsage();
    ok(!dnt.fb3.store.has(`usage/${day}`), 'Global Privacy Control / Do Not Track: not counted');
    const local = mk({ location: { protocol: 'http:', hostname: 'localhost', pathname: '/' } });
    await local.c.Cloud.init(); local.c.Cloud.countPage(); await local.c.Cloud.flushUsage();
    ok(!local.fb3.store.has(`usage/${day}`), 'a copy of the site opened locally isn\'t counted');
    const adm = mk();
    adm.fb3.store.set('config/admins', { emails: ['boss@example.com'] });
    adm.fb3._nextUser = { uid: 'a1', email: 'boss@example.com' };
    await adm.c.Cloud.init(); await adm.c.Cloud.signIn(); adm.c.Cloud._counted = false; adm.c.Cloud.countPage(); await adm.c.Cloud.flushUsage();
    ok(!adm.fb3.store.has(`usage/${day}`), 'admins aren\'t counted');
    fb.store.set(`usage/${day}`, { visitors: 3 });
    const rep = await Cloud.usage(7);
    ok(rep.length === 7 && rep[0].day === day && rep[0].visitors === 3, 'the admin report reads the last days of totals');
    const rules = fs.readFileSync(path.join(__dirname, '..', '..', 'firestore.rules'), 'utf8');
    ok(/match \/usage\/\{day\}/.test(rules) && /allow read: if isAdmin\(\);/.test(rules), 'the database rules let only admins read the totals');
  }

  // Without a config, nothing changes.
  const ctx2 = { console, setTimeout, BTR_CLOUD_CONFIG: null, fetch: ctx.fetch };
  ctx2.globalThis = ctx2;
  vm.createContext(ctx2);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'cloud.js'), 'utf8'), ctx2);
  ok(await ctx2.Cloud.init() === false && !ctx2.Cloud.enabled, 'without a config, accounts stay off');
  const u2 = await ctx2.Cloud.universe('../data/universe.json');
  ok(u2 && u2.from === 'file', '...and pages read the universe file as before');

  // Only what the site needs is kept: old copies of a name and email are
  // cleared once, and nothing new is written.
  fb.store.set('users/u2', { email: 'old@example.com', name: 'Old Name', boards: { nba: [1, 2] } });
  fb._nextUser = { uid: 'u2', email: 'u2@example.com', displayName: 'U Two' };
  await Cloud.signOut();
  await Cloud.signInPrompt();   // no page here, so it goes straight to Google
  await new Promise(r => setTimeout(r, 10));
  const scrubbed = fb.store.get('users/u2');
  ok(Cloud.user && Cloud.user.uid === 'u2', 'signing in works through the first-time notice too');
  ok(scrubbed && !('email' in scrubbed) && !('name' in scrubbed) && JSON.stringify(scrubbed.boards) === '{"nba":[1,2]}', 'a name and email once copied into the database are cleared, and the boards are left alone');
  const before = fb.writes.length;
  await Cloud.signOut(); await Cloud.signIn();
  await new Promise(r => setTimeout(r, 10));
  ok(fb.writes.filter((p, i) => i >= before && p === 'users/u2').length === 0, 'once cleared, signing in again writes nothing to the user record');
  fb._nextUser = { uid: 'u3', email: 'new@example.com', displayName: 'New Person' };
  await Cloud.signOut(); await Cloud.signIn();
  await new Promise(r => setTimeout(r, 10));
  const u3 = fb.store.get('users/u3') || {};
  ok(!('email' in u3) && !('name' in u3), 'a new account is never given a copy of its name or email');

  console.log('\nAccounts verified.');
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
