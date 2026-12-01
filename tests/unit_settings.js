const { SITE_DIR } = require('./config');
// settings.js: the app-wide choices, remembered in this browser: how sounds are written (IPA or ISO), whether
// the keyboard shows syllables (కా, క్శ on the keys), what three of the games' checkboxes start at, and the
// font Telugu is set in (which settings.js puts on every page that loads it, as --font-te).
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(SITE_DIR, 'settings.js'), 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
function fakeWin(broken, initial) {
  const store = Object.assign({}, initial), L = {};
  return { Event: class { constructor(t) { this.type = t; } },
    addEventListener: (t, f) => (L[t] = L[t] || []).push(f),
    dispatchEvent: e => (L[e.type] || []).forEach(f => f(e)), fire: (t, e) => (L[t] || []).forEach(f => f(e || {})),
    localStorage: broken ? { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }
      : { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, store };
}
const boot = (broken, initial) => { const w = fakeWin(broken, initial); new Function('window', 'module', src)(w, undefined); return w; };
const KEY = 'telugu.settings.v1';

let w = boot(), S = w.TeluguSettings;
ok(S && S.get('notation') === 'ipa' && S.label('notation') === 'IPA' && !(KEY in w.store), 'first visit: IPA, and nothing is written until a choice is made');
ok(JSON.stringify(S.options('notation').map(o => [o.value, o.label, o.example])) === '[["ipa","IPA","/k/"],["iso","ISO","ka"]]' && S.options('notation').every(o => o.hint.length > 10), 'two notations offered, each with a label, a hint, and an example (/k/ · ka)');
let changes = 0; S.onChange(() => changes++);
ok(S.set('notation', 'iso') === true && S.get('notation') === 'iso' && S.label('notation') === 'ISO' && changes === 1, 'set → get, label, and a change event');
ok(JSON.parse(w.store[KEY]).notation === 'iso', 'stored under ' + KEY);
ok(S.set('notation', 'klingon') === false && S.set('nope', 'x') === false && S.get('notation') === 'iso' && changes === 1, 'unknown names and values are refused, and change nothing');
ok(S.get('nope') === undefined && S.label('nope') === '' && S.options('nope').length === 0, 'an unknown setting reads as undefined / empty');
w.fire('storage', { key: KEY }); w.fire('storage', { key: 'other' }); w.fire('storage', { key: null });
ok(changes === 3, 'a change made in another tab or frame is announced too (not unrelated keys)');
ok(S.persistent === true, 'persistent with working storage');

// a second page load sees the choice; garbage in storage falls back to the default
ok(boot(false, { [KEY]: '{"notation":"iso"}' }).TeluguSettings.get('notation') === 'iso', 'the next page load reads the stored choice');
ok(['{"notation":"xx"}', 'not json', 'null', '[]', '"iso"'].every(v => boot(false, { [KEY]: v }).TeluguSettings.get('notation') === 'ipa'), 'an unknown value or damaged storage falls back to IPA');
const keep = boot(false, { [KEY]: '{"notation":"ipa","future":"kept"}' }); keep.TeluguSettings.set('notation', 'iso');
ok(JSON.parse(keep.store[KEY]).future === 'kept', 'setting one value keeps the others');

// storage blocked: works for this page view
w = boot(true); S = w.TeluguSettings;
ok(S.get('notation') === 'ipa' && S.set('notation', 'iso') && S.get('notation') === 'iso' && S.persistent === false, 'blocked storage: the choice holds for this page view, and persistent is false');

// "Keyboard shows syllables": on unless turned off
{ const w = boot(), S = w.TeluguSettings;
  ok(S.get('syllables') === 'on' && !(KEY in w.store), 'syllables: on by default, with nothing stored');
  ok(JSON.stringify(S.options('syllables').map(o => [o.value, o.label])) === '[["on","On"],["off","Off"]]' && S.options('syllables').every(o => o.hint.length > 10), 'two values, on and off, each with a hint');
  ok(S.set('syllables', 'off') && S.get('syllables') === 'off' && S.get('notation') === 'ipa' && JSON.parse(w.store[KEY]).syllables === 'off', 'off is stored beside the notation, which it leaves alone');
  ok(S.set('syllables', 'maybe') === false && S.get('syllables') === 'off', 'anything but on or off is refused');
  ok(S.absorb({ syllables: 'on', _t: Date.now() + 5 }) === true && S.get('syllables') === 'on', 'it syncs as the notation does: a newer copy from another device wins');
  ok(boot(false, { [KEY]: '{"notation":"iso"}' }).TeluguSettings.get('syllables') === 'on', 'a store from before the setting existed reads as on'); }

// What the games' popups start three of their checkboxes at (game-setup.js: an option's `setting`)
{ const w = boot(), S = w.TeluguSettings;
  ok(S.get('groupKeyboard') === 'off' && S.get('highlightCorrect') === 'on' && S.get('missedAgain') === 'on', 'the games\' boxes: grouping off, highlight and "Missed guesses reappear" on, as each game had them');
  ok(['groupKeyboard', 'highlightCorrect', 'missedAgain'].every(n => S.options(n).map(o => o.value).join() === 'on,off' && S.options(n).every(o => o.hint.length > 10)), 'each is on or off, each value with a hint');
  ok(S.set('groupKeyboard', 'on') && S.set('missedAgain', 'off') && JSON.parse(w.store[KEY]).groupKeyboard === 'on' && JSON.parse(w.store[KEY]).missedAgain === 'off' && S.get('notation') === 'ipa', 'stored beside the others, which they leave alone');
  ok(S.set('highlightCorrect', true) === false && S.get('highlightCorrect') === 'on', 'anything but on or off is refused');
  ok(S.absorb({ groupKeyboard: 'off', highlightCorrect: 'off', _t: Date.now() + 5 }) === true && S.get('groupKeyboard') === 'off' && S.get('highlightCorrect') === 'off', 'they sync with the account as the others do');
  ok(boot(false, { [KEY]: '{"notation":"iso","syllables":"off"}' }).TeluguSettings.get('missedAgain') === 'on', 'a store from before they existed reads as the games\' old defaults'); }

// syncing: each change is stamped (_t); of two copies, the choices made later win
{ const w = boot(), S = w.TeluguSettings; let ev = 0; S.onChange(() => ev++);
  const t0 = Date.now(); S.set('notation', 'iso');
  const st = JSON.parse(w.store[KEY]);
  ok(st._t >= t0 && st.notation === 'iso' && S.get('notation') === 'iso' && S.options('notation').length === 2, 'a choice is stored with when it was made (_t), which changes nothing else');
  const snap = S.snapshot(); snap.notation = 'ipa';
  ok(S.get('notation') === 'iso' && S.snapshot().notation === 'iso' && S.snapshot()._t === st._t, 'snapshot() hands out a copy of every stored choice');
  ev = 0;
  ok(S.absorb({ notation: 'ipa', _t: st._t - 1 }) === false && S.get('notation') === 'iso' && ev === 0, 'an older copy from another device is ignored');
  ok(S.absorb({ notation: 'ipa', _t: st._t + 1 }) === true && S.get('notation') === 'ipa' && ev === 1, 'a newer one is taken, and announced');
  ok(S.absorb({ notation: 'iso', _t: st._t + 1 }) === false && S.get('notation') === 'ipa', 'one made at the same moment is not');
  ok([null, 'iso', [1], 5, {}].every(x => S.absorb(x) === false) && S.get('notation') === 'ipa' && ev === 1, 'anything that is not a store, or holds no choice, changes nothing');
  ok(S.absorb({ notation: 'klingon', _t: Date.now() + 99 }) === true && S.get('notation') === 'ipa', 'an unknown value taken from a copy still reads as the default');
  S.forget();
  ok(JSON.parse(w.store[KEY]) && Object.keys(JSON.parse(w.store[KEY])).length === 0 && S.get('notation') === 'ipa' && ev === 3, 'forget() goes back to the defaults in this browser, and announces it'); }
{ const old = boot(false, { [KEY]: '{"notation":"iso"}' }).TeluguSettings;      // stored before _t was kept
  ok(old.absorb({}) === false && old.absorb({ notation: 'ipa' }) === false && old.get('notation') === 'iso', 'a choice stored before _t was kept still beats a copy with no time on it');
  ok(old.absorb({ notation: 'ipa', _t: 2 }) === true && old.get('notation') === 'ipa', 'and loses to any copy that has one');
  const fresh = boot().TeluguSettings;
  ok(fresh.absorb({ notation: 'iso' }) === true && fresh.get('notation') === 'iso', 'a browser that never chose takes even an unstamped choice'); }

// The Telugu font: four choices, Noto Sans Telugu unless another is chosen; each is a font-family list for --font-te
{ const w = boot(), S = w.TeluguSettings;
  ok(JSON.stringify(S.options('teluguFont').map(o => [o.value, o.label, o.example])) === '[["noto-sans","Noto Sans Telugu","క్ర"],["noto-serif","Noto Serif Telugu","క్ర"],["tiro","Tiro Telugu","క్ర"],["suranna","Suranna","క్ర"]]'
     && S.options('teluguFont').every(o => o.hint.length > 10) && S.get('teluguFont') === 'noto-sans', 'Telugu font: four choices (each with a hint, and క్ర for the menu to show it on), Noto Sans Telugu by default');
  ok(S.fontFamily() === "'Noto Sans Telugu'" && S.fontFamily('noto-serif') === "'Telugu Text Serif', 'Noto Sans Telugu'" && S.fontFamily('tiro') === "'Telugu Text Tiro', 'Noto Sans Telugu'" && S.fontFamily('suranna') === "'Telugu Text Suranna', 'Noto Sans Telugu'" && S.fontFamily('comic-sans') === "'Noto Sans Telugu'",
    'fontFamily(): the chosen font\'s family list (or the one named; an unknown name is the chosen one), Noto Sans Telugu after any other for what it does not draw');
  ok(S.set('teluguFont', 'tiro') && S.fontFamily() === "'Telugu Text Tiro', 'Noto Sans Telugu'" && S.set('teluguFont', 'helvetica') === false && S.get('teluguFont') === 'tiro', 'a choice is kept, and an unknown font refused');
  // base.css has a face for every family a choice names: the same file as the font itself, for Telugu only
  const base = fs.readFileSync(path.join(SITE_DIR, 'base.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const faces = [...base.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => m[1]), face = n => faces.filter(f => f.includes(`font-family: '${n}'`));
  const named = [...new Set(S.options('teluguFont').flatMap(o => S.fontFamily(o.value).match(/'[^']+'/g).map(s => s.slice(1, -1))))];
  ok(named.join() === 'Noto Sans Telugu,Telugu Text Serif,Telugu Text Tiro,Telugu Text Suranna' && named.every(n => face(n).length >= 1), 'base.css declares every family the choices name: ' + named.join(', '));
  const file = n => (/url\('([^']+)'\)/.exec(face(n)[0]) || [])[1];
  ok(file('Telugu Text Serif') === file('Noto Serif Telugu') && file('Telugu Text Tiro') === file('Tiro Telugu') && file('Telugu Text Suranna') === file('Suranna'),
    'each stand-in is the same file as the font it is named for (nothing more to download): ' + ['Serif', 'Tiro', 'Suranna'].map(n => file('Telugu Text ' + n)).join(', '));
  ok(['Telugu Text Serif', 'Telugu Text Tiro', 'Telugu Text Suranna'].every(n => /unicode-range: U\+0951-0952, U\+0964-0965, U\+0C00-0C7F, U\+1CDA, U\+1CF2, U\+200C-200D, U\+25CC;/.test(face(n)[0])),
    'and is for Telugu only (unicode-range): Latin, digits, and dashes still come from Noto Sans Telugu');
  // Tiro and Suranna are made to stand in for Noto Sans Telugu: its line height and baseline (87% up, 48% down), at the letters' size
  const pct = (n, p) => +(new RegExp(p + ':\\s*([\\d.]+)%').exec(face(n)[0]) || [])[1], size = n => (pct(n, 'size-adjust') || 100) / 100;
  ok(['Telugu Text Tiro', 'Telugu Text Suranna'].every(n => Math.abs(pct(n, 'ascent-override') * size(n) - 87) < 0.2 && Math.abs(pct(n, 'descent-override') * size(n) - 48) < 0.2 && pct(n, 'line-gap-override') === 0) && size('Telugu Text Suranna') === 1.12,
    'Tiro and Suranna take Noto Sans Telugu\'s line height and baseline (87% / 48% of the size, after Suranna\'s 112%)'); }
// …and settings.js sets it on the page it is loaded in: at once, and again on any change
{ const props = []; const w = fakeWin(false, { [KEY]: JSON.stringify({ teluguFont: 'suranna', _t: 5 }) });
  w.document = { documentElement: { style: { setProperty: (k, v) => props.push(k + '=' + v) } } };
  new Function('window', 'module', src)(w, undefined); const S = w.TeluguSettings;
  ok(props.join() === "--font-te='Telugu Text Suranna', 'Noto Sans Telugu'", 'a page that loads settings.js has its Telugu font set as it loads: ' + props.join());
  S.set('teluguFont', 'noto-serif'); ok(props.at(-1) === "--font-te='Telugu Text Serif', 'Noto Sans Telugu'", 'and again when it changes on this page');
  w.store[KEY] = JSON.stringify({ teluguFont: 'noto-sans', _t: 9 }); w.fire('storage', { key: KEY });
  ok(props.at(-1) === "--font-te='Noto Sans Telugu'", 'or in another tab, or in the home page\'s menu while this page is open in it'); }
{ const w = fakeWin(); new Function('window', 'module', src)(w, undefined); ok(!!w.TeluguSettings, 'with no document (Node) it only offers the API'); }

// load order and coverage
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const pages = walk(SITE_DIR).filter(f => f.endsWith('.html')).map(f => [path.relative(SITE_DIR, f), fs.readFileSync(f, 'utf8')]);
const needs = pages.filter(([, s]) => /<script src="(\.\.\/)?telugu-data\.js">/.test(s));
const bad = needs.filter(([, s]) => !/<script src="(\.\.\/)?settings\.js"><\/script>\s*(<script src="(\.\.\/)?units\.js"><\/script>\s*)?<script src="(\.\.\/)?telugu-data\.js">/.test(s)).map(([f]) => f);
ok(needs.length === 17 && bad.length === 0, 'every page that loads telugu-data.js loads settings.js first (' + needs.length + ' pages) ' + bad.join(', '));
const idx = pages.find(([f]) => f === 'index.html')[1];
ok(/<script src="settings\.js"><\/script>\s*<script src="units\.js">/.test(idx), 'the home page loads settings.js before units.js');
const setters = pages.filter(([, s]) => /Settings\.set\(|TeluguSettings\.set\(/.test(s)).map(([f]) => f);
ok(setters.join() === 'index.html,training/04_keyboard.html' && !/Settings\.set\('notation'/.test(pages.find(([f]) => f === 'training/04_keyboard.html')[1]),
  'only the home page changes a setting, and the Telugu Keyboard page its own one ("Keyboard shows syllables"): ' + setters.join());
// every page that shows Telugu loads settings.js, for its font: all but the "Coming soon" pages (whose only Telugu is the
// unit's icon, which keeps the app's own font) and the External Links page (none)
const without = pages.filter(([, s]) => !/<script src="(\.\.\/)?settings\.js"><\/script>/.test(s));
ok(without.every(([f, s]) => /LessonShell\.placeholder\(/.test(s) || f === 'reference/00_external.html') && without.length === 28,
  'every page with Telugu on it loads settings.js, and so the chosen font; only the 27 "Coming soon" pages and External Links do not: ' + without.filter(([f, s]) => !/LessonShell\.placeholder\(/.test(s)).map(([f]) => f).join(', '));
const direct = walk(SITE_DIR).filter(f => /\.(html|js)$/.test(f) && !f.endsWith('settings.js')).filter(f => fs.readFileSync(f, 'utf8').includes(KEY)).map(f => path.relative(SITE_DIR, f));
ok(direct.length === 0, 'nothing but settings.js touches its storage key ' + direct.join(', '));
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
