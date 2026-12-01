const { SITE_DIR } = require('./config');
// Real browser, real folders: every tile opens its page inside the home page's iframe with no script errors.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = SITE_DIR; let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mime = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'text/plain' }); r.end(d); } }); }).listen(8779);
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const errs = []; const missing = []; const outside = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('response', r => { if (r.status() >= 400 && r.url().includes('localhost')) missing.push(r.status() + ' ' + r.url()); });
  // Nothing outside this folder is fetched: the thumbnails the External Links page takes from other sites are refused here.
  // (The fonts are in this folder.) Every other site a page asks for is noted, for the font check at the end.
  await pg.route(u => u.hostname !== 'localhost', rt => { outside.push(new URL(rt.request().url()).hostname); rt.abort(); });
  // The home page turns its title over every 5 seconds. Here that timer is held, and the checks turn the title themselves,
  // so that no check depends on where in those 5 seconds it happens to run.
  await pg.addInitScript(() => { if (window !== window.top) return; const real = window.setInterval;
    window.setInterval = (fn, ms, ...rest) => { if (ms === 5000) { window.__titleFlip = fn; return 0; } return real(fn, ms, ...rest); }; });
  await pg.goto('http://localhost:8779/index.html'); await pg.waitForTimeout(300);
  const tiles = await pg.evaluate(() => TeluguUnits.all.map(t => ({ id: t.id, src: t.src, title: t.title, soon: !!t.soon })));
  ok(tiles.length === 44, tiles.length + ' tiles');
  let opened = 0, titled = 0;
  for (const t of tiles) {
    await pg.evaluate(id => { location.hash = '#/' + id; }, t.id); let fr; for (let i = 0; i < 40 && !fr; i++) { await pg.waitForTimeout(50); fr = pg.frames().find(f => f.url().endsWith('/' + t.src)); }
    if (!fr) console.log('   not loaded:', t.id, t.src, pg.frames().map(f => f.url()).join(' '));
    if (fr) { opened++; await fr.waitForLoadState('load').catch(() => {}); if (await fr.title()) titled++; else console.log('   no title:', t.src); }
  }
  ok(opened === 44, 'every tile loads its page in the iframe at the right path: ' + opened + '/44');
  ok(titled === 44, 'every loaded page has a title');
  // the live pages actually initialize (their shared scripts were found)
  const live = { 'alphabet/01_phonemes.html': 'TeluguData', 'alphabet/02_diacritics.html': 'TeluguData', 'alphabet/03_conjuncts.html': 'TeluguData', 'alphabet/04_words.html': 'TeluguWords', 'training/02_lookalike-builder.html': 'LookalikeData', 'training/03_lookalikes.html': 'LookalikeData', 'reference/01_rosetta.html': 'RosettaData', 'reference/02_glossary.html': 'GlossaryData', 'reference/03_signs-conjuncts.html': 'SignsConjunctsData', 'reference/04_sound-charts.html': 'SoundChartsData' };
  for (const [src, g] of Object.entries(live)) {
    const id = tiles.find(t => t.src === src).id; await pg.evaluate(i => { location.hash = '#/' + i; }, id); await pg.waitForTimeout(250);
    const fr = pg.frames().find(f => f.url().endsWith('/' + src)); const has = fr && await fr.evaluate(n => !!window[n] && !!window.TeluguData, g);
    ok(has, src + ' has its shared and page scripts (' + g + ')');
  }
  // Stylesheets only load in a real browser (jsdom drops them), so the CSS split is checked here.
  const css = (frame, sel, prop) => frame.evaluate(([s, p]) => { const e = document.querySelector(s); return e ? getComputedStyle(e).getPropertyValue(p).trim() : null; }, [sel, prop]);
  const frameOf = async id => { await pg.evaluate(i => { location.hash = '#/' + i; }, id); await pg.waitForTimeout(250); const src = tiles.find(t => t.id === id).src; return pg.frames().find(f => f.url().endsWith('/' + src)); };
  await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(150);
  const top = pg.mainFrame();
  ok(await top.evaluate(async () => { const img = document.querySelector('.hero > .logo img'), l = document.querySelector('.hero > .logo').getBoundingClientRect(); await img.decode(); const r = img.getBoundingClientRect();
    return img.complete && img.naturalWidth > 0 && Math.abs((r.left + r.right) / 2 - (l.left + l.right) / 2) < 1 && Math.abs((r.top + r.bottom) / 2 - (l.top + l.bottom) / 2) < 1 && r.width > l.width * .6 && r.width < l.width; }),
    'the home page\'s logo is the app\'s mark (telusu.svg), loaded, centered on its accent square');
  ok(await css(top, 'body', 'background-color') === 'rgb(11, 12, 24)' && await css(top, 'a.tile', 'border-radius') === '2px' && await css(top, '.tiles', 'display') === 'grid', 'home page is styled by home.css on top of base.css');
  // The Material look: a tile is a card with square-ish corners and a small shadow, and no outline; under the pointer it
  // lifts a step (a lighter surface, a larger shadow) without moving, and the change keeps up with the pointer
  { const tile = 'a.tile[href="#/rosetta"]', look = () => top.evaluate(s => { const g = getComputedStyle(document.querySelector(s)); return { bg: g.backgroundColor, sh: g.boxShadow, bw: g.borderTopWidth, t: g.transform, dur: g.transitionDuration }; }, tile);
    await pg.mouse.move(5, 5); const rest = await look();
    await pg.hover(tile); await pg.waitForTimeout(150); const over = await look(); await pg.mouse.move(5, 5);
    ok(rest.bw === '0px' && /rgba\(0, 0, 0/.test(rest.sh) && rest.dur.split(', ').every(d => d === '0.06s'), 'Home: a tile has no outline, a small shadow, and changes in 60ms (' + rest.dur + ')');
    ok(over.bg !== rest.bg && over.sh !== rest.sh && over.t === 'none' && over.bw === '0px', 'Home: under the pointer a tile turns a lighter surface with a larger shadow, and stays where it is'); }
  // The title: six cards that turn from "Telugu Telusu" to తెలుగు తెలుసు. Each is as wide as the face it shows.
  const titleNow = () => top.evaluate(() => { const t = document.getElementById('flip-title'), px = e => parseFloat(getComputedStyle(e).width);
    return { te: t.classList.contains('is-te'), cards: [...t.querySelectorAll('.flip')].map(c => ({ w: px(c), la: px(c.querySelector('.la')), te: px(c.querySelector('.te')), m: getComputedStyle(c.querySelector('.flip-in')).transform, vars: !!c.style.getPropertyValue('--la') && !!c.style.getPropertyValue('--te') })),
      line: t.getBoundingClientRect().height, sr: document.querySelector('#hero-title .sr-only').getBoundingClientRect().width }; });
  const latin = c => Math.abs(c.w - c.la) < 0.6 && (c.m === 'none' || /^matrix\(1, 0, 0, 1, 0, 0\)$/.test(c.m)), telugu = c => Math.abs(c.w - c.te) < 0.6 && /^matrix3d\(-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0,/.test(c.m);
  let tn = await titleNow();
  ok(await top.evaluate(() => typeof window.__titleFlip === 'function') && !tn.te, 'the home page asks for its title to turn every 5 seconds, and starts in Latin');
  ok(tn.cards.length === 6 && tn.cards.every(c => c.vars && c.la > 5 && c.te > 5 && latin(c)) && tn.line < 60 && tn.sr <= 1,
    'the title shows "Telugu Telusu": six cards, each measured and as wide as its Latin face, on one line');
  await top.evaluate(() => window.__titleFlip()); await pg.waitForTimeout(800);
  tn = await titleNow();
  ok(tn.te && tn.cards.every(telugu), 'turned, every card shows its Telugu face within the half second and has taken that face\'s width');
  await top.evaluate(() => window.__titleFlip()); await pg.waitForTimeout(800);
  tn = await titleNow();
  ok(!tn.te && tn.cards.every(latin), 'and turned again, it is back to "Telugu Telusu"');
  ok(await css(top, ':root', '--accent-glow') === 'rgba(201, 152, 26, 0.16)', 'home page takes its color tokens from base.css (accent glow 0.16)');
  // A tile: the icon and the title on one line, the description under the two. Measured on every tile, with a count on Review.
  const tileLook = p => p.evaluate(() => { const x = e => e.getBoundingClientRect(), bad = [], wide = innerWidth > 520;
    document.querySelectorAll('#sections a.tile').forEach(t => { const ic = x(t.querySelector('.tile-icon')), tl = t.querySelector('.tile-title'), de = x(t.querySelector('.tile-desc')), bd = t.querySelector('.tile-badge'), box = x(t);
      const r = document.createRange(); r.selectNodeContents(tl); const tr = r.getBoundingClientRect(), lines = [...r.getClientRects()];
      const beside = tr.left >= ic.right + 8 && (wide ? tr.top >= ic.top - 1 && tr.bottom <= ic.bottom + 1 && Math.abs((tr.top + tr.bottom) / 2 - (ic.top + ic.bottom) / 2) < 1.5      // wide: the title sits within the icon's height, centered on it
                                                    : tr.top < ic.bottom && de.bottom > ic.top && tr.top >= box.top + 8);                                                             // phone: the title and description, stacked, sit beside the icon
      const under  = wide ? de.top >= ic.bottom + 8 && Math.abs(de.left - ic.left) < 1 && de.right <= box.right - 10      // wide: the description starts under the icon, across the tile
                          : de.left >= ic.right + 8 && de.top >= tr.bottom - 1;                                              // phone: beside the icon, under the title
      const clear  = !bd || lines.every(q => q.right < x(bd).left - 2 || q.top >= x(bd).bottom || q.bottom <= x(bd).top);
      if (!beside || !under || !clear || tr.right > box.right - 10 || de.bottom > box.bottom - 6) bad.push(tl.textContent + (!beside ? ' [title]' : '') + (!under ? ' [description]' : '') + (!clear ? ' [badge]' : '')); });
    const first = document.querySelector('#sections a.tile'), fx = x(first);
    return { bad, n: document.querySelectorAll('#sections a.tile').length, heights: [...new Set([...document.querySelectorAll('#sections a.tile')].map(t => Math.round(x(t).height)))].sort((a, b) => a - b), icon: Math.round(x(first.querySelector('.tile-icon')).width), sideways: document.documentElement.scrollWidth > innerWidth, row: Math.round(fx.width) }; });
  await pg.evaluate(() => { for (let i = 0; i < 12; i++) TeluguProgress.miss({ game: 'phonemes', key: 'k' + i, prompt: 'p', answer: 'a' }); }); await pg.waitForTimeout(200);
  let tk = await tileLook(pg);
  ok(tk.n === 44 && tk.bad.length === 0 && tk.icon === 44 && !tk.sideways, 'Home: on every tile the title is on the icon\'s line, centered on it, and the description runs under the two; no title reaches its badge ("Soon", or Review\'s "12 to revisit") ' + tk.bad.join(' | '));
  // (how tall a tile is depends on where its description wraps, which differs by a line from one machine's text rendering to another's: only a loose range is checked)
  ok(tk.heights[0] >= 110 && tk.heights.at(-1) <= 170, 'Home: the tiles are shorter for it (' + tk.heights.join(', ') + 'px): an icon-and-title line and a few lines of description');
  {
    const ph = await b.newPage({ viewport: { width: 390, height: 780 } }); ph.on('pageerror', e => errs.push('home (phone): ' + e.message));
    await ph.goto('http://localhost:8779/index.html'); await ph.waitForTimeout(500);
    await ph.evaluate(() => { for (let i = 0; i < 12; i++) TeluguProgress.miss({ game: 'phonemes', key: 'k' + i, prompt: 'p', answer: 'a' }); }); await ph.waitForTimeout(200);
    const pk = await tileLook(ph);
    ok(pk.n === 44 && pk.bad.length === 0 && pk.icon === 40 && !pk.sideways && pk.row === 358 && pk.heights[0] >= 60 && pk.heights.at(-1) <= 125, 'Home on a phone (390px): each tile is one compact row, the icon at the left with the title and description beside it, clear of the badge (' + pk.heights.join(', ') + 'px) ' + pk.bad.join(' | '));
    await ph.evaluate(() => TeluguProgress.clearMisses()); await ph.close();
  }
  await pg.evaluate(() => TeluguProgress.clearMisses()); await pg.waitForTimeout(200);
  // a section folds away to its heading line, and opens again
  const fold = () => top.evaluate(() => { const s = document.querySelectorAll('.section')[2], b = s.querySelector('.section-toggle');      // Alphabet, the third section
    return { h: Math.round(s.getBoundingClientRect().height), tiles: getComputedStyle(s.querySelector('.tiles')).display, turned: getComputedStyle(b.querySelector('svg')).transform, line: getComputedStyle(s.querySelector('.section-head')).borderBottomWidth }; });
  const open0 = await fold();
  // The whole heading line is the button, from the section's name across to the arrow. Click it in the middle, on neither.
  const lineOf = () => top.evaluate(() => { const s = document.querySelectorAll('.section')[2]; s.querySelector('.section-head').scrollIntoView({ block: 'center' }); const x = e => e.getBoundingClientRect(), h = x(s.querySelector('.section-head')), b = x(s.querySelector('.section-toggle')), n = x(s.querySelector('.section-name')), a = x(s.querySelector('.section-toggle svg')), t = x(s.querySelector('.tiles'));
    return { head: h, btn: b, name: n, arrow: a, tilesLeft: t.left, tilesRight: t.right, cursor: getComputedStyle(s.querySelector('.section-toggle')).cursor, mid: { x: (n.right + a.left) / 2, y: (h.top + h.bottom) / 2 },
      hit: document.elementFromPoint((n.right + a.left) / 2, (h.top + h.bottom) / 2).closest('.section-toggle') === s.querySelector('.section-toggle'), font: getComputedStyle(s.querySelector('.section-name')).fontSize + ' ' + getComputedStyle(s.querySelector('.section-name')).textTransform + ' ' + getComputedStyle(s.querySelector('.section-name')).color }; });
  let line = await lineOf();
  ok(line.btn.left <= line.head.left && line.btn.right >= line.head.right && line.btn.top <= line.head.top && line.btn.bottom >= line.head.bottom - 1 && line.btn.height >= 30 && line.cursor === 'pointer' && line.hit,
    'Home: a section\'s button covers its whole heading line, from the name across to the arrow (' + Math.round(line.btn.width) + ' × ' + Math.round(line.btn.height) + 'px)');
  ok(Math.abs(line.name.left - line.tilesLeft) < 1 && Math.abs(line.arrow.right - line.tilesRight) < 1 && line.mid.x - line.name.right > 300 && line.font === '12px uppercase rgb(201, 152, 26)',
    'Home: the name sits at the left edge of the tiles and the arrow at their right edge; the name keeps the heading\'s type (small gold capitals)');
  await pg.mouse.click(line.mid.x, line.mid.y); await pg.mouse.move(5, 5); await pg.waitForTimeout(250);
  const shut0 = await fold();
  ok(open0.h > 200 && open0.tiles === 'grid' && open0.turned === 'none' && shut0.h < 40 && shut0.tiles === 'none' && shut0.line === '0px', 'a click in the middle of the line folds the section down to its heading (' + open0.h + 'px → ' + shut0.h + 'px)');
  ok(shut0.turned === 'matrix(0, 1, -1, 0, 0, 0)', 'the arrow of a folded section points left (‹): a quarter turn clockwise from pointing down');
  line = await lineOf(); await pg.mouse.click(line.name.left + 4, line.mid.y); await pg.waitForTimeout(250);
  ok((await fold()).h === open0.h && (await fold()).turned === 'none', 'a click on the name opens it again, the arrow pointing down');
  await pg.click('.section:nth-of-type(3) .section-toggle svg'); await pg.waitForTimeout(250);
  ok((await fold()).tiles === 'none', 'and the arrow itself still folds it');
  await pg.click('.section:nth-of-type(3) .section-toggle svg'); await pg.mouse.move(5, 5); await pg.waitForTimeout(250);
  let fr0 = await frameOf('vocab-greetings');
  ok(await css(fr0, '.unit-icon', 'width') === '52px' && await css(fr0, '.facts', 'border-radius') === '2px' && await css(fr0, 'body', 'background-color') === 'rgb(11, 12, 24)', 'a placeholder is styled by shell.css');
  ok(await fr0.evaluate(() => document.querySelector('h1').textContent + '|' + document.querySelectorAll('.fact').length) === 'Greetings|3', 'a placeholder draws its title and three lines from units.js');
  let soonOk = 0; for (const t of tiles.filter(t => t.soon)) { const f = await frameOf(t.id); if (f && await f.evaluate(want => document.querySelector('h1') && document.querySelector('h1').textContent === want && !!document.querySelector('.pill.soon'), t.title)) soonOk++; else console.log('   placeholder not drawn:', t.id); }
  ok(soonOk === 27, 'all 27 placeholders draw in the browser: ' + soonOk + '/27');
  for (const id of ['rosetta', 'signs-conjuncts', 'sound-charts', 'bookish']) { const f = await frameOf(id);
    ok(await css(f, 'html', 'overflow-y') === 'auto' && await css(f, 'body', 'overflow-y') === 'visible' && await css(f, '.wrap', 'display') === 'grid' && (id === 'signs-conjuncts' || id === 'bookish' || await css(f, '.jump a', 'border-radius') === '2px')
       && await f.evaluate(() => !document.querySelector('.g-header') && document.body.firstElementChild.classList.contains('wrap') && Math.round(document.querySelector('.wrap').getBoundingClientRect().top) === 0), id + ' is styled by reference.css on top of game.css, and opens on its content (no header bar of its own)'); }
  ok(await css(await frameOf('signs-conjuncts'), '.wrap', 'row-gap') === '16px' && await css(await frameOf('rosetta'), '.wrap', 'row-gap') === '14px', 'a reference page\'s own <style> still wins over reference.css');
  // The Telugu keyboard (Training): laid out at the foot of its page, ten keys a row; hold a key, slide to a choice, let go
  { const fk = await frameOf('keyboard');
    const lay = await fk.evaluate(() => { const kb = document.querySelector('.tkb').getBoundingClientRect(), keys = [...document.querySelectorAll('.tkb-letters > .tkb-row:first-child .tkb-key')].map(k => k.getBoundingClientRect());
      return { bottom: Math.round(innerHeight - kb.bottom), w: new Set(keys.map(k => Math.round(k.width))).size, n: keys.length, row: Math.round(keys[0].top) === Math.round(keys[9].top), sideways: document.documentElement.scrollWidth > innerWidth,
               font: getComputedStyle(document.querySelector('.tkb-key[data-key="క"]')).fontFamily, vowel: getComputedStyle(document.querySelector('.tkb-key[data-key="అ"]')).color, cons: getComputedStyle(document.querySelector('.tkb-key[data-key="క"]')).color }; });
    ok(lay.bottom <= 1 && lay.n === 10 && lay.w === 1 && lay.row && !lay.sideways && /Noto Sans Telugu/.test(lay.font) && lay.vowel !== lay.cons,
      'Telugu Keyboard: the keyboard sits at the foot of the page, ten keys of one width a row, in Noto Sans Telugu, vowels in their own color');
    // its two pages: the keys keep their height, and ⌫'s row and the bottom row sit where they do on the first page
    const pages = () => fk.evaluate(() => { const R = e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(','); };
      const pg = [...document.querySelectorAll('.tkb-page')], back = pg.map(p => R(p.querySelector('.tkb-key[data-key="BACK"]'))), bottom = pg.map(p => [...p.querySelector('.tkb-bottom').children].map(R).join(' '));
      return { h: new Set([...document.querySelectorAll('.tkb-key')].map(k => Math.round(k.getBoundingClientRect().height))).size, back, bottom, tall: pg.map(p => Math.round(p.getBoundingClientRect().height)), kb: R(document.querySelector('.tkb')) }; });
    const p1 = await pages();
    ok(p1.h === 1 && p1.back[0] === p1.back[1] && p1.bottom[0] === p1.bottom[1] && p1.tall[0] === p1.tall[1], 'Telugu Keyboard: every key on both pages is one height; ⌫ and the bottom row are in the same place on both, so turning the page moves neither');
    for (const k of ['స', 'అ', 'త', 'అ', 'ర', 'అ']) await fk.locator(`.tkb-key[data-key="${k}"]`).first().click();
    const p2 = await pages();
    ok(await fk.evaluate(() => document.querySelector('.tkb-key[data-key="య"]').textContent) === 'స్త్ర్య' && p2.h === 1 && p2.kb === p1.kb && JSON.stringify(p2.bottom) === JSON.stringify(p1.bottom),
      'after స్త్ర్ the consonant keys show four-letter conjuncts (స్త్ర్య), and no key, row, or the keyboard grows to hold them');
    await fk.click('#clear');
    const mid = async sel => { const b = await fk.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    await pg.mouse.move(...await mid('.tkb-key[data-key="క"]')); await pg.mouse.down(); await pg.mouse.up(); await pg.waitForTimeout(50);
    await pg.mouse.move(...await mid('.tkb-key[data-key="శ"]')); await pg.mouse.down(); await pg.waitForTimeout(450);
    const pop = await fk.evaluate(() => { const p = document.querySelector('.tkb-pop'), r = p.getBoundingClientRect(), k = document.querySelector('.tkb-key[data-key="శ"]').getBoundingClientRect();
      return { open: !p.hidden, above: r.bottom <= k.top, inside: r.left >= 0 && r.right <= innerWidth, first: p.querySelector('.tkb-choice.on') && p.querySelector('.tkb-choice.on').textContent }; });
    ok(pop.open && pop.above && pop.inside && pop.first === 'క్శ', 'hold శ after క: the popup opens above the key, inside the page, with క్శ lit');
    await pg.mouse.move(...await mid('.tkb-choice:nth-child(3)'), { steps: 5 });
    ok(await fk.evaluate(() => document.querySelector('.tkb-choice.on').textContent) === 'శ్చ', 'sliding over the choices lights the one under the finger');
    await pg.mouse.move(...await mid('.tkb-choice:first-child'), { steps: 5 }); await pg.mouse.up(); await pg.waitForTimeout(50);
    ok(await fk.inputValue('#text') === 'క్శ' && await fk.evaluate(() => document.querySelector('.tkb-pop').hidden),
      'letting go on క్శ types it and closes the popup'); }
  fr0 = await frameOf('links');
  ok(await fr0.evaluate(() => { const g = s => getComputedStyle(document.querySelector(s)); const t = [...document.querySelectorAll('a.tile.link')].map(e => e.getBoundingClientRect());
    return t.length === 9 && g('.tiles').display === 'grid' && g('.tile.link').borderRadius === '2px' && g('.tile-thumb').height === '96px' && g('.tile-page').overflowY === 'auto' && t[0].top === t[1].top && t[1].left > t[0].right; }),
    'External Links is laid out by home.css: a grid of tiles, each with a thumbnail band, in a page that scrolls');
  await fr0.waitForFunction(() => !document.querySelector('.tile-thumb img'), null, { timeout: 5000 }).catch(() => {});
  ok(await fr0.evaluate(() => [...document.querySelectorAll('.tile-thumb')].map(b => b.querySelector('img') ? '?' : b.textContent.trim()).join('')) === 'WWWOTLGAU', 'with the other sites out of reach, every link tile falls back to its site initial');
  fr0 = await frameOf('sound-charts');
  ok(await fr0.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), v = r('#vowel-chart svg'), g = c => getComputedStyle(document.querySelector(c));
    return v.width > 300 && v.height > 150 && g('#cons .ph.both').backgroundColor !== g('#cons .ph.te').backgroundColor && g('#cons th.row').position === 'sticky' && g('#vowel-chart').overflowX === 'auto' && g('#cons .tel .te').fontFamily.includes('Noto Sans Telugu'); }),
    'Sound Charts draws the vowel chart and the grid: shared sounds highlighted, row names pinned, both charts scroll sideways inside their own box');
  ok(await fr0.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Sound Charts never makes the page itself scroll sideways');
  for (const [id, total] of [['phonemes', 51], ['diacritics', 51], ['conjuncts', 40], ['words', 20], ['lookalikes', 40]]) { fr0 = await frameOf(id);
    ok(await fr0.evaluate(([id, total]) => !!window.GameCore && GameCore.current.id === id && GameCore.current.total === total && GameCore.current.deck.length === total && document.querySelectorAll('.kb-btn').length > 1 && !!document.getElementById('retry-btn') && document.getElementById('s-total').textContent === String(total), [id, total]), id + ' runs on game-core.js (' + total + ' cards dealt, complete screen in place)'); }
  // Phonemes opens with the session popup over everything; Enter starts, and Cancel on a fresh open goes back to Home
  fr0 = await frameOf('phonemes');
  ok(await fr0.evaluate(() => { const s = document.getElementById('setup'), r = s.getBoundingClientRect(), box = s.querySelector('.setup-box').getBoundingClientRect(), x = id => document.getElementById(id).getBoundingClientRect();
    return !s.hidden && r.width === innerWidth && r.height === innerHeight && s.contains(document.elementFromPoint(30, 30)) && s.contains(document.elementFromPoint(innerWidth / 2, innerHeight - 30)) && box.width <= 440 && box.left > 0
      && x('setup-cancel').right < x('setup-title').left && x('setup-title').right < x('setup-start').left && Math.abs(x('setup-cancel').top - x('setup-start').top) < 2 && x('setup-rounds').right < x('setup-rounds-n').left
      && Math.abs((x('group-kb').left + x('group-kb').right) / 2 - (x('rev-btn').left + x('rev-btn').right) / 2) < 2 && x('rev-btn').bottom < x('setup-rounds').top && x('setup-rounds').bottom < x('setup-misses').top && x('setup-misses').bottom < x('group-kb').top
      && document.activeElement.id === 'setup-start'; }), 'Phonemes opens with the session popup covering the page: Cancel top left, Start top right, the direction first, then the two sliders, then the checkboxes in line under the 🔀 button, the rounds box to the right of its slider, Start focused');
  await fr0.focus('#highlight-correct');
  ok(await fr0.evaluate(() => { const row = document.getElementById('highlight-correct').closest('.setup-opt'), g = getComputedStyle(row), r = row.getBoundingClientRect(), t = row.querySelector('.menu-txt span').getBoundingClientRect(), b = document.getElementById('highlight-correct').getBoundingClientRect(), dir = document.getElementById('setup-dir').getBoundingClientRect(), box = document.querySelector('.setup-box').getBoundingClientRect();
    return g.outlineStyle === 'solid' && g.outlineWidth === '1px' && t.left - r.left >= 7 && t.top - r.top >= 5 && r.bottom - t.bottom >= 5 && r.right - b.right >= 7 && r.left > box.left + 4 && r.right < box.right - 4 && Math.abs(t.left - dir.left) < 1; }),
    'the outline around a checkbox row in use is 1px, with room on every side of the words and the box, inside the popup; the words stay in line with the direction');
  await fr0.focus('#setup-start');
  await fr0.fill('#setup-rounds-n', '4'); await fr0.press('#setup-rounds-n', 'Enter'); await pg.waitForTimeout(150);
  ok(await fr0.evaluate(() => document.getElementById('setup').hidden && GameCore.current.total === 4 && document.querySelectorAll('#kb-area button.kb-btn[data-ipa]').length === 51 && !document.querySelector('.menu-btn')), 'typing 4 in the box and pressing Enter starts a session of 4 (all 51 keys, no ⋮ menu)');
  await fr0.click('#kb-area button.kb-btn[data-ipa]'); await pg.waitForTimeout(100);
  ok(await fr0.evaluate(() => GameCore.current.attempts === 1), 'with the popup closed the keyboard takes taps again');
  // a wrong pick: the line under the card shows it (not the answer) and stays for about a second and a half
  await pg.waitForTimeout(1600);
  const pickedText = await fr0.evaluate(() => { const b = [...document.querySelectorAll('#kb-area .gkb-letters button.kb-btn[data-ipa]')].find(k => k.dataset.ch !== GameCore.current.current.ch); b.click(); return b.textContent; });
  await pg.waitForTimeout(900);          // (well inside the 1.5 seconds, so a slow machine does not miss it)
  ok(await fr0.evaluate(t => { const f = document.getElementById('feedback'); return f.textContent === '✗  /' + t + '/' && f.getBoundingClientRect().height > 0 && GameCore.current.locked; }, pickedText), 'a wrong pick is shown under the card (✗ and the key that was pressed) and is still there after 0.9 seconds');
  await pg.waitForTimeout(1000);
  ok(await fr0.evaluate(() => document.getElementById('feedback').textContent === '' && !GameCore.current.locked), 'and gone by 1.9 seconds, with the next card ready');
  await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForTimeout(150);      // leave, so the page is opened afresh
  fr0 = await frameOf('phonemes');
  await fr0.click('#setup-cancel'); await pg.waitForTimeout(250);
  ok(await pg.evaluate(() => !document.getElementById('home').hidden && document.getElementById('app').hidden && (location.hash === '#/' || location.hash === '')), 'Cancel on the popup, before anything is played, goes back to Home');
  // Diacritics and Conjuncts open the same way; Conjuncts starts at its usual 40 of 83
  for (const [id, title, rounds, top] of [['diacritics', 'Diacritics', '51', '51'], ['conjuncts', 'Conjuncts', '40', '83']]) {
    fr0 = await frameOf(id);
    ok(await fr0.evaluate(([title, rounds, top]) => { const s = document.getElementById('setup'), r = s.getBoundingClientRect(), x = i => document.getElementById(i).getBoundingClientRect();
      return !s.hidden && r.width === innerWidth && r.height === innerHeight && s.contains(document.elementFromPoint(innerWidth / 2, innerHeight - 30)) && document.getElementById('setup-title').textContent === title
        && document.getElementById('setup-rounds').value === rounds && document.getElementById('setup-rounds').max === top && document.getElementById('setup-misses-out').textContent === 'Unlimited' && document.getElementById('setup-misses-note').textContent === 'Never ends early' && x('setup-misses').bottom <= x('setup-misses-note').top && x('setup-misses-note').height > 0 && x('setup-misses-note').bottom < x('group-kb').top
        && x('rev-btn').bottom < x('setup-rounds').top && x('setup-misses').bottom < x('group-kb').top && Math.abs((x('group-kb').left + x('group-kb').right) / 2 - (x('rev-btn').left + x('rev-btn').right) / 2) < 2
        && !document.querySelector('.menu-btn') && !document.querySelector('.g-header .rev-btn') && document.activeElement.id === 'setup-start'; }, [title, rounds, top]),
      title + ' opens with the session popup covering the page (' + rounds + ' rounds of ' + top + ', no game over), with no ⋮ menu or 🔀 left in the header');

    await fr0.fill('#setup-rounds-n', '3'); await fr0.evaluate(() => { const m = document.getElementById('setup-misses'); m.value = 2; m.dispatchEvent(new Event('input', { bubbles: true })); });
    await fr0.press('#setup-rounds-n', 'Enter'); await pg.waitForTimeout(150);
    ok(await fr0.evaluate(() => { const st = document.getElementById('s-lives'), r = st.getBoundingClientRect(), c = document.getElementById('s-total').getBoundingClientRect();
      return document.getElementById('setup').hidden && GameCore.current.total === 3 && GameCore.current.limit === 2 && !st.hidden && r.width > 0 && r.left > c.right && Math.abs((r.top + r.bottom) / 2 - (c.top + c.bottom) / 2) < 4 && st.textContent === '\u{1F90D}\u{1F9E1}' && st.getAttribute('aria-label') === 'Mistakes left: 2' && document.documentElement.scrollWidth <= innerWidth; }),
      title + ': Enter starts 3 rounds with game over at 2; the header shows two hearts (white, orange) after the counters, on their line');
    ok(await fr0.evaluate(() => { const g = GameCore.current, st = document.getElementById('s-lives'), seen = [null, 20, 4, 3, 2, 1, 'over'].map(n => { if (n === 'over') { g.start({ misses: 1 }); g.judge(false); } else g.start({ misses: n });
        const r = st.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(st); const t = range.getBoundingClientRect();
        return { w: Math.round(r.width * 10), total: Math.round(document.getElementById('s-total').getBoundingClientRect().left * 10), rem: Math.round(document.getElementById('s-rem').getBoundingClientRect().left * 10), fits: t.width <= r.width + 0.5, flush: Math.abs(t.right - r.right) < 2 }; });
      return seen.every(s => s.w === seen[0].w && s.total === seen[0].total && s.rem === seen[0].rem && s.fits && s.flush); }),
      title + ': the hearts keep one width with no limit (❤️×♾️), at 20, 4, 3, 2, and 1 left, and at game over (⭕), at the right of their box, so the counters beside them do not move');
    await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForTimeout(150);
  }
  // Words: a whole word on a wider card, its meaning above, a row of boxes under it; the character being spelled in the accent color
  fr0 = await frameOf('words');
  ok(await fr0.evaluate(() => { const s = document.getElementById('setup'), r = s.getBoundingClientRect(), x = i => document.getElementById(i).getBoundingClientRect();
    return !s.hidden && r.width === innerWidth && r.height === innerHeight && document.getElementById('setup-title').textContent === 'Words' && document.getElementById('setup-rounds').value === '20' && document.getElementById('setup-rounds').max === '250'
      && !document.getElementById('rev-btn') && !document.getElementById('setup-dir-row') && x('setup-rounds').bottom < x('setup-misses').top && x('setup-misses').bottom < x('group-kb').top && !document.querySelector('.menu-btn') && document.activeElement.id === 'setup-start'; }),
    'Words opens with the session popup (20 rounds of 250), with no direction row and no ⋮ menu');
  await fr0.press('#setup-start', 'Enter'); await pg.waitForTimeout(150);
  const ACCENT = 'rgb(201, 152, 26)', TEXT = 'rgb(251, 248, 238)', ERROR = 'rgb(248, 113, 113)', SUCCESS = 'rgb(74, 222, 128)';
  const wordsLook = () => fr0.evaluate(() => { const x = e => e.getBoundingClientRect(), $ = i => document.getElementById(i), card = x($('char-card')), syl = [...document.querySelectorAll('#tel-char .syl')];
    const boxes = [...document.querySelectorAll('.sp-slot')].map(x), rows = [...document.querySelectorAll('#kb-area .gkb-letters > .kb-row')].map(r => [...r.children].map(x));
    return { en: x($('word-en')), card, word: x($('tel-char')), spell: x($('spell')), fb: x($('feedback')), kb: x($('kb-area')), rows, boxRows: new Set(boxes.map(b => Math.round(b.top))).size, boxes: boxes.length,
      colors: syl.map(e => getComputedStyle(e).color), size: parseFloat(getComputedStyle($('tel-char')).fontSize), enText: $('word-en').textContent, enFont: getComputedStyle($('word-en')).fontFamily }; });
  await fr0.evaluate(() => { GameCore.current.put(TeluguWords.get('పుస్తకం')); });
  let wl = await wordsLook();
  ok(wl.enText === 'book' && wl.en.bottom <= wl.card.top && wl.en.height >= 18 && Math.abs((wl.en.left + wl.en.right) / 2 - (wl.card.left + wl.card.right) / 2) < 1 && /Inter/.test(wl.enFont), 'Words: the meaning sits above the card, centered on it');
  ok(Math.round(wl.card.width) === 420 && Math.round(wl.card.height) === 144 && wl.card.bottom <= wl.spell.top && wl.spell.bottom <= wl.fb.top && wl.fb.bottom <= wl.kb.top, 'Words: the card is wider than a single character\'s (420 × 144); under it the row of boxes, the feedback line, then the keyboards');
  ok(wl.colors.join('|') === [ACCENT, TEXT, TEXT].join('|'), 'Words: the character being spelled is in the accent color (gold), the rest of the word in the text color');
  ok(wl.boxes === 8 && wl.boxRows === 1 && wl.rows.length === 6 && wl.rows.slice(0, 5).every(r => r.length === 10 && new Set(r.map(k => Math.round(k.width))).size === 1 && new Set(r.map(k => Math.round(k.top))).size === 1), 'Words: eight boxes in one row; one keyboard, laid out as the Telugu keyboard, ten keys of one width a row');
  // every word fits its card, at the size its length gives it
  const fits = () => fr0.evaluate(() => { const G = GameCore.current, card = document.getElementById('char-card'), tel = document.getElementById('tel-char'), bad = [], sizes = {};
    for (const w of TeluguWords.words) { G.put(w); const c = card.getBoundingClientRect(), t = tel.getBoundingClientRect(); sizes[w.syllables.length] = parseFloat(getComputedStyle(tel).fontSize);
      if (t.width > c.width - 24 || t.left < c.left + 10 || t.right > c.right - 10 || document.getElementById('spell').getBoundingClientRect().width > innerWidth) bad.push(w.te); }
    G.start(); return { bad, sizes, sideways: document.documentElement.scrollWidth > innerWidth }; });
  let ft = await fits();
  ok(ft.bad.length === 0 && !ft.sideways && ft.sizes[1] === ft.sizes[2] && ft.sizes[2] > ft.sizes[3] && ft.sizes[3] > ft.sizes[4] && ft.sizes[4] > ft.sizes[5] && ft.sizes[5] >= 40,
    'Words: all 250 words fit inside the card with room to spare; longer words are set smaller (' + [1, 2, 3, 4, 5].map(n => ft.sizes[n]).join(', ') + 'px) ' + ft.bad.join(' '));
  // a wrong pick is not judged; the last pick checks the word: the wrong character red, its wrong box red, for a second and a half
  await fr0.evaluate(() => { GameCore.current.put(TeluguWords.get('పుస్తకం')); const hit = ipa => [...document.querySelectorAll('#kb-area button.kb-btn')].find(b => b.dataset.ipa === ipa).click(); hit('p'); hit('u'); hit('s'); hit('k'); });
  ok(await fr0.evaluate(([ACCENT, TEXT]) => { const syl = [...document.querySelectorAll('#tel-char .syl')].map(e => getComputedStyle(e).color), boxes = [...document.querySelectorAll('.sp-slot')];
    return syl.join('|') === [TEXT, ACCENT, TEXT].join('|') && boxes.slice(0, 4).map(b => b.textContent).join(' ') === 'p u s k' && !document.querySelector('.sp-slot.slip, .kb-btn.ok, .kb-btn.err') && !document.getElementById('char-card').classList.contains('wrong')
      && getComputedStyle(document.querySelector('#kb-area .gkb-back')).opacity === '1' && !GameCore.current.locked; }, [ACCENT, TEXT]),
    'Words: a wrong pick is not judged: it fills its box with no mark anywhere, the character stays gold, and ⌫ is lit');
  await fr0.click('#kb-area .gkb-letters .gkb-back');
  await fr0.evaluate(() => { const parts = GameCore.current.current.syllables.flatMap(s => s.parts); const hit = (k, ipa) => [...document.querySelectorAll('#kb-area button.kb-btn')].find(b => b.dataset.kind === k && b.dataset.ipa === ipa).click();
    hit('c', 'k'); parts.slice(4).forEach(p => hit(p.kind, p.key)); });
  await pg.waitForTimeout(400);                          // past the colors' fade
  { const res = await fr0.evaluate(([ACCENT, TEXT, ERROR]) => { const c = s => getComputedStyle(document.querySelector(s)), syl = [...document.querySelectorAll('#tel-char .syl')].map(e => getComputedStyle(e).color), boxes = [...document.querySelectorAll('.sp-slot')];
    return syl.join('|') === [TEXT, ERROR, TEXT].join('|') && c('#feedback').color === ERROR && document.getElementById('feedback').textContent === '✗  2 of 3 characters right  ·  /pust̪ɐkɐm/'
      && getComputedStyle(boxes[3]).borderBottomColor === ERROR && getComputedStyle(boxes[3]).color === ERROR && boxes[3].textContent === 'k' && document.querySelectorAll('.sp-slot.slip').length === 1
      && c('#kb-area .gkb-back').opacity === '0.3' && GameCore.current.locked || JSON.stringify({ syl, fb: document.getElementById('feedback').textContent, b3: boxes[3] && [boxes[3].textContent, getComputedStyle(boxes[3]).color], slips: document.querySelectorAll('.sp-slot.slip').length, op: c('#kb-area .gkb-back').opacity, locked: GameCore.current.locked, te: GameCore.current.current && GameCore.current.current.te }); }, [ACCENT, TEXT, ERROR]);
  ok(res === true,
    'Words: ⌫ takes a pick back; the last pick checks the word: the character with a wrong sound red, that box red (showing what was picked), the line saying how much was right; ⌫ dimmed; the game is held' + (res === true ? '' : ' ' + res)); }
  await pg.waitForTimeout(1600);
  ok(await fr0.evaluate(() => !GameCore.current.locked && GameCore.current.current.te !== 'పుస్తకం' && !document.querySelector('.sp-slot.slip') && document.getElementById('feedback').classList.contains('hint')),
    'Words: a second and a half later the next word is up, clean');
  // on a phone: the vowel keyboard comes first, the longest words still fit, nothing scrolls sideways
  await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForTimeout(150);
  {
    const ph = await b.newPage({ viewport: { width: 390, height: 780 } }); ph.on('pageerror', e => errs.push('words (phone): ' + e.message));
    await ph.goto('http://localhost:8779/alphabet/04_words.html'); await ph.waitForTimeout(400); await ph.click('#setup-start'); await ph.waitForTimeout(150);
    const r = await ph.evaluate(() => { const G = GameCore.current, card = document.getElementById('char-card'), tel = document.getElementById('tel-char'), bad = [], sizes = {};
      for (const w of TeluguWords.words) { G.put(w); const c = card.getBoundingClientRect(), t = tel.getBoundingClientRect(); sizes[w.syllables.length] = parseFloat(getComputedStyle(tel).fontSize);
        if (t.width > c.width - 16 || t.left < c.left + 6 || t.right > c.right - 6 || document.documentElement.scrollWidth > innerWidth) bad.push(w.te); }
      G.put(TeluguWords.get('ధన్యవాదాలు'));
      const x = e => e.getBoundingClientRect(), kb = x(document.querySelector('#kb-area .gkb')), sp = x(document.getElementById('spell'));
      return { bad, sizes, card: Math.round(x(card).width), vFirst: kb.left >= 0 && kb.right <= innerWidth && [...document.querySelectorAll('#kb-area .kb-btn')].every(b => b.scrollWidth <= b.clientWidth + 1), spell: sp.left >= 0 && sp.right <= innerWidth, boxes: [...document.querySelectorAll('.sp-slot')].every(b => x(b).left >= 0 && x(b).right <= innerWidth),
        en: x(document.getElementById('word-en')).bottom <= x(card).top, sideways: document.documentElement.scrollWidth > innerWidth, header: x(document.getElementById('s-lives')).right <= innerWidth }; });
    ok(r.bad.length === 0 && !r.sideways && r.card === 358 && r.sizes[5] < r.sizes[4] && r.sizes[4] < r.sizes[3], 'Words on a phone (390px): the card takes the width there is (358px) and every word still fits, the long ones a size smaller (' + [3, 4, 5].map(n => r.sizes[n]).join(', ') + 'px) ' + r.bad.join(' '));
    ok(r.vFirst && r.spell && r.boxes && r.en && r.header, 'Words on a phone: the keyboard fits the screen, every face inside its key; the eleven boxes of the longest word wrap inside the screen; the header fits');
    // the keyboard stays put while words are spelled, ⌫'d, and checked (the hint is one line, so its going moves nothing)
    await ph.evaluate(() => GameCore.current.start()); await ph.waitForTimeout(100);
    const tops = await ph.evaluate(async () => { const moved = [];       // within each word (a long word's boxes wrap to two rows on a phone, so words differ)
      for (let r = 0; r < 4; r++) { const seen = new Set(), top = () => seen.add(Math.round(document.querySelector('#kb-area .gkb').getBoundingClientRect().top)), parts = GameCore.current.current.syllables.flatMap(s => s.parts), te = GameCore.current.current.te; top();
        parts.forEach((p, i) => { const [k, v] = i === 0 && r % 2 ? ['c', 'k'] : [p.kind, p.key]; [...document.querySelectorAll('#kb-area button.kb-btn')].find(b => b.dataset.kind === k && b.dataset.ipa === v).click(); top();
          if (i === 0) { document.querySelector('#kb-area .gkb-back').click(); top(); [...document.querySelectorAll('#kb-area button.kb-btn')].find(b => b.dataset.kind === k && b.dataset.ipa === v).click(); } });
        top(); await new Promise(res => setTimeout(res, 300)); top(); if (seen.size > 1) moved.push(te + ' ' + [...seen].join('/')); await new Promise(res => setTimeout(res, 1300)); }
      return moved; });
    ok(tops.length === 0, 'Words on a phone: within a word the keyboard stays put through picks, ⌫, and the check, right or wrong ' + tops.join(', '));
    await ph.close();
  }
  // The games' keyboard (telugu-keyboard.js board()): always the whole Telugu keyboard, both pages; what a game does not use is dimmed
  for (const vp of [{ width: 1100, height: 900, n: 'desktop' }, { width: 390, height: 780, n: 'phone' }]) {
    const gp = await b.newPage({ viewport: vp }); gp.on('pageerror', e => errs.push('keyboard (' + vp.n + '): ' + e.message));
    const geo = () => gp.evaluate(() => { const R = e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
      const pg = [...document.querySelectorAll('#kb-area .gkb-page')], rows = pg.map(p => [...p.children].map(r => [...r.children].map(R)));
      return { rows, back: pg.map(p => JSON.stringify(R(p.querySelector('.gkb-back')))), bottom: rows.map(r => JSON.stringify(r.at(-1))), tall: pg.map(p => Math.round(p.getBoundingClientRect().height)),
        heights: [...new Set(pg.flatMap(p => [...p.querySelectorAll('.kb-btn')].map(k => Math.round(k.getBoundingClientRect().height))))], kb: JSON.stringify(R(document.querySelector('#kb-area .gkb'))),
        slots: [...document.querySelectorAll('.slot')].map(e => Math.round(e.getBoundingClientRect().height)), header: Math.round(document.querySelector('.g-header').getBoundingClientRect().height),
        sideways: document.documentElement.scrollWidth > innerWidth, over: [...document.querySelectorAll('#kb-area .kb-btn')].filter(k => k.offsetParent && k.scrollWidth > k.clientWidth + 1).map(k => k.textContent) }; });
    for (const page of ['01_phonemes', '02_diacritics', '03_conjuncts', '04_words']) {
      await gp.goto('http://localhost:8779/alphabet/' + page + '.html'); await gp.waitForTimeout(300); await gp.click('#setup-start'); await gp.waitForTimeout(150);
      const g = await geo(), r0 = g.rows[0], w = r => r.map(k => k[2]);
      const ratio = w(r0[5]).map(x => Math.round(x / w(r0[0])[0] * 2) / 2).join(' ');
      ok(r0.length === 6 && r0.slice(0, 5).every(r => r.length === 10 && new Set(w(r)).size === 1) && ratio === '1.5 1 5 1 1.5' && g.heights.length === 1 && g.tall[0] === g.tall[1] && g.back[0] === g.back[1] && g.bottom[0] === g.bottom[1] && !g.sideways && g.over.length === 0,
        vp.n + ' ' + page + ': the whole Telugu keyboard: five rows of ten keys of one width, the bottom row 1½ 1 5 1 1½; every key one height (' + g.heights + 'px) on both pages, which are as tall as each other, with ⌫ and the bottom row in the same place; nothing scrolls sideways ' + g.over.join(' '));
    }
    // dimmed keys look dimmed, and do nothing
    ok(await gp.evaluate(() => { const off = document.querySelector('#kb-area .gkb-off'), cs = getComputedStyle(off), r = off.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return cs.opacity === '0.3' && cs.pointerEvents === 'none' && (!hit || !hit.closest('button')); }), vp.n + ': a dimmed key is faint (opacity .3) and takes no taps');
    // Conjuncts, reversed: the conjunct in the making on the keys, ⌫, and nothing moves
    await gp.goto('http://localhost:8779/alphabet/03_conjuncts.html'); await gp.waitForTimeout(300); await gp.click('#rev-btn'); await gp.click('#setup-start'); await gp.waitForTimeout(150);
    await gp.evaluate(() => GameCore.current.put(TeluguData.clusters.find(c => c.glyph === 'ష్ట్ర')));
    const before = await geo(), backLook = () => gp.evaluate(() => [...document.querySelectorAll('#kb-area .gkb-back')].map(b => getComputedStyle(b).opacity + (b.disabled ? ' off' : ' on')).join());
    ok(await backLook() === '0.3 off,0.3 off', vp.n + ' Conjuncts: before a pick ⌫ is dimmed and off');
    const press = ch => gp.evaluate(c => [...document.querySelectorAll('#kb-area button.kb-btn[data-ch]')].find(b => b.dataset.ch === c).click(), ch);
    await press('ష'); await press('ట'); await gp.waitForTimeout(60);
    const mid = await geo();
    ok(await gp.evaluate(() => [...document.querySelectorAll('#kb-area button.kb-btn[data-ch]')].find(b => b.dataset.ch === 'ర').textContent) === 'ష్ట్ర' && await backLook() === '1 on,1 on'
      && mid.kb === before.kb && JSON.stringify(mid.heights) === JSON.stringify(before.heights) && JSON.stringify(mid.slots) === JSON.stringify(before.slots) && mid.over.length === 0,
      vp.n + ' Conjuncts: after ష and ట the keys show ష్ట్ర …, ⌫ is lit; no key, slot, or the keyboard has moved or grown ' + mid.over.join(' '));
    await gp.click('#kb-area .gkb-page.on .gkb-back'); await gp.waitForTimeout(40);
    ok(await gp.evaluate(() => [...document.querySelectorAll('#slots .slot-val')].map(v => v.textContent).join('|')) === 'ష|–|–', vp.n + ' Conjuncts: tapping ⌫ clears the last pick');
    await press('ట'); await press('ర'); await gp.waitForTimeout(100);
    const after = await geo();
    ok(after.kb === before.kb && JSON.stringify(after.slots) === JSON.stringify(before.slots), vp.n + ' Conjuncts: answered, the keyboard is still where it was');
    // the header keeps its height while the counters change (9 → 10 correct, 51 → 9 left)
    await gp.goto('http://localhost:8779/alphabet/02_diacritics.html'); await gp.waitForTimeout(300); await gp.click('#setup-start'); await gp.waitForTimeout(150);
    const heads = await gp.evaluate(async () => { const G = GameCore.current, out = new Set(), kb = new Set();
      for (let i = 0; i < 14; i++) { const c = G.current; [...document.querySelectorAll('#kb-area button.kb-btn[data-kind="c"]')].find(b => b.dataset.ipa === c.c.ipa).click(); [...document.querySelectorAll('#kb-area button.kb-btn[data-kind="v"]')].find(b => b.dataset.ipa === c.v.ipa).click();
        out.add(Math.round(document.querySelector('.g-header').getBoundingClientRect().height)); kb.add(Math.round(document.querySelector('#kb-area .gkb').getBoundingClientRect().top)); await new Promise(r => setTimeout(r, 950)); }
      return { h: [...out], kb: [...kb], done: G.completed }; });
    ok(heads.done >= 10 && heads.h.length === 1 && heads.kb.length === 1, vp.n + ' Diacritics: as the counters grow a digit (' + heads.done + ' correct) the header keeps its height (' + heads.h + 'px) and the keyboard stays put');
    // Diacritics, reversed: syllables on the sign keys fit them
    await gp.goto('http://localhost:8779/alphabet/02_diacritics.html'); await gp.waitForTimeout(300); await gp.click('#rev-btn'); await gp.click('#setup-start'); await gp.waitForTimeout(150);
    const d0 = await geo();
    await gp.evaluate(() => [...document.querySelectorAll('#kb-area button.kb-btn[data-kind="c"]')].find(b => b.textContent === 'క్ష').click()); await gp.waitForTimeout(60);
    const d1 = await geo();
    ok(await gp.evaluate(() => document.querySelector('#kb-area .gkb').classList.contains('syl') && [...document.querySelectorAll('#kb-area button.kb-btn[data-kind="v"]')].some(b => b.textContent === 'క్షౌ')) && d1.over.length === 0 && d1.kb === d0.kb && JSON.stringify(d1.slots) === JSON.stringify(d0.slots),
      vp.n + ' Diacritics reversed: with క్ష picked the sign keys read క్షా … క్షౌ, each inside its key, and nothing moves ' + d1.over.join(' '));
    await gp.close();
  }
  // The complete screen inside the app: Home and Play Again under the results; Home goes back to the home view
  { const fc = await frameOf('phonemes');
    await fc.evaluate(() => { document.getElementById('setup-rounds').value = document.getElementById('setup-rounds-n').value = '1'; }); await fc.click('#setup-start');
    await fc.evaluate(() => { const ch = GameCore.current.current.ch; [...document.querySelectorAll('#kb-area button.kb-btn[data-ch]')].find(b => b.dataset.ch === ch).click(); }); await pg.waitForTimeout(900);
    const cs = await fc.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(), st = document.querySelector('.c-stats').getBoundingClientRect(), h = r('home-btn'), a = r('retry-btn'), cs = getComputedStyle(document.getElementById('home-btn'));
      return document.getElementById('g-complete').classList.contains('show') && h.top > st.bottom && Math.abs(h.top - a.top) < 1 && Math.abs(h.height - a.height) < 1 && h.right < a.left && cs.backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(document.getElementById('retry-btn')).backgroundColor !== 'rgba(0, 0, 0, 0)'; });
    ok(cs, 'complete screen: Home (outlined) and Play Again (filled) side by side, one height, beneath the results');
    ok(await fc.evaluate(async () => { const b = document.getElementById('home-btn'), i = b.querySelector('.c-home-icon'), r = i.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(b.lastChild); const tr = t.getBoundingClientRect(), s = getComputedStyle(i);
      const img = new Image(); img.src = '../telusu.svg'; await img.decode();
      return Math.round(r.width) === 18 && Math.round(r.height) === 18 && r.right < tr.left && Math.abs((r.top + r.bottom) / 2 - (tr.top + tr.bottom) / 2) < 2 && /telusu\.svg/.test(s.maskImage || s.webkitMaskImage) && s.backgroundColor === getComputedStyle(b).color && img.naturalWidth > 0; }),
      'Home: the app\'s mark (telusu.svg) to the left of the text, 18px, centered on it, drawn in the button\'s own color');
    ok(await pg.evaluate(() => { const b = document.querySelector('.app-bar .back'), i = b.querySelector('.back-icon'), r = i.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(b.lastChild); const tr = t.getBoundingClientRect(), s = getComputedStyle(i);
      return Math.round(r.width) === 16 && Math.round(r.height) === 16 && r.right < tr.left && Math.abs((r.top + r.bottom) / 2 - (tr.top + tr.bottom) / 2) < 2 && /telusu\.svg/.test(s.maskImage || s.webkitMaskImage) && s.backgroundColor === getComputedStyle(b).color; }),
      'app bar: the app\'s mark (telusu.svg) left of "Home", 16px, centered on the text, drawn in the link\'s own color');
    await fc.click('#home-btn'); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => location.hash) === '#/', 'Home goes back to the app\'s home view: ' + await pg.evaluate(() => location.hash));
    await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(150); }
  fr0 = await frameOf('lookalike-builder');
  ok(await fr0.evaluate(() => document.querySelectorAll('#kCons .key').length === TeluguData.consonants.length && document.querySelectorAll('#kDigits .key').length === TeluguData.digits.length && !!LookalikeData.rows), 'the Lookalike Builder draws its keys from TeluguData and has LookalikeData\'s CSV reader');
  // its bar (the switch, the character, its lookalikes) stays under the header while the keyboard scrolls
  await fr0.click('#kb .key[data-ch="క"]');
  ok(await fr0.evaluate(() => { const g = s => getComputedStyle(document.querySelector(s)); return document.querySelector('.mode-opt[aria-checked="true"]').dataset.mode === 'looks' && g('.kb').boxShadow.startsWith('rgb(201, 152, 26) 0px 3px 0px 0px inset') && g('.keys.c').gridTemplateColumns.split(' ').length === 10; }),
    'the Lookalike Builder: choosing a character switches to "Looks Like" (a gold bar along the top of the keyboard); consonants run ten to a row on a wide screen');
  // (the header's height depends on the font in use, so the bar must follow the header and not a fixed number)
  const pinned = () => fr0.evaluate(async () => { const frames = n => new Promise(r => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : r()); step(); });
    await frames(3); window.scrollTo(0, 400); await frames(2);
    const head = document.querySelector('.g-header').getBoundingClientRect(), bar = document.querySelector('.pick').getBoundingClientRect();
    const r = { scrolled: window.scrollY > 100, headTop: head.top, gap: bar.top - head.bottom, height: head.height }; window.scrollTo(0, 0); return r; });
  let pin = await pinned();
  ok(pin.scrolled && Math.abs(pin.headTop) < 0.6 && Math.abs(pin.gap) < 0.6, 'the Lookalike Builder: the header and the character bar stay in view when the page scrolls, the bar right under the header (a ' + pin.height + 'px header here)');
  await fr0.addStyleTag({ content: '.g-header .g-title { font-size: 22px !important; line-height: 2 !important; }' });
  const taller = await pinned();
  ok(taller.height > pin.height + 10 && Math.abs(taller.headTop) < 0.6 && Math.abs(taller.gap) < 0.6, 'the Lookalike Builder: when the header is a different height (another font, larger text) the bar still sits right under it');
  // the reference pages scroll as a whole (the window, not <body>), with no header bar of their own; on a wide screen the
  // Vowel Diacritics chart's row of signs stays at the top of the page while its rows scroll under it
  for (const id of ['rosetta', 'signs-conjuncts', 'sound-charts']) { const f = await frameOf(id);
    ok(await f.evaluate(async () => { window.scrollTo(0, 600); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const r = window.scrollY > 300 && document.body.scrollTop === 0 && !document.querySelector('.g-header'); window.scrollTo(0, 0); return r; }),
      id + ': the page scrolls as a whole, with no header bar'); }
  { const f = await frameOf('signs-conjuncts');
    ok(await f.evaluate(async () => { const t = document.getElementById('chart'); window.scrollTo(0, t.getBoundingClientRect().top + scrollY + 300); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const th = document.querySelector('#chart thead th:nth-child(2)').getBoundingClientRect(); const r = Math.round(th.top) === 0 && t.getBoundingClientRect().top < -200; window.scrollTo(0, 0); return r; }),
      'signs-conjuncts: on a wide screen the chart\'s row of signs stays at the very top while its rows scroll under it'); }
  // The notation chosen on the home page reaches the next page opened (each page is loaded afresh from Home)
  await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(150);
  // It is in the Settings menu, which the ☰ button at the top right opens
  ok(await top.evaluate(() => { const x = s => document.querySelector(s).getBoundingClientRect(), hero = x('.hero'), title = x('.hero-title'), prof = x('#profile-btn'), set = x('#settings-btn');
    return prof.left > title.right && set.left > prof.right && Math.abs(set.right - hero.right) < 1 && Math.abs(prof.top - set.top) < 1 && prof.width >= 36 && set.width >= 36 && x('#settings-menu').width === 0
      && getComputedStyle(document.querySelector('#settings-btn svg')).fill === 'none'; }), 'the top right of the home page: the Profile button, then ☰ against the right edge, both on the title\'s line; the menu is closed');
  // Log In (sync.js runs: the app comes from a web server here) sits just before them, on the same line, the same height
  ok(await top.evaluate(() => { const x = s => document.querySelector(s).getBoundingClientRect(), title = x('.hero-title'), acc = x('#account-btn'), prof = x('#profile-btn');
    return !document.getElementById('account').hidden && document.getElementById('account-btn').textContent === 'Log In' && acc.left > title.right && prof.left > acc.right && Math.abs(acc.top - prof.top) < 1 && Math.abs(acc.height - prof.height) < 1 && document.getElementById('account-name').hidden; }),
    'Log In sits before the Profile button, on the same line and as tall, with no name beside it (logged out)');
  await pg.click('#settings-btn'); await pg.waitForTimeout(100);
  ok(await top.evaluate(() => { const x = s => document.querySelector(s).getBoundingClientRect(), menu = x('#settings-menu'), btn = x('#settings-btn'), seg = x('#prefs .seg-opt.on');
    return menu.width > 150 && menu.top >= btn.bottom && Math.abs(menu.right - btn.right) < 1 && menu.left >= 0 && menu.right <= innerWidth
      && document.querySelector('#settings-menu').contains(document.elementFromPoint(seg.left + seg.width / 2, seg.top + seg.height / 2)) && document.documentElement.scrollWidth <= innerWidth; }),
    '☰ opens the Settings menu under itself, lined up with its right edge, over the page and inside the window');
  ok(await top.evaluate(() => [...document.querySelectorAll('#prefs .seg-opt[data-setting="notation"]')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' ')) === 'IPA* ISO', 'the menu shows the IPA | ISO control, IPA selected');
  ok(await css(top, '.seg-opt.on', 'background-color') !== await css(top, '.seg-opt:not(.on)', 'background-color') && await css(top, '.settings-menu', 'position') === 'absolute', 'the control is styled by home.css (selected option highlighted)');
  await pg.click('#prefs .seg-opt[data-value="iso"]');
  ok(await top.evaluate(() => !document.getElementById('settings-menu').hidden && document.querySelector('#prefs .seg-opt.on').textContent === 'ISO'), 'choosing ISO leaves the menu open, with ISO selected');
  fr0 = await frameOf('phonemes');
  ok(await fr0.evaluate(() => document.getElementById('g-title').textContent + '|' + [...document.querySelectorAll('.kb-btn')].find(b => b.dataset.ch === 'క').textContent + '|' + TeluguData.notation.id) === 'Telugu → ISO|ka|iso', 'after choosing ISO, Phonemes opens in ISO (title "Telugu → ISO", key "ka")');
  fr0 = await frameOf('conjuncts');
  ok(await fr0.evaluate(() => { document.getElementById('rev-btn').click(); document.getElementById('setup-start').click(); GameCore.current.put(TeluguData.clusters.find(c => c.glyph === 'క్ష')); const t = document.getElementById('tel-char'); return t.textContent + '|' + getComputedStyle(t).fontFamily.split(',')[0].replace(/['"]/g, ''); }) === 'kṣa|Noto Sans', 'Conjuncts reversed shows kṣa on the card, in the Latin face');
  fr0 = await frameOf('sound-charts');
  ok(await fr0.evaluate(() => { const k = [...document.querySelectorAll('#cons .ph')].find(p => p.dataset.ipa === 'k'); return k.querySelector('.tel .snd').textContent + '|' + k.querySelector('.eng .snd').textContent; }) === 'ka|/k/', 'Sound Charts in ISO: క is labeled ka, English k stays /k/');
  fr0 = await frameOf('review');
  ok(await fr0.evaluate(() => !!window.TeluguData && TeluguData.notation.id === 'iso'), 'Review loads the letter data and the notation too');
  await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(150);
  ok(await top.evaluate(() => document.querySelector('#prefs .seg-opt.on').textContent + '|' + document.getElementById('settings-menu').hidden) === 'ISO|true', 'the choice is still selected back on Home (the menu closed when a page was opened)');
  await pg.click('#settings-btn'); await pg.click('#prefs .seg-opt[data-value="ipa"]');
  fr0 = await frameOf('phonemes');
  ok(await fr0.evaluate(() => document.getElementById('g-title').textContent + '|' + [...document.querySelectorAll('.kb-btn')].find(b => b.dataset.ch === 'క').textContent) === 'Telugu → IPA|k', 'and choosing IPA again puts Phonemes back in IPA');
  // Sessions recorded by a game inside its folder reach the Profile page, which charts them. No ✓ appears on Home.
  await pg.evaluate(() => { location.hash = '#/phonemes'; }); await pg.waitForTimeout(250);
  const fr = pg.frames().find(f => f.url().endsWith('alphabet/01_phonemes.html'));
  await fr.evaluate(() => { TeluguProgress.reset();
    [[51, 51, 80, 'done'], [51, 51, 66, 'done'], [51, 9, 14, 'out'], [20, 20, 22, 'done', 'reverse'], [51, 51, 53, 'done']].forEach(([total, correct, attempts, ended, variant]) => TeluguProgress.run('phonemes', { total, correct, attempts, ended, variant }));
    TeluguProgress.miss({ game: 'phonemes', key: 'క', ask: 'telugu' }); });
  await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(250);
  ok(await pg.evaluate(() => !document.querySelector('.tile-check') && !/✓/.test(document.getElementById('sections').textContent) && document.querySelector('a.tile[href="#/review"] .tile-badge').textContent === '1 to revisit'), 'back on Home there is no ✓ on any tile (the Review tile still counts the miss)');
  // An item waits in Review: its tile, first in Training, takes the highlight color (a tint, and a bar down its left edge), and so does the Training arrow. Nothing else does.
  const reviewLook = () => pg.evaluate(() => { const x = e => e.getBoundingClientRect(), secs = [...document.querySelectorAll('.section')], tr = secs.find(s => s.dataset.section === 'Training'), rv = document.querySelector('a.tile[href="#/review"]');
    const arrow = s => getComputedStyle(s.querySelector('.section-toggle svg')).color, badge = rv.querySelector('.tile-badge'), head = x(tr.querySelector('.section-head')), tog = x(tr.querySelector('.section-toggle svg')), title = x(tr.querySelector('.section-name'));
    return { first: tr.querySelector('a.tile') === rv, order: secs.map(s => s.dataset.section).slice(0, 3).join(), tint: getComputedStyle(rv).backgroundImage, ring: getComputedStyle(rv).boxShadow, others: [...document.querySelectorAll('a.tile:not(.soon)')].filter(t => t !== rv).map(t => getComputedStyle(t).boxShadow + ' | ' + getComputedStyle(t).backgroundImage),
      arrows: secs.map(arrow), badge: badge ? [badge.textContent, getComputedStyle(badge).backgroundColor, x(badge).right <= x(rv).right && x(badge).top >= x(rv).top && (() => { const r = document.createRange(); r.selectNodeContents(rv.querySelector('.tile-title')); return x(badge).left > r.getBoundingClientRect().right; })()] : null,      // in the tile's top right corner, clear of the title
      atEnd: Math.abs(tog.right - head.right) < 1 && tog.left > title.right, counts: document.querySelectorAll('#sections .section-count').length, ready: /\d+ of \d+ ready/.test(document.getElementById('home').innerText), size: [Math.round(x(rv).width), Math.round(x(tr.querySelectorAll('a.tile')[1]).width), Math.round(x(rv).top - x(tr.querySelectorAll('a.tile')[1]).top)] }; });
  await pg.mouse.move(5, 5);
  let rl = await reviewLook();
  const GOLD = 'rgb(201, 152, 26)', MUTED = 'rgb(156, 156, 200)';
  ok(rl.first && rl.order === 'Reference,Training,Alphabet' && rl.size[0] === rl.size[1] && rl.size[2] === 0, 'Home: Review is the first tile of Training, a tile like its neighbors (same size, same row)');
  ok(rl.ring.startsWith(GOLD + ' 4px 0px 0px 0px inset') && /gradient/.test(rl.tint) && rl.others.every(c => !c.includes(GOLD) && / \| none$/.test(c)) && rl.badge[0] === '1 to revisit' && rl.badge[1] === GOLD && rl.badge[2],
    'Home: with an item waiting, the Review tile alone takes the highlight color: tinted, with a bar down its left edge, its count in a badge of the same');
  ok(rl.arrows[1] === GOLD && rl.arrows.filter((c, i) => i !== 1).every(c => c === MUTED) && rl.atEnd, 'Home: the Training arrow takes the highlight color too; the other arrows stay muted; each sits at the end of its heading line');
  ok(rl.counts === 0 && !rl.ready, 'Home: no section says "x of y ready"');
  await pg.click('.section:nth-of-type(2) .section-toggle'); await pg.mouse.move(5, 5); await pg.waitForTimeout(250);
  ok(await pg.evaluate(GOLD => { const s = document.querySelectorAll('.section')[1], b = s.querySelector('.section-toggle'); return s.classList.contains('collapsed') && getComputedStyle(s.querySelector('.tiles')).display === 'none' && getComputedStyle(b.querySelector('svg')).color === GOLD && getComputedStyle(b.querySelector('svg')).transform === 'matrix(0, 1, -1, 0, 0, 0)' && b.getAttribute('aria-label') === 'Show Training (1 to revisit)'; }, GOLD),
    'Home: folded, Training still shows there is something to review: the arrow stays lit and says "Show Training (1 to revisit)"');
  await pg.click('.section:nth-of-type(2) .section-toggle'); await pg.waitForTimeout(250);
  await pg.click('#profile-btn'); await pg.waitForTimeout(400);
  const pf = pg.frames().find(f => f.url().endsWith('/profile.html'));
  ok(await pg.evaluate(() => location.hash === '#/profile' && !document.getElementById('app').hidden && document.getElementById('app-title').textContent === 'Profile') && !!pf, 'the Profile button opens the Profile page in the app view');
  ok(await pf.evaluate(() => { const x = e => e.getBoundingClientRect(), cards = [...document.querySelectorAll('.pf-card')], svg = document.querySelector('[data-chart="phonemes"] svg'), host = svg.parentElement;
    return cards.length === 6 && cards.map(c => c.dataset.game).join() === 'phonemes,diacritics,conjuncts,words,grammar-cases,grammar-pronouns' && document.getElementById('stat').textContent === '5 sessions'
      && Math.abs(x(svg).width - x(host).width) < 1 && x(svg).height > 200 && svg.querySelectorAll('path.line').length === 2 && svg.querySelectorAll('circle.dot.early').length === 2
      && getComputedStyle(svg.querySelectorAll('path.line')[0]).stroke !== getComputedStyle(svg.querySelectorAll('path.line')[1]).stroke && getComputedStyle(svg.querySelector('path.line')).strokeWidth === '2px'
      && getComputedStyle(svg.querySelector('circle.dot.early')).fill === getComputedStyle(document.querySelector('.pf-card')).backgroundColor
      && document.querySelectorAll('.pf-empty').length === 5 && x(document.querySelector('.pf-empty')).height > 30 && document.documentElement.scrollWidth <= innerWidth; }),
    'Profile: a card for each of the six games; Phonemes has its chart (two lines in two colors, a hollow dot on each for the session that ended in game over), the other five say "No sessions yet"');
  await pf.hover('[data-chart="phonemes"] svg', { position: { x: 200, y: 120 } }); await pg.waitForTimeout(100);
  ok(await pf.evaluate(() => { const tip = document.querySelector('[data-chart="phonemes"] .pf-tip'), box = tip.getBoundingClientRect(), host = tip.parentElement.getBoundingClientRect();
    return !tip.hidden && box.width > 100 && box.left >= host.left - 1 && box.right <= host.right + 1 && /^Run \d · /.test(tip.textContent) && /correct of \d+ cards/.test(tip.textContent) && /% errors \(\d+ of \d+ answers\)/.test(tip.textContent)
      && getComputedStyle(document.querySelector('[data-chart="phonemes"] .cross')).visibility === 'visible'; }), 'Profile: pointing at the chart reads out the nearest run (its number and date, correct answers, error rate) beside a reading line');
  ok(await pf.evaluate(() => { const x = s => document.querySelector(s).getBoundingClientRect(), zone = document.querySelector('.pf-danger'), btn = document.getElementById('reset'), last = [...document.querySelectorAll('.pf-card')].pop().getBoundingClientRect(), bg = getComputedStyle(btn).backgroundColor.match(/\d+/g).map(Number);
    return x('.pf-danger').top >= last.bottom && zone.querySelector('h2').textContent === 'Danger Zone' && zone.contains(btn) && !btn.disabled && btn.textContent === 'Reset statistics'
      && bg[0] > 200 && bg[1] < 140 && bg[2] < 140 && getComputedStyle(zone.querySelector('h2')).color === getComputedStyle(btn).backgroundColor && getComputedStyle(zone).boxShadow.startsWith(getComputedStyle(btn).backgroundColor + ' 4px 0px 0px 0px inset'); }),
    'Profile: the Danger Zone sits under all the charts, labeled in red, a red bar down its edge, with a red "Reset statistics" button');
  await pf.click('#reset');
  ok(await pf.evaluate(() => document.getElementById('reset').textContent === 'Click again to erase all history' && TeluguProgress.runCount() === 5), 'Profile: the first click only asks for a second one');
  await pf.click('#reset'); await pg.waitForTimeout(150);
  ok(await pf.evaluate(() => TeluguProgress.runCount() === 0 && TeluguProgress.missCount() === 0 && document.querySelectorAll('.pf-empty').length === 6 && !document.querySelector('[data-chart]') && document.getElementById('stat').textContent === '0 sessions' && document.getElementById('reset').disabled),
    'Profile: the second click erases every session and the Review list; the six cards are empty and the button has nothing left to erase');
  await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(250);
  await pg.mouse.move(5, 5);
  rl = await reviewLook();
  ok(rl.badge === null && rl.tint === 'none' && !rl.ring.includes(GOLD) && rl.arrows.every(c => c === MUTED), 'and Home shows nothing waiting: the Review tile and the Training arrow are plain again, with no count');
  // The browser's Back button: opening a page is one step of history, so one Back from any page is home. (Loading a page
  // into the frame in place would be a second step, every time after the first: Back would only empty the frame.)
  { await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(200);
    const backs = [];
    for (const id of ['phonemes', 'rosetta', 'signs-conjuncts', 'phonemes']) {
      await pg.click(`a.tile[href="#/${id}"]`); await pg.waitForTimeout(400);
      let n = 0; while (!(await pg.evaluate(() => !document.getElementById('home').hidden)) && n < 3) { await pg.evaluate(() => history.back()); await pg.waitForTimeout(350); n++; }
      backs.push(n); }
    ok(backs.join() === '1,1,1,1', 'one Back from any page is home, the first page opened and every one after it: ' + backs.join(', '));
    await pg.evaluate(() => history.forward()); await pg.waitForTimeout(500);
    ok(await pg.evaluate(() => !document.getElementById('app').hidden && document.getElementById('app-frame').getAttribute('src') === 'alphabet/01_phonemes.html'), 'and Forward opens it again');
    await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(250); }
  // Signs & Conjuncts: the conjunct cards, after any first letter, are narrow (175px at the least) and all one height
  { const f = await frameOf('signs-conjuncts');
    const m = async ch => { if (ch) await f.click(`#hosts .hk[data-ch="${ch}"]`); return f.evaluate(() => { const r = [...document.querySelectorAll('.cj:not([hidden])')].map(c => c.getBoundingClientRect());
      return { w: Math.min(...r.map(x => x.width)), cols: new Set(r.map(x => Math.round(x.left))).size, h: new Set(r.map(x => Math.round(x.height))).size, over: [...document.querySelectorAll('.cj')].filter(c => c.scrollWidth > c.clientWidth + 1).length }; }); };
    const k = await m(), ma = await m('మ'); await m('క');
    ok(k.w >= 175 && k.w < 200 && k.cols === 6 && k.h === 1 && k.over === 0 && ma.h === 1 && ma.over === 0, 'Signs & Conjuncts: the cards are narrow (' + Math.round(k.w) + 'px, six to a row at 1200px), all one height, and nothing spills out of one, after క (its fused క్ష with "usual త్ష") or మ'); }
  // The Cases game: the sentence card above eight keys, four to a row, on a desktop and a phone. The longest sentence,
  // with each word's sound and meaning under it, stays inside the card, and every key's name fits it.
  for (const vp of [{ n: 'desktop', width: 1200, height: 800 }, { n: 'phone', width: 390, height: 780 }]) {
    const cg = await b.newPage({ viewport: vp }); cg.on('pageerror', e => errs.push('cases game (' + vp.n + '): ' + e.message));
    await cg.goto('http://localhost:8779/grammar/01_cases.html'); await cg.waitForTimeout(300);
    await cg.evaluate(() => { const b = document.getElementById('word-by-word'); b.checked = true; b.dispatchEvent(new Event('change')); });
    await cg.click('#setup-start'); await cg.waitForTimeout(150);
    const lk = await cg.evaluate(() => { const x = e => e.getBoundingClientRect();
      const longest = TeluguCases.cards.reduce((a, c) => c.s.words.length > a.s.words.length ? c : a);
      GameCore.current.front(c => c === longest);
      const card = x(document.getElementById('char-card')), keys = [...document.querySelectorAll('.cs-key')].map(x);
      return { rows: [...new Set(keys.map(k => Math.round(k.top)))].length, perRow: keys.filter(k => Math.round(k.top) === Math.round(keys[0].top)).length,
               wordsIn: [...document.querySelectorAll('#sn-te .w')].every(w => x(w).left >= card.left - .5 && x(w).right <= card.right + .5 && x(w).bottom <= card.bottom + .5),
               namesFit: [...document.querySelectorAll('.cs-key .nm, .cs-key .ak')].every(s => s.scrollWidth <= s.parentElement.clientWidth + .5 && x(s).width <= x(s.parentElement).width + .5),
               keysUnder: keys.every(k => k.top >= card.bottom), sideways: document.documentElement.scrollWidth > innerWidth, wbw: getComputedStyle(document.querySelector('#sn-te .s')).display !== 'none' }; });
    ok(lk.rows === 2 && lk.perRow === 4 && lk.wordsIn && lk.namesFit && lk.keysUnder && !lk.sideways && lk.wbw,
      'Cases game (' + vp.n + '): eight keys in two rows of four under the card; the longest sentence, word by word with sounds and meanings, stays inside the card; every key\'s name fits; nothing scrolls sideways');
    await cg.close();
  }
  // The title on the home page: each card is drawn on a layer of its own all the time, so it sits at the same height turning
  // and at rest (without it, the browser draws a stopped card as plain text a pixel away, and the title jumps after a flip)
  ok(await pg.evaluate(() => [...document.querySelectorAll('#flip-title .flip-in')].every(e => getComputedStyle(e).willChange === 'transform')), 'Home: every card of the title flip keeps a layer of its own (will-change: transform), so the title does not jump after a flip');
  // The Pronouns game's table, with every cell filled in (all four cases): on a desktop it fits across, and the title of
  // 3rd Person · Masculine sits on one line beside its Here / There; on a phone it scrolls sideways, the row labels pinned.
  // Either way every form fits its cell. Then the Cases & Declension page: only its table scrolls sideways on a phone.
  for (const vp of [{ n: 'desktop', width: 1200, height: 800 }, { n: 'phone', width: 390, height: 780 }]) {
    const pp = await b.newPage({ viewport: vp }); pp.on('pageerror', e => errs.push('pronouns (' + vp.n + '): ' + e.message));
    await pp.goto('http://localhost:8779/grammar/02_pronouns.html'); await pp.waitForTimeout(300); await pp.click('#setup-start'); await pp.waitForTimeout(150);
    const look = await pp.evaluate(() => {
      // write every form into its cell, as a whole session would
      document.querySelectorAll('.pr-cell').forEach(b => { b.innerHTML = TeluguPronouns.cells[b.dataset.cell].forms.map(f => '<span>' + f + '</span>').join(''); });
      const area = document.getElementById('pr-area'), x = e => e.getBoundingClientRect();
      const over = [...document.querySelectorAll('.pr-cell span')].filter(s => x(s).width > x(s.parentElement).width + 0.5).map(s => s.textContent);
      const masc = [...document.querySelectorAll('th.pr-gt')].find(t => /Masculine$/.test(t.textContent));
      area.scrollLeft = 120; const label = x(document.querySelector('th.pr-row')), band = x(document.querySelector('tr.pr-group th > span'));
      return { over, sideways: area.scrollWidth > area.clientWidth + 1, pageSideways: document.documentElement.scrollWidth > innerWidth, scrolled: area.scrollLeft, pinned: Math.abs(label.left - x(area).left) < 1.5 && Math.abs(band.left - x(area).left) <= 6,
               mascLines: Math.round(x(masc).height / parseFloat(getComputedStyle(masc).lineHeight || 13)), mascH: Math.round(x(masc.querySelector('span')).height), place: Math.round(x(document.querySelector('th.pr-place')).height),
               card: x(document.getElementById('char-card')).bottom <= x(area).top };
    });
    ok(look.over.length === 0 && look.card && !look.pageSideways, 'Pronouns (' + vp.n + '): every form fits its cell, the table sits under the card, and the page itself never scrolls sideways ' + look.over.slice(0, 6).join(' '));
    if (vp.n === 'desktop') ok(!look.sideways && look.mascH <= 16, 'Pronouns (desktop): all four cases fit across, and "3rd Person · Masculine" is one line beside Here / There (' + look.mascH + 'px)');
    else ok(look.sideways && look.scrolled > 0 && look.pinned, 'Pronouns (phone): with all four cases the table scrolls sideways under the card, the row labels and band titles pinned at the left');
    await pp.close();
    const cp = await b.newPage({ viewport: vp }); cp.on('pageerror', e => errs.push('cases (' + vp.n + '): ' + e.message));
    await cp.goto('http://localhost:8779/reference/06_cases.html'); await cp.waitForTimeout(300);
    const cl = await cp.evaluate(() => { const wrap = document.querySelector('.dt-wrap'), x = e => e.getBoundingClientRect();
      wrap.scrollLeft = 200; const th = x(wrap.querySelector('tbody th'));
      return { pageSideways: document.documentElement.scrollWidth > innerWidth, tableSideways: wrap.scrollWidth > wrap.clientWidth + 1, pinned: Math.abs(th.left - x(wrap).left) < 1.5,
               cards: [...document.querySelectorAll('.cs')].every(c => x(c).width <= x(document.querySelector('.cases')).width + 0.5), il: [...document.querySelectorAll('.il .w')].every(w => x(w).right <= x(w.closest('.ex')).right + 0.5) }; });
    ok(!cl.pageSideways && cl.cards && cl.il && (vp.n === 'desktop' ? !cl.tableSideways : cl.tableSideways && cl.pinned),
      'Cases & Declension (' + vp.n + '): the page never scrolls sideways and every example\'s words stay in its box' + (vp.n === 'desktop' ? '; the declension table fits' : '; the declension table scrolls on its own, the case names pinned at the left'));
    await cp.close();
    const gp = await b.newPage({ viewport: vp }); gp.on('pageerror', e => errs.push('glossary (' + vp.n + '): ' + e.message));
    await gp.goto('http://localhost:8779/reference/02_glossary.html'); await gp.waitForTimeout(300);
    const gl = await gp.evaluate(() => { const x = e => e.getBoundingClientRect(), pills = [...document.querySelectorAll('.jump a')], grid = x(document.querySelector('.terms'));
      const lines = pills.map(a => Math.round(x(a).height)), cols = new Set([...document.querySelectorAll('#sec-script .gl')].map(c => Math.round(x(c).left))).size;
      return { pageSideways: document.documentElement.scrollWidth > innerWidth, pills: pills.every(a => x(a).right <= innerWidth) && new Set(lines).size === 1, cols,
               cards: [...document.querySelectorAll('.gl')].every(c => x(c).width <= grid.width + 0.5), field: getComputedStyle(document.getElementById('find')).borderBottomStyle === 'solid' && getComputedStyle(document.getElementById('find')).borderTopStyle === 'none' }; });
    ok(!gl.pageSideways && gl.pills && gl.cards && gl.field && (vp.n === 'desktop' ? gl.cols === 3 : gl.cols === 1),
      'Glossary (' + vp.n + '): the page never scrolls sideways, the five jump links each stay one line (wrapping onto a second row on a phone), the search box is a filled field with a line under it, and the cards sit ' + gl.cols + ' across');
    await gp.close();
  }
  // The Telugu font setting: each font draws the page, and the stand-ins sit their letters where Noto Sans Telugu does
  { const fonts = ['noto-sans', 'noto-serif', 'tiro', 'suranna'], seen = {};
    for (const font of fonts) {
      await pg.evaluate(v => TeluguSettings.set('teluguFont', v), font);
      const f = await frameOf('diacritics'); await f.evaluate(() => document.fonts.ready); await pg.waitForTimeout(150);
      seen[font] = await f.evaluate(() => { document.getElementById('setup-start').click();
        const t = document.getElementById('tel-char'); t.textContent = 'కా'; const c0 = 0, c = document.querySelector('.char-card').getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(t); const ink = r.getBoundingClientRect();
        return { family: getComputedStyle(t).fontFamily.replace(/"/g, ''), loaded: [...document.fonts].filter(x => x.status === 'loaded').map(x => x.family.replace(/"/g, '')),
                 mid: Math.round(((ink.top + ink.bottom) / 2 - c.top) / c.height * 100), lineH: Math.round(ink.height) }; }); }
    ok(fonts.every(v => seen[v].family.startsWith({ 'noto-sans': 'Noto Sans Telugu', 'noto-serif': 'Telugu Text Serif', tiro: 'Telugu Text Tiro', suranna: 'Telugu Text Suranna' }[v])),
      'a game\'s card is set in the chosen font: ' + fonts.map(v => seen[v].family.split(',')[0]).join(' / '));
    ok(['Telugu Text Serif', 'Telugu Text Tiro', 'Telugu Text Suranna'].every((n, i) => seen[fonts[i + 1]].loaded.includes(n)), 'and each stand-in loads (its file is found and is a font)');
    ok(fonts.every(v => Math.abs(seen[v].mid - seen['noto-sans'].mid) <= 3 && seen[v].lineH === seen['noto-sans'].lineH), 'and sits the letters in the same place on the card, in a line of the same height (its ascent and descent are Noto Sans Telugu\'s): ' + fonts.map(v => seen[v].mid + '%/' + seen[v].lineH).join(' '));
    await pg.evaluate(() => TeluguSettings.set('teluguFont', 'noto-sans')); await pg.evaluate(() => { location.hash = ''; }); await pg.waitForTimeout(200); }
  // Fonts. A font file that is missing or broken raises no error: the page is simply drawn in a font of the device. So ask the browser.
  { const fr = await frameOf('phonemes'); await fr.evaluate(() => document.fonts.ready); await pg.waitForTimeout(200);
    const f = await fr.evaluate(() => ({ faces: [...document.fonts].filter(x => x.status === 'loaded').map(x => x.family.replace(/"/g, '')),
      files: [...new Set(performance.getEntriesByType('resource').map(r => new URL(r.name).pathname).filter(n => /\.woff2$/.test(n)))].sort() }));
    ok(['Inter', 'Noto Sans', 'Noto Sans Telugu'].every(n => f.faces.includes(n)), 'Phonemes is drawn in Inter, Noto Sans, and Noto Sans Telugu, all loaded: ' + [...new Set(f.faces)].join(', '));
    ok(f.files.length === 3 && f.files.every(n => /^\/fonts\/(inter|noto-sans|noto-sans-telugu)-v\d+\.woff2$/.test(n)), 'from three files in the app\'s own fonts/ folder, each fetched once: ' + f.files.join(' ')); }
  ok(!outside.some(h => /(^|\.)(googleapis|gstatic)\.com$/.test(h)), 'no page asked another site for a font' + (outside.length ? ' (sites asked: ' + [...new Set(outside)].join(', ') + ')' : ''));
  ok(errs.length === 0, 'no script errors on any page' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  ok(missing.length === 0, 'no 404s' + (missing.length ? ': ' + missing.slice(0, 5).join(' | ') : ''));
  await b.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
