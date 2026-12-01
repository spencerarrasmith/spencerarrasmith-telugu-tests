const { SITE_DIR } = require('./config');
// Glossary (reference/02_glossary.html, its terms in reference/glossary-data.js): the Telugu names for the parts of the
// script, the signs, the sound classes, grammar, and the cases. Each term with its sound (in the reader's notation), its
// English, what it means literally, and what it is; a search box that finds a term however it is spelled out.
const { JSDOM } = require('jsdom'); const fs = require('fs'), path = require('path');
const dir = (SITE_DIR + '/'), page = 'reference/02_glossary.html';
const raw = fs.readFileSync(dir + page, 'utf8');
const html = raw.replace(/<link[^>]*>/g, '').replace(/<script src="([^"]+)"><\/script>/g, (m, src) => '<script>' + fs.readFileSync(path.resolve(dir, path.dirname(page), src), 'utf8') + '</script>');
const open = notation => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' + page,
  beforeParse(win) { if (notation) win.localStorage.setItem('telugu.settings.v1', JSON.stringify({ notation })); } }).window;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const w = open(), d = w.document, TD = w.TeluguData, G = w.GlossaryData;
const U = require(path.join(dir, 'units.js'));
const $$ = (s, root = d) => [...root.querySelectorAll(s)];
const cards = () => $$('.gl').map(c => ({ el: c, te: c.querySelector('.gl-te').textContent, snd: c.querySelector('.gl-snd').textContent, en: c.querySelector('h3').textContent,
  lit: (c.querySelector('.gl-lit') || {}).textContent || '', what: c.querySelector('.gl-what').textContent, ex: (c.querySelector('.gl-ex') || {}).textContent || '', also: (c.querySelector('.gl-also') || {}).textContent || '' }));
const card = te => cards().find(c => c.te === te);

/* ── the page and its tile ── */
ok(U.sections[0].tiles[2].id === 'glossary' && U.get('glossary').src === page && U.get('glossary').title === 'Glossary' && !U.get('glossary').soon && !U.get('glossary').stats,
  'Glossary is the third Reference tile (after External Links and Rosetta Stone), live, and not a charted game');
ok(d.title === 'Glossary' && !d.querySelector('header, .g-header') && /<link rel="stylesheet" href="\.\.\/game\.css">\s*<link rel="stylesheet" href="\.\.\/reference\.css">/.test(raw)
  && /<script src="\.\.\/settings\.js"><\/script>\s*<script src="\.\.\/telugu-data\.js"><\/script>\s*<script src="glossary-data\.js"><\/script>/.test(raw),
  'the page is "Glossary", with no header bar of its own, styled by game.css and reference.css, and loads settings.js, telugu-data.js, then its own glossary-data.js');

/* ── sections and jump links ── */
const TITLES = ['The Script', 'Signs & Marks', 'Sound Classes', 'Grammar', 'Cases'];
ok($$('section.part > h2').map(e => e.textContent).join('|') === TITLES.join('|') && G.sections.map(s => s.title).join('|') === TITLES.join('|'),
  'five sections, in order: ' + TITLES.join(', '));
ok($$('.jump a').map(a => a.textContent).join('|') === TITLES.join('|') && $$('.jump a').every(a => d.getElementById(a.getAttribute('href').slice(1))?.matches('section.part')),
  'a jump link for each, to its section');
ok(G.sections.every((s, i) => $$('section.part')[i].querySelectorAll('.gl').length === s.terms.length) && cards().length === G.terms.length && G.terms.length === 65,
  'a card for every term in glossary-data.js (65), each in its section: ' + G.sections.map(s => s.terms.length).join(' + '));

/* ── the cards ── */
const c = cards();
ok(c.every(x => /^\/.+\/$/.test(x.snd)) && card('అచ్చులు').snd === '/' + TD.notation.word(TD.syllables('అచ్చులు')) + '/' && card('ప్రథమా విభక్తి').snd === '/' + ['ప్రథమా', 'విభక్తి'].map(t => TD.notation.word(TD.syllables(t))).join(' ') + '/',
  'every term can be read: its sound, written by telugu-data.js in IPA by default, word by word for a term of two words (అచ్చులు ' + card('అచ్చులు').snd + ')');
ok(c.every(x => x.en && x.what.length > 5) && c.filter(x => x.lit).every(x => /^literally “.+”$/.test(x.lit)) && c.filter(x => x.lit).length > 50,
  'every card says what the term is in English and what it is; most say what it means literally ("literally “…”"): ' + c.filter(x => x.lit).length);
const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'nor', 'but', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'as', 'vs']);
const titled = t => t.split(/[\s·:&/()×,]+/).filter(x => /^[A-Za-z]/.test(x)).every((x, i) => /^[A-Z]/.test(x) || (i > 0 && SMALL.has(x)));
ok(c.every(x => titled(x.en)), 'the English names are in title case ' + c.filter(x => !titled(x.en)).map(x => x.en).join(' | '));
ok($$('.gl-what, .gl-also, .gl h3, section.part > .hint').every(e => [...e.childNodes].every(n => n.nodeType !== 3 || !/[ఀ-౿]/.test(n.textContent)))
  && $$('.gl-what .te').every(e => e.getAttribute('lang') === 'te') && /\.te \{ font-family: var\(--font-te\)/.test(raw),
  'Telugu inside the English text is set apart (span.te, lang="te"), in the Telugu font the reader chose');

// the terms a learner meets first, with their English
const want = { 'అచ్చులు': 'Vowels', 'హల్లులు': 'Consonants', 'ఉభయాక్షరాలు': 'Signs of Both Kinds', 'గుణింతం': 'Consonant × Vowel Table', 'ఒత్తు': 'Subscript Form',
  'ద్విత్వాక్షరం': 'Doubled Consonant', 'సంయుక్తాక్షరం': 'Conjunct', 'తలకట్టు': 'Head Tick', 'దీర్ఘం': 'Vowel Sign of ఆ', 'గుడి': 'Vowel Sign of ఇ', 'కొమ్ము': 'Vowel Sign of ఉ',
  'వట్రసుడి': 'Vowel Sign of ఋ', 'పొల్లు': 'Vowel Killer (Virama)', 'సున్నా': 'Anusvara', 'విసర్గ': 'Visarga', 'మహాప్రాణాలు': 'Aspirated Consonants', 'విభక్తి': 'Case' };
const off = Object.entries(want).filter(([t, en]) => !card(t) || card(t).en !== en).map(([t]) => t);
ok(off.length === 0, 'among them: అచ్చులు Vowels, హల్లులు Consonants, గుణింతం, ఒత్తు, ద్విత్వాక్షరం, సంయుక్తాక్షరం, and each sign by its name ' + off.join(' '));
ok(card('అచ్చులు').also.includes('అచ్చు') && card('గుణింతం').also.includes('గుణింతాలు') && card('ఉభయాక్షరాలు').ex === '◌ం ◌ః ◌ఁ',
  'other forms are given ("Also అచ్చు, స్వరాలు"; "Also గుణింతాలు"), and signs are shown on a dotted circle (ఉభయాక్షరాలు: ◌ం ◌ః ◌ఁ)');

// Signs & Marks names every vowel sign and mark the book teaches, and ఁ
const signsText = $$('#sec-signs .gl').map(e => e.textContent).join(' ');
const inBook = TD.signs.filter(g => g.inBook && g.sign).map(g => g.sign);
ok(inBook.every(s => signsText.includes('◌' + s)) && signsText.includes('◌ఁ') && inBook.length === 16,
  'Signs & Marks shows every sign of the book on its dotted circle (' + inBook.length + ', from telugu-data.js), and ఁ');
ok(['ఎత్వం', 'ఏత్వం', 'ఐత్వం', 'ఒత్వం', 'ఓత్వం', 'ఔత్వం'].every((t, i) => card(t) && card(t).en === 'Vowel Sign of ' + 'ఎఏఐఒఓఔ'[i]), 'the -త్వం signs, each named for its vowel: ఎత్వం is the sign of ఎ … ఔత్వం of ఔ');
// Sound Classes agrees with the alphabet in telugu-data.js
const exOf = t => card(t).ex.split(/\s+/).filter(x => x && x !== '…');
const aspirates = TD.consonants.filter(l => /[ʰʱ]/.test(l.ipa) && l.inBook !== false).map(l => l.ch);
ok(exOf('మహాప్రాణాలు').join(' ') === aspirates.join(' ') && exOf('మహాప్రాణాలు').length === 10, 'the aspirated consonants are the ten of telugu-data.js: ' + aspirates.join(' '));
ok(exOf('హ్రస్వాలు').join('') === 'అఇఉఋఎఒ' && exOf('దీర్ఘాలు').join('') === 'ఆఈఊౠఏఐఓఔ' && exOf('అనునాసికాలు').join('') === 'ఙఞణనమ' && exOf('పరుషాలు').join('') === 'కచటతప' && exOf('సరళాలు').join('') === 'గజడదబ',
  'short and long vowels, nasals, hard and soft consonants');
ok(/the “first” person, ప్రథమ, is the 3rd/.test(card('పురుష').what), 'Person: the count runs the other way from English (ప్రథమ పురుష is the 3rd person)');

// Cases: the eight traditional names, beside the names Cases & Declension uses, in the same order
const casesPage = fs.readFileSync(dir + 'reference/06_cases.html', 'utf8');
const caseNames = [...casesPage.matchAll(/^\s*\{ name: '([^']+)'/gm)].map(m => m[1]);
const glCases = $$('#sec-cases .gl').slice(1).map(e => e.querySelector('h3').textContent);
ok(caseNames.length === 8 && glCases.join() === caseNames.join() && $$('#sec-cases .gl-te')[1].textContent === 'ప్రథమా విభక్తి' && $$('#sec-cases .gl-te')[8].textContent === 'సంబోధన ప్రథమా విభక్తి',
  'Cases: విభక్తి, then the eight, ప్రథమా to సంబోధన, named as on Cases & Declension and in its order: ' + glCases.join(', '));

/* ── search ── */
const find = q => { const box = d.getElementById('find'); box.value = q; box.dispatchEvent(new w.Event('input')); return cards().filter(x => !x.el.hidden && !x.el.closest('section').hidden).map(x => x.te); };
ok(d.getElementById('find').type === 'search' && d.getElementById('find').getAttribute('aria-label') && d.getElementById('none').hidden, 'a search box, labeled for screen readers; "No term matches" hidden to start with');
ok(find('achchulu').join() === 'అచ్చులు' && find('acchulu').join() === 'అచ్చులు' && find('acculu').join() === 'అచ్చులు', 'spelled out loosely: achchulu, acchulu, and acculu all find అచ్చులు, and only it');
ok(find('guninthalu').join() === 'గుణింతం' && find('Gunintam').join() === 'గుణింతం', 'guninthalu (its plural, spelled out) and Gunintam find గుణింతం (ISO guṇiṁtaṁ): case, h, and ṁ / n are ignored');
ok(find('dheergham').join() === 'దీర్ఘం,గుడి దీర్ఘం,కొమ్ము దీర్ఘం,దీర్ఘాలు' && find('trutiya').join() === 'తృతీయా విభక్తి' && find('samyukta').join() === 'సంయుక్తాక్షరం',
  'dheergham finds the దీర్ఘం signs (ee for ī), trutiya finds తృతీయా (r̥ said ru), samyukta finds సంయుక్తాక్షరం');
ok(find('అచ్చ').join() === 'అచ్చులు' && find('Visarga').join() === 'విసర్గ' && find('garland').join() === 'వర్ణమాల', 'in Telugu, by its English name, or by what it means literally');
ok(find('ɖ').join() === 'గుడి,గుడి దీర్ఘం,వట్రసుడి', 'by its IPA sound (ɖ: the terms with డ in them)');
const hiddenSections = () => $$('section.part').filter(s => s.hidden).length;
find('kommu');
ok(hiddenSections() === 4 && !d.querySelector('#sec-signs').hidden, 'a section with nothing found is hidden whole (kommu: only Signs & Marks shows)');
ok(find('xyzzy').length === 0 && !d.getElementById('none').hidden && hiddenSections() === 5, 'nothing found: every section hidden, and "No term matches" shown');
ok(find('').length === G.terms.length && d.getElementById('none').hidden && hiddenSections() === 0, 'clearing the box brings every term back');

/* ── in ISO ── */
{ const i = open('iso'), id = i.document;
  const snd = t => [...id.querySelectorAll('.gl')].find(e => e.querySelector('.gl-te').textContent === t).querySelector('.gl-snd').textContent;
  ok(snd('అచ్చులు') === 'acculu' && snd('గుడి దీర్ఘం') === 'guḍi dīrghaṁ' && [...id.querySelectorAll('.gl-snd')].every(e => !/\//.test(e.textContent)),
    'for a reader who chose ISO: అచ్చులు acculu, గుడి దీర్ఘం guḍi dīrghaṁ, with no slashes'); }

console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
