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
    for (const tpl of ['statline', 'screenshot', 'post', 'bart', 'awards', 'leaders', 'overlay', 'cover', 'thumb']) {
      if (tpl === 'overlay') body().querySelector('[data-set="tpl"][data-v="statline"]').click();
      if (tpl === 'thumb') body().querySelector('[data-set="tpl"][data-v="cover"]').click();
      body().querySelector(`[data-set="tpl"][data-v="${tpl}"]`).click();
      ok(G.cur.look === look && G.cur.tpl === tpl && body().querySelector(tpl === 'bart' ? '#gxForm [data-k="name"]' : tpl === 'post' ? '#gxForm [data-k="handle"]' : (tpl === 'overlay' || tpl === 'cover' || tpl === 'thumb' || tpl === 'screenshot') ? '#gxForm [data-k="player"]' : '#gxForm [data-k="note"]'), `${look} ${tpl} form builds`);
      if (tpl === 'overlay') ok(G.cur.size === '9x16' && /transparent/.test(body().innerHTML) && !body().querySelector('[data-act="all-sizes"]'), `${look} overlay is 9:16 and transparent`);
      if (tpl === 'cover' || tpl === 'thumb' || tpl === 'screenshot' || tpl === 'post' || tpl === 'bart') ok(G.cur.size === '3x4' && body().querySelector('.gx-canvas-wrap.gx-3x4') && body().querySelector('[data-set-select="size"]').value === '3x4', `${look} ${tpl} starts at 3:4, the tile shape of both the TikTok and Instagram profile grids`);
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
  for (const [tpl, size, scale, h] of [['thumb', '3x4', 1, 1440], ['thumb', '9x16', 1, 1920], ['thumb', '3x4', 2, 2880], ['cover', '3x4', 1, 1440], ['cover', '4x5', 1, 1350], ['overlay', '3x4', 1, 1920], ['statline', '3x4', 1, 1440], ['screenshot', '4x5', 1, 1350], ['screenshot', '3x4', 1, 1440], ['post', '3x4', 1, 1440], ['bart', '3x4', 1, 1440], ['bart', '4x5', 1, 1350], ['bart', '1x1', 1, 1080], ['bart', '16x9', 1, 608], ['bart', '4x5', 1, 1350], ['bart', '3x2', 1, 720], ['post', '9x16', 1, 1920], ['screenshot', '9x16', 1, 1920]]) {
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
  // Torvik profile: numbers pasted off a Barttorvik player page.
  const BT = "#1Jeremy Fears Jr.\n[Michigan St.](https://barttorvik.com/team.php?team=Michigan+St.&year=2027) ([B10](https://barttorvik.com/conf.php?conf=B10&year=2027))\nSr\n6-2, 190 lbs\nPure PG\nJoliet, IL\nRecruiT-Rank: 94.0\n[Shot Chart \ud83c\udfaf](https://barttorvik.com/shotchart.php?mode=player&year=2027&team=Michigan+St.&trid=77892)\nYr\tCls\tHt\tPlayer\tTeam\tConf.\t[Role](https://hoop-explorer.blogspot.com/2020/05/classifying-college-basketball.html)\tG\tMin%\tPRPG!\t[BPM](https://www.basketball-reference.com/about/bpm2.html)\t[OBPM](http://apbr.org/metrics/viewtopic.php?f=2&t=9689&sid=f593fa4213b2c009b324027ee1c21dbc&start=75#p34792)\t[DBPM](http://apbr.org/metrics/viewtopic.php?f=2&t=9689&sid=f593fa4213b2c009b324027ee1c21dbc&start=75#p34792)\tORtg\tUsg\teFG\tTS\tOR\tDR\tAst\tTO\tBlk\tStl\tFTR\tFC/40\tFD/40\tFT\t2P\t3P\n[2027](https://barttorvik.com/playerstat.php?year=2027&p=Jeremy%20Fears%20Jr.&t=Michigan%20St.#gamelog-2027)\tSr\t6-2\t[Jeremy Fears Jr.](https://barttorvik.com/playerstat.php?trid=77892&year=all&minmin=10&minGP=1&sIndex=99&compyear=2027)\t[MSU](https://barttorvik.com/team.php?team=Michigan+St.&year=2027)\t[B10](https://barttorvik.com/conf.php?conf=B10&year=2027)\tPure PG\t[10](https://barttorvik.com/trank.php?year=2027&trid=77892)\t74.4\t7.3\t15.6\t11.5\t4.0\t139.5\t29.0\t59.0\t68.7\t2.1\t8.7\t60.4\t16.2\t1.2\t2.6\t133.3\t2.2\t9.9\t83-104\t.798\t31-52\t.596\t10-26\t.385\nConf. games:\t2\t76.4\t7.9\t18.2\t12.2\t6.1\t139.9\t27.8\t47.2\t64.3\t0.0\t11.4\t48.5\t7.0\t2.3\t3.9\t116.7\t1.3\t11.1\t19-21\t.905\t7-11\t.636\t1-7\t.143\nTop 100 quality games:\t5\t78.9\t7.3\t14.7\t9.8\t4.9\t126.5\t30.3\t50.0\t65.8\t1.5\t10.0\t53.2\t16.4\t2.3\t2.7\t178.4\t3.0\t12.2\t53-66\t.803\t14-27\t.519\t3-10\t.300\nTop 50 quality games:\t4\t81.9\t7.8\t15.5\t10.2\t5.3\t127.2\t30.8\t61.1\t71.2\t1.8\t9.9\t54.1\t19.5\t1.8\t2.8\t211.1\t3.4\t12.8\t44-57\t.772\t12-21\t.571\t3-6\t.500\n";
  const b1 = G.parseBart(BT), b2 = G.parseBart(BT.replace(/\[([^\]]*)\]\([^)\s]*\)/g, '$1').replace(/\t/g, '   '));
  ok(b1 && b1.name === 'Jeremy Fears Jr.' && b1.team === 'Michigan St.' && b1.conf === 'B10' && b1.cls === 'Sr' && b1.ht === '6-2' && b1.wt === '190' && b1.role === 'Pure PG' && b1.town === 'Joliet, IL' && b1.rank === '94.0', 'the Torvik profile block is read (name, team, conference, class, size, role, hometown)');
  ok(b1.seasons.length === 1 && b1.seasons[0].yr === '2027' && b1.seasons[0].splits.map(x => x.label).join('|') === 'Season|Conf. games|Top 100 quality games|Top 50 quality games', 'the season and its three splits are found');
  const sv = b1.seasons[0].splits[0].v;
  ok(sv.g === '10' && sv.min === '74.4' && sv.prpg === '7.3' && sv.bpm === '15.6' && sv.ortg === '139.5' && sv.usg === '29.0' && sv.efg === '59.0' && sv.ts === '68.7' && sv.or === '2.1' && sv.dr === '8.7' && sv.ast === '60.4' && sv.to === '16.2' && sv.blk === '1.2' && sv.stl === '2.6' && sv.ftr === '133.3' && sv.fc === '2.2' && sv.fd === '9.9', 'every season stat lands under the right name');
  ok(sv.ft.ma === '83-104' && sv.ft.pct === '.798' && sv.p2.ma === '31-52' && sv.p3.pct === '.385', 'free throws, twos and threes carry makes-attempts and percent');
  const s3 = b1.seasons[0].splits[1].v;
  ok(s3.g === '2' && s3.bpm === '18.2' && s3.fd === '11.1' && s3.p3.ma === '1-7', 'a split row lines up too');
  ok(b2 && b2.name === 'Jeremy Fears Jr.' && b2.seasons[0].splits[0].v.ortg === '139.5' && b2.seasons[0].splits[0].v.p3.pct === '.385', 'plain text with spaces instead of tabs and no links reads the same');
  const PB = G.parseBart(BT + '\nPlay-by-Play Shot Splits\nDUNKS\tAT THE RIM\n1-1\t100.0%\t15-19\t78.9%\t24.7%\t33.3%\t2-2\t100.0%\t2.6%\t50.0%\t28-56\t50.0%\t72.7%\t96.4%\n9-10\t110.0%\t13.0%\t55.6%\t36-67\t71.6%\t87.0%\t77.8%\t12-17\t91.2%\t22.1%\t66.7%\t12-16\t90.6%\t20.8%\t41.7%\t0-0\t0.0%\t0.0%\t0.0%\n');
  ok(PB.pbp && PB.pbp.types.rim.pct === '78.9%' && PB.pbp.types.three.ast === '96.4%' && PB.pbp.sits.half.efg === '71.6%' && PB.pbp.sits.clutch.tot === '0-0', 'the play-by-play shot splits are read from the page');
  ok(!b1.pbp, 'a page without those tables has none');
  const NB = G.parseNba(fs.readFileSync(path.join(__dirname, 'nba-sample.txt'), 'utf8'));
  ok(NB && NB.name === 'Victor Wembanyama' && NB.season === '2026-27' && NB.unit === '75', 'the NBA dashboard paste gives the name, season and per-75 basis');
  ok(NB.v['DPM'].v === '+6.8' && NB.v['DPM'].p === 100 && NB.v['O-DPM'].v === '+4.3' && NB.v['D-DPM'].p === 99 && NB.v['RAPM'].v === '+9.9', 'DPM and RAPM come with their signs and percentiles');
  ok(NB.v['RTS%'].v === '+4.4%' && NB.v['RTS%'].p === 55 && NB.v['3PR'].v === '.30' && NB.v['3P%'].v === '32.3%' && NB.v['DFGA'].v === '26' && NB.v['DFGA'].p === 93, 'percent signs and plain whole numbers are read right');
  ok(NB.v['OTS'].v === '+2.4' && NB.v['OTS'].p === 96 && NB.v['DREB'].v === '+1.8' && NB.v['DIFF'].v === '-12.5%' && NB.v['RIMDIFF'].v === '-19.9%', 'the offense tab adds a percentile to oTS, the other factors have none, and the two DIFFs stay apart');
  ok(NB.play.length === 4 && NB.play[0].k === 'CREATION' && NB.play[0].freq === '27%' && NB.play[0].rts === '-1.0%' && NB.play[3].k === 'FINISHING' && NB.play[3].rts === '+6.0%', 'playtypes keep frequency and rTS%');
  ok(NB.v['BLK'].v === '5.7' && NB.v['BLK/75'].v === '4.3' && NB.v['DEFL/75'].v === '3.3' && NB.v['NET RTG ON-OFF'].v === '+30.5' && NB.v['RDRTG ONCOURT'].v === '+13.2' && NB.v['GRENADES FREQ'].v === '7.5%', 'numbers that appear on two tabs stay separate, and on/off is read');
  ok(NB.v['FT%'].v === '79.3%' && NB.v['RIM'].v === '10.1' && NB.v['OREB%'].v === '8.9%' && NB.v['ZTS%'].v === '+3.5%', 'shot-location and offense-tab numbers are read');
  ok(G.parseNba('hello world') === null, 'junk is not an NBA paste');
  ok(G.parseBart('hello') === null && G.parseBart('') === null, 'text with no Torvik table fills nothing');
  G.newGraphic('ncaa', 'bart'); G.render();
  ok(body().querySelector('[data-bart]') && body().querySelector('[data-act="read-bart"]') && G.cur.size === '3x4', 'the Torvik template has a paste box');
  body().querySelector('[data-bart]').value = BT; body().querySelector('[data-act="read-bart"]').click();
  ok(G.cur.f.name === 'Jeremy Fears Jr.' && G.cur.f.seasons.length === 1 && body().querySelector('[data-bart-si="2"]') && body().querySelector('[data-bart-head="3"]'), 'Read it fills the card and offers the splits');
  body().querySelector('[data-bart-si="2"]').click();
  ok(G.cur.f.si === '2', 'a split can be picked');
  body().querySelector('[data-bart-show="g"]').click();
  ok(/(^|,)g(,|$)/.test(G.cur.f.show), 'a smaller number can be switched on');
  body().querySelector('[data-bart-show="g"]').click();
  ok(!/(^|,)g(,|$)/.test(G.cur.f.show), 'and off again');
  ok(!body().querySelector('[data-k="town"]') && !body().querySelector('[data-k="rank"]'), 'hometown and recruit rank are not on the card');
  ok(G.cur.f.layout === 'compact' && [...body().querySelectorAll('[data-bart-layout]')].map(b => b.dataset.bartLayout).join() === 'full,compact,mini', 'the card starts compact, with full and mini to switch to');
  ok(G.cur.f.cstyle === 'broadcast' && [...body().querySelectorAll('[data-bart-style]')].map(b => b.dataset.bartStyle).join() === 'broadcast,editorial,panel', 'the card starts in the broadcast style, with editorial and panel to switch to');
  body().querySelector('[data-bart-style="panel"]').click(); ok(G.cur.f.cstyle === 'panel', 'the style switch works');
  body().querySelector('[data-bart-style="broadcast"]').click();
  ok(!body().querySelector('[data-bart-pbp]'), 'the splits choices belong to the splits card, not the profile');
  body().querySelector('[data-bart-mode="splits"]').click();
  ok(G.cur.f.mode === 'splits' && [...body().querySelectorAll('[data-bart-pbp]')].map(b => b.dataset.bartPbp).join() === 'both,types,sits' && !body().querySelector('[data-bart-layout]'), 'play-by-play splits is its own card type, with its own choices');
  body().querySelector('[data-bart-mode="profile"]').click();
  ok(G.cur.f.mode === 'profile' && body().querySelector('[data-bart-head="3"] option[value=""]') && body().querySelector('[data-bart-head="0"] option[value="tpr"]'), 'back on the profile: the big numbers can be fewer than four, and 3Pr is offered');
  ok(body().querySelector('[data-k="logo"]'), 'there is a school logo option');
  body().querySelector('[data-bart-layout="mini"]').click();
  ok(G.cur.f.layout === 'mini' && body().querySelector('[data-k="cardS"]'), 'the card can be mini, and scaled');
  // Landscape sizes (Torvik profile only) and the school's colors as the accent.
  const szOpts = [...body().querySelectorAll('[data-set-select="size"] option')].map(o => o.value);
  ok(szOpts.includes('16x9') && szOpts.includes('3x2') && D.SIZES['16x9'].h < 1080, 'the Torvik profile offers landscape sizes');
  w.BTR = { schoolLogo: n => 'schoollogos/' + ({ 'Michigan St.': 'michiganstate', 'Oregon St.': 'oregonstate' }[n] || String(n).toLowerCase().replace(/[^a-z]/g, '')) + '.png' };
  G.colors = { michiganstate: ['#18453b', '#e9e9e9'], oregonstate: ['#d83f0a'] };
  G.cur.f.team = 'Michigan St.'; G.cur.size = '16x9'; G.render();
  ok(G.accentDefault(G.cur) === '#18453b' && G.drawable().style.accent === '#18453b' && body().querySelector('[data-col="accent"][data-c="#18453b"]') && body().querySelector('[data-col="accent"][data-c="#e9e9e9"]'), 'the accent starts as the school color, with its second color and the usual ones to pick');
  G.cur.f.team = 'Oregon St.'; ok(G.accentDefault(G.cur) === '#d83f0a', 'a different school gives its own colors');
  G.cur.f.team = 'Nowhere Tech'; ok(G.accentDefault(G.cur) === D.LOOKS[G.cur.look].a, 'a school with no colors falls back to the look color');
  G.cur.f.team = 'Michigan St.';
  body().querySelector('[data-set="tpl"][data-v="statline"]').click();
  ok(G.cur.size !== '16x9' && ![...body().querySelectorAll('[data-set-select="size"] option')].some(o => o.value === '16x9'), 'landscape does not follow you to other templates');
  body().querySelector('[data-set="tpl"][data-v="bart"]').click();
  ok(G.cur.tpl === 'bart', 'back on the Torvik profile');
  // The same card, for the NBA (DataBallr).
  body().querySelector('[data-bart-src="nba"]').click();
  ok(G.cur.f.src === 'nba' && body().querySelector('[data-nba]') && !body().querySelector('[data-bart]') && body().querySelector('[data-act="read-nba"]'), 'the NBA source has its own paste box');
  body().querySelector('[data-nba]').value = fs.readFileSync(path.join(__dirname, 'nba-sample.txt'), 'utf8'); body().querySelector('[data-act="read-nba"]').click();
  ok(G.cur.f.nbaV['DPM'].v === '+6.8' && G.cur.f.name === 'Victor Wembanyama' && G.cur.f.nbaSeason === '2026-27' && G.cur.f.nbaPlay.length === 4, 'reading the dashboard fills the NBA numbers and the name');
  ok(body().querySelector('[data-bart-head="0"] option[value="DPM"]') && body().querySelector('[data-bart-head="0"] option[value="O-DPM"]') && body().querySelector('[data-k="bars"]'), 'the big numbers offer DPM and RAPM, and percentile bars are an option');
  body().querySelector('[data-bart-head="3"]').value = ''; body().querySelector('[data-bart-head="3"]').dispatchEvent(new w.Event('change', { bubbles: true }));
  ok(G.cur.f.nbaHead === 'DPM,O-DPM,D-DPM,', 'an NBA big number can be left out');
  body().querySelector('[data-bart-mode="splits"]').click();
  ok([...body().querySelectorAll('[data-bart-nsplit]')].map(b => b.dataset.bartNsplit).join() === 'play,six,onoff,all', 'the NBA splits card offers playtypes, six-factor and on/off');
  body().querySelector('[data-bart-mode="profile"]').click();
  body().querySelector('[data-bart-src="torvik"]').click();
  ok(G.cur.f.src === 'torvik' && body().querySelector('[data-bart]'), 'back to the college numbers');
  G.cur.f.name = 'Jeremy Fears Jr.';
  body().querySelector('[data-bart]').value = 'junk'; body().querySelector('[data-act="read-bart"]').click();
  ok(/Could not find/.test(G.cur.f.msg) && G.cur.f.name === 'Jeremy Fears Jr.', 'junk leaves the card alone');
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
  ok([...body().querySelectorAll('.gx-row:not(.gx-sub) [data-set="tpl"]')].map(b => b.dataset.v).join() === 'statline,screenshot,awards,leaders,post,bart,cover', 'five templates');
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
