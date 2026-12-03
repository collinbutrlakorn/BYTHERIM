// The Graphics (beta) page: admin-only, hidden from the sitemap, saves to
// an admin-only document, and builds its forms for every look and template.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');
const { ok, RP } = require('./harness');
const ROOT = path.join(RP, '..');

(async () => {
  const raw = fs.readFileSync(path.join(ROOT, 'graphics.html'), 'utf8');
  ok(/<meta name="robots" content="noindex, nofollow">/.test(raw), 'graphics page is noindex');
  ok(!/graphics/.test(fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8')), 'graphics page is not in the sitemap');
  const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  ok(/match \/graphics\/\{document=\*\*\} \{\s*allow read, write: if isAdmin\(\);/.test(rules), 'saved graphics are admin-only in the rules');
  ok(/id: 'graphics', label: 'Graphics'/.test(fs.readFileSync(path.join(ROOT, 'assets/site.js'), 'utf8')), 'Graphics link is in the admin-only menu');

  const html = raw.replace(/<script[\s\S]*?<\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/graphics.html', runScripts: 'outside-only' });
  const w = dom.window, ctx = dom.getInternalVMContext();
  w.__GRAPHICS_NO_AUTOSTART = true;
  w.HTMLCanvasElement.prototype.getContext = () => null; // no canvas in jsdom; drawing is checked in a browser
  w.confirm = () => true;
  let saved = null;
  w.Cloud = { admin: true, user: { email: 'a@b.c' }, getGraphics: async () => null, saveGraphics: async d => (saved = JSON.parse(JSON.stringify(d)), d) };
  ['assets/graphics-draw.js', 'assets/graphics.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
  const G = w.Graphics, D = w.GraphicsDraw;
  ok(D.nbaTeam('LAL') === 'Los Angeles Lakers' && D.nbaTeam('Thunder') === 'OKC Thunder' && D.nbaTeam('Trail Blazers') === 'Portland Trailblazers', 'NBA team names and abbreviations find their logos');
  D.NBA_TEAMS.forEach(t => ok(fs.existsSync(path.join(ROOT, 'nbalogos', t + '.png')), `logo file for ${t}`));
  await G.start({ skipGate: true });
  const body = () => w.document.getElementById('gxBody');
  for (const look of ['nba', 'draft', 'ncaa']) {
    body().querySelector(`[data-set="look"][data-v="${look}"]`).click();
    for (const tpl of ['statline', 'screenshot', 'post', 'awards', 'leaders', 'overlay', 'cover', 'thumb']) {
      if (tpl === 'overlay') body().querySelector('[data-set="tpl"][data-v="statline"]').click();
      if (tpl === 'thumb') body().querySelector('[data-set="tpl"][data-v="cover"]').click();
      body().querySelector(`[data-set="tpl"][data-v="${tpl}"]`).click();
      ok(G.cur.look === look && G.cur.tpl === tpl && body().querySelector(tpl === 'post' ? '#gxForm [data-k="handle"]' : (tpl === 'overlay' || tpl === 'cover' || tpl === 'thumb' || tpl === 'screenshot') ? '#gxForm [data-k="player"]' : '#gxForm [data-k="note"]'), `${look} ${tpl} form builds`);
      if (tpl === 'overlay') ok(G.cur.size === '9x16' && /transparent/.test(body().innerHTML) && !body().querySelector('[data-act="all-sizes"]'), `${look} overlay is 9:16 and transparent`);
      if (tpl === 'cover' || tpl === 'thumb' || tpl === 'screenshot' || tpl === 'post') ok(G.cur.size === '3x4' && body().querySelector('.gx-canvas-wrap.gx-3x4') && body().querySelector('[data-set-select="size"]').value === '3x4', `${look} ${tpl} starts at 3:4, the tile shape of both the TikTok and Instagram profile grids`);
    }
  }
  // Thumbnails are 3:4: a 4:5 one has white bars on TikTok and a 9:16 one is cropped on Instagram.
  ok(D.SIZES['3x4'].h * 3 === D.W * 4, 'the 3:4 size is 1080 x 1440');
  const opts = () => [...body().querySelectorAll('[data-set-select="size"] option')].map(o => o.value).join();
  body().querySelector('[data-set="tpl"][data-v="thumb"]').click();
  ok(opts() === '3x4,9x16' && !body().querySelector('[data-act="all-sizes"]'), 'the reel thumbnail is 3:4 or the full 9:16');
  body().querySelector('[data-set="tpl"][data-v="cover"]').click();
  ok(opts() === '3x4,4x5,1x1,9x16' && /All 4 sizes/.test(body().querySelector('[data-act="all-sizes"]').textContent) && /white bars on TikTok/.test(body().innerHTML), 'the cover offers every size, with 3:4 first and a note on why');
  G.cur.size = '4x5';
  body().querySelector('[data-set="tpl"][data-v="thumb"]').click();
  ok(G.cur.size === '3x4', 'a reel thumbnail cannot keep a 4:5 size');
  body().querySelector('[data-set="tpl"][data-v="statline"]').click();
  ok(G.cur.size === '4x5', 'a statline goes back to the size it had');
  body().querySelector('[data-set="tpl"][data-v="cover"]').click();
  G.newGraphic('nba', 'cover');
  ok(G.cur.size === '3x4' && (G.newGraphic('nba', 'thumb'), G.cur.size === '3x4') && (G.newGraphic('nba', 'statline'), G.cur.size === '4x5'), 'new graphics start at 3:4 for thumbnails and 4:5 for the rest');
  for (const [tpl, size, scale, h] of [['thumb', '3x4', 1, 1440], ['thumb', '9x16', 1, 1920], ['thumb', '3x4', 2, 2880], ['cover', '3x4', 1, 1440], ['cover', '4x5', 1, 1350], ['overlay', '3x4', 1, 1920], ['statline', '3x4', 1, 1440], ['screenshot', '4x5', 1, 1350], ['screenshot', '3x4', 1, 1440], ['post', '3x4', 1, 1440], ['post', '9x16', 1, 1920], ['screenshot', '9x16', 1, 1920]]) {
    G.newGraphic('nba', tpl);
    const c = w.document.createElement('canvas'), g = JSON.parse(JSON.stringify(G.cur));
    g.size = size;
    await D.draw(c, g, { scale });
    ok(c.width === 1080 * scale && c.height === h, `${tpl} ${size} draws ${c.width} x ${c.height}`);
  }
  // Screenshot: a photo with the person's own screenshot laid over it.
  G.newGraphic('nba', 'screenshot'); G.render();
  ok(G.cur.size === '3x4' && body().querySelector('[data-upload-shot]') && body().querySelector('[data-k="shotSize"]') && body().querySelector('[data-k="photo"]'), 'the screenshot template has a photo, a screenshot upload and size controls');
  G.shotData = 'data:image/png;base64,AAAA';
  ok(G.drawable().f.shot === G.shotData && (G.cur.f.shot === undefined), 'the screenshot is drawn but is not part of the graphic itself');
  await G.save();
  ok(saved.items[saved.items.length - 1].f.shot === undefined, 'a screenshot is not saved to the database (like uploaded photos)');
  G.shotData = '';
  // X posts: a link fills the card.
  const P = G.parseTweetUrl;
  ok(P('https://x.com/NBA/status/1860000000000000000?s=20') && P('https://x.com/NBA/status/1860000000000000000?s=20').user === 'NBA' && P('twitter.com/a_b/status/12/photo/1').id === '12' && !P('https://x.com/NBA') && !P('https://example.com/a/status/1'), 'X and Twitter status links are recognized');
  const sample = { tweet: { text: 'Big night. https://t.co/abc', created_timestamp: 1796189530, author: { name: 'BYTHERIM', screen_name: 'bytherimhoops', avatar_url: 'https://pbs.twimg.com/a_200x200.jpg', verification: { verified: true } }, media: { photos: [{ url: 'https://pbs.twimg.com/media/x.jpg' }] } } };
  const tf = G.tweetFields(sample);
  ok(tf.name === 'BYTHERIM' && tf.handle === '@bytherimhoops' && tf.verified === true && /^\d{1,2}:\d\d (AM|PM) · \w{3} \d{1,2}, 20\d\d$/.test(tf.date) && tf.image.endsWith('x.jpg'), 'post fields come from the lookup (name, handle, check, date, photo)');
  ok(G.tweetFields({ text: 'hi', user_screen_name: 'a', user_name: 'A', date_epoch: 1796189530, media: [] }).handle === '@a' && G.tweetFields(null) === null, 'the backup service shape works too');
  G.newGraphic('nba', 'post'); G.render();
  ok(G.cur.size === '3x4' && body().querySelector('[data-act="get-post"]') && body().querySelector('textarea[data-k="text"]') && body().querySelector('[data-k="photo"]'), 'the X post template has a link box, text and photo');
  let asked = [];
  w.fetch = async u => { asked.push(u); return { ok: true, json: async () => sample }; };
  G.cur.f.link = 'https://x.com/bytherimhoops/status/123'; await G.getPost();
  ok(asked[0] === 'https://api.fxtwitter.com/bytherimhoops/status/123' && G.cur.f.handle === '@bytherimhoops' && /^Big night\./.test(G.cur.f.text), 'Get post fills the card from the link');
  w.fetch = async () => { throw new Error('down'); };
  G.cur.f.link = 'https://x.com/a/status/9'; await G.getPost();
  ok(/Could not get that post/.test(G.cur.f.msg) && G.cur.f.handle === '@bytherimhoops', 'a failed lookup says so and keeps what was there');
  G.cur.f.link = 'nonsense'; await G.getPost();
  ok(/does not look like/.test(G.cur.f.msg), 'a link that is not a post is refused');
  ok(body().querySelector('[data-k="cardS"]') && body().querySelector('[data-k="cardW"]') && body().querySelector('[data-k="cardY"]'), 'the post has size, width and position sliders');
  body().querySelector('[data-theme="light"]').click();
  ok(G.cur.f.theme === 'light', 'the card can be light');
  // Text and accent colors.
  G.newGraphic('nba', 'statline'); G.render();
  body().querySelector('[data-col="text"][data-c="#111216"]').click();
  ok(G.cur.style.text === '#111216', 'text color can be picked');
  body().querySelector('[data-col="text"][data-c="#ffffff"]').click();
  ok(G.cur.style.text === '', 'the default text color is stored as empty');
  const cp = body().querySelector('[data-col-pick="accent"]'); cp.value = '#22c55e'; cp.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(G.cur.style.accent === '#22c55e', 'accent color can be picked');
  // Five templates; the video overlay and the designed cover are options inside two of them.
  ok([...body().querySelectorAll('.gx-row:not(.gx-sub) [data-set="tpl"]')].map(b => b.dataset.v).join() === 'statline,screenshot,awards,leaders,post,cover', 'five templates');
  body().querySelector('[data-set="tpl"][data-v="overlay"]').click();
  ok(G.cur.tpl === 'overlay' && body().querySelector('.gx-sub [data-v="statline"]'), 'the video overlay is an option under Stat line');
  G.newGraphic('nba', 'statline');
  body().querySelector('[data-set="tpl"][data-v="awards"]').click();
  ok(/Player of the Week/.test(body().innerHTML) && !/Prospect of the Week/.test(body().innerHTML), 'NCAA awards use NCAA award names');
  body().querySelector('button[data-bg="#c8122e"]').click();
  ok(G.cur.style.bg === '#c8122e', 'background color can be changed');
  ok(G.upgrade({ id: 'x', look: 'nba', tpl: 'list', f: { title: 'Old', rows: [{ player: 'A', team: 'LAL' }] } }).tpl === 'leaders', 'graphics saved in the in-between layouts still open');
  const player = body().querySelector('[data-k="rows.0.player"]');
  player.value = 'Test Player'; player.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(G.cur.f.rows[0].player === 'Test Player', 'row fields edit');
  body().querySelector('[data-act="add-row"]').click();
  ok(G.cur.f.rows.length === 6, 'rows can be added');
  body().querySelector('[data-act="del-row"][data-i="5"]').click();
  await G.save();
  ok(saved && saved.items.length === 2 && saved.items[1].tpl === 'awards' && saved.items[0].name, 'saves to the database with a name');
  G.cur.f.title = 'Changed'; await G.save(true);
  ok(saved.items.length === 3, 'save as copy adds a second graphic');
  w.Cloud.admin = false;
  ok(await G.persist() === false && /admin/.test(G.msg), 'non-admins cannot save');
})();
