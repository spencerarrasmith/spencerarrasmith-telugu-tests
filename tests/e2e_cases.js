const { SITE_DIR } = require('./config');
// Cases & Declension (reference/05_cases.html): how declension works, the eight cases of the book in their traditional
// order (each with the English question it answers, its ending, and sentences in English and in Telugu word by word:
// the word, its sound, what it means), and a table of pronouns and a noun through all eight. Sounds in the reader's
// notation. Its pronoun forms agree with the Pronouns game's table (grammar/pronouns-data.js).
const { JSDOM } = require('jsdom'); const fs = require('fs'), path = require('path');
const dir = (SITE_DIR + '/'), page = 'reference/05_cases.html';
const raw = fs.readFileSync(dir + page, 'utf8');
const html = raw.replace(/<link[^>]*>/g, '').replace(/<script src="([^"]+)"><\/script>/g, (m, src) => '<script>' + fs.readFileSync(path.resolve(dir, path.dirname(page), src), 'utf8') + '</script>');
const open = notation => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' + page,
  beforeParse(win) { if (notation) win.localStorage.setItem('telugu.settings.v1', JSON.stringify({ notation })); } }).window;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const w = open(), d = w.document, TD = w.TeluguData;
const text = s => [...d.querySelectorAll(s)].map(e => e.textContent);

/* ── the page ── */
ok(d.title === 'Cases & Declension' && !d.querySelector('header, .g-header') && /<link rel="stylesheet" href="\.\.\/game\.css">\s*<link rel="stylesheet" href="\.\.\/reference\.css">/.test(raw)
  && /<script src="\.\.\/settings\.js"><\/script>\s*<script src="\.\.\/telugu-data\.js">/.test(raw), 'the page is "Cases & Declension", with no header bar of its own, styled as the other reference pages, sounds from telugu-data.js');
ok(text('.jump a').join('|') === 'How It Works|The Eight Cases|Declension Table' && [...d.querySelectorAll('.jump a')].every(a => d.querySelector(a.getAttribute('href'))) && text('section.part > h2').join('|') === 'How It Works|The Eight Cases|Declension Table',
  'three parts, with jump links that land on them: How It Works, The Eight Cases, Declension Table');
ok(text('.basic h3').join('|') === 'Endings Go on the End|The Oblique Form|Endings and Postpositions' && /declension/.test(d.querySelector('.wrap > .hint').textContent) && /case/.test(d.querySelector('.wrap > .hint').textContent),
  'How It Works: endings go after the word, everything is built on the oblique form, and which cases are endings and which postpositions');

/* ── the eight cases ── */
const cards = [...d.querySelectorAll('.cs')];
const BOOK = ['Nominative', 'Objective', 'Instrumental', 'Dative', 'Ablative', 'Possessive', 'Locative', 'Vocative'];
ok(cards.map(c => c.querySelector('h3').textContent).join() === BOOK.join() && cards.map(c => c.querySelector('.cs-n').textContent).join('') === '12345678',
  'eight cases, numbered, in the traditional order and with the book\'s names: ' + BOOK.join(', '));
ok(cards.map(c => c.querySelector('.cs-aka').textContent).join('|') === 'the subject|accusative|with, by|to, for|from|genitive / oblique|in, at|calling', 'beside each, the Malik doc\'s name or what it means (accusative, genitive / oblique …)');
const marks = cards.map(c => c.querySelector('.cs-mark'));
ok(marks.map(m => m.textContent).join('|') === 'no ending|-ని / -ను|-తో|-కి / -కు|నుండి|the oblique form|-లో|a long last vowel' && marks.every(m => m.classList.contains('words') === !/[ఀ-౿]/.test(m.textContent)),
  'each with its ending (in English words where there is none: "no ending", "the oblique form", in a smaller type)');
ok(cards.every(c => c.querySelector('.cs-what').textContent.length > 20 && c.querySelectorAll('.ex').length >= 1 && c.querySelector('.cs-note')) && d.querySelectorAll('.ex').length === 14,
  'each says what it does, with one or two examples (14 in all) and a note');
const exs = [...d.querySelectorAll('.ex')].map(e => ({ en: e.querySelector('.ex-en'), words: [...e.querySelectorAll('.il .w')].map(x => ({ t: x.querySelector('.t').textContent, s: x.querySelector('.s').textContent, g: x.querySelector('.g').textContent, hl: x.classList.contains('hl') })) }));
ok(exs.every(e => e.en.querySelector('b') && e.words.length >= 2 && e.words.some(x => x.hl)), 'every example: an English sentence with the word in the case in bold, and the Telugu word by word, the word in the case highlighted');
ok(exs.every(e => e.words.every(x => x.s && x.s === TD.notation.word(TD.syllables(x.t)) && x.g)), 'under each Telugu word, its sound (split by telugu-data.js) and what it means');
const ex = (i, j = 0) => exs.filter((e, k) => d.querySelectorAll('.cs')[i].contains(d.querySelectorAll('.ex')[k]))[j];
ok(ex(1).en.textContent === 'Sita saw me.' && ex(1).words.map(x => x.t + (x.hl ? '*' : '')).join(' ') === 'సీత నన్ను* చూసింది' && ex(1).words[1].s === 'nɐnnu' && ex(1).words[1].g === 'me',
  'Objective: "Sita saw me." సీత నన్ను* చూసింది, నన్ను /nɐnnu/ "me"');
ok(ex(3, 1).en.textContent === 'I like coffee.' && ex(3, 1).words.map(x => x.t + (x.hl ? '*' : '')).join(' ') === 'నాకు* కాఫీ ఇష్టం' && /to me, coffee/.test(cards[3].querySelector('.cs-note').textContent),
  'Dative: "I like coffee." is నాకు* కాఫీ ఇష్టం, literally "to me, coffee (is) a liking"');
ok(ex(4).words.filter(x => x.hl).map(x => x.t).join(' ') === 'ఢిల్లీ నుండి' && ex(7).words[0].t === 'రామూ' && /రాము → రామూ/.test(cards[7].querySelector('.cs-note').textContent) && /no vocative/.test(cards[7].querySelector('.cs-note').textContent),
  'Ablative: ఢిల్లీ నుండి, a postposition written apart; Vocative: రామూ (రాము with its last vowel drawn out), and no vocative for pronouns');

/* ── the declension table ── */
const t = d.querySelector('#table table.dt');
const cols = [...t.querySelectorAll('thead th')].slice(1).map(th => th.firstChild.textContent + ' ' + th.querySelector('small').textContent);
ok(cols.join(' | ') === 'నేను I | నువ్వు you, informal | మేము we, exclusive | మీరు you, formal / plural | వాడు he, casual | ఆమె she, informal | అది it | వాళ్ళు they, people | ఇల్లు house',
  'columns: eight pronouns and one noun, named as the Pronouns game names them (you, informal; he, casual …)');
const rows = [...t.querySelectorAll('tbody tr')].map(tr => ({ name: tr.querySelector('th').firstChild.textContent, cells: [...tr.querySelectorAll('td')].map(td => td.textContent) }));
ok(rows.map(r => r.name).join() === BOOK.join() && rows.every(r => r.cells.length === 9), 'a row for each of the eight cases, in the same order as the cards');
ok(rows[7].cells.every(c => c === '—') && t.querySelectorAll('td.none').length === 9, 'the vocative row is all dashes: no pronoun has one, and the house is not called to');
ok(rows[3].cells.join(' ') === 'నాకు నీకు మాకు మీకు వాడికి ఆమెకు దానికి వాళ్ళకు ఇంటికి' && rows[4].cells[0] === 'నా నుండి' && rows[6].cells[8] === 'ఇంట్లో' && rows[5].cells[8] === 'ఇంటి',
  'the dative row (నాకు … ఇంటికి); నా నుండి written in two words; ఇల్లు → ఇంటి, ఇంట్లో (its oblique)');
ok(rows.slice(0, 7).every(r => r.cells.every(c => c.split(' ').every(x => TD.syllables(x)))), 'every form in the table can be read by telugu-data.js');
// the same forms as the Pronouns game, where the two overlap (nominative, accusative, dative, genitive / oblique)
{ const P = new JSDOM('<script>' + fs.readFileSync(dir + 'grammar/pronouns-data.js', 'utf8') + '</script>', { runScripts: 'dangerously' }).window.TeluguPronouns;
  const ROW = { Nominative: 'nom', Objective: 'acc', Dative: 'dat', Possessive: 'gen' };
  const off = [];
  cols.slice(0, 8).forEach((c, k) => {
    const nom = c.split(' ')[0], home = P.cells.find(x => x.kase.id === 'nom' && x.forms.includes(nom) && (!x.place || x.place.id === 'there'));
    rows.filter(r => ROW[r.name]).forEach(r => { const mine = P.cells.find(x => x.row === home.row && x.kase.id === ROW[r.name] && (x.place ? x.place.id : null) === (home.place ? home.place.id : null));
      if (!mine.forms.includes(r.cells[k])) off.push(nom + ' ' + r.name + ': ' + r.cells[k] + ' ≠ ' + mine.forms.join('/')); }); });
  ok(off.length === 0, 'every pronoun form in the four cases the game practices is the one in the Pronouns game\'s table ' + off.join(' | ')); }

/* ── in ISO ── */
{ const i = open('iso'), id = i.document, s = [...id.querySelectorAll('.cs')][1].querySelectorAll('.il .s')[1].textContent;
  ok(s === 'nannu' && [...id.querySelectorAll('.il .s')].every(e => !/[\/ɐɾʋːʈɖɳɭʃ]/.test(e.textContent)), 'for a reader who chose ISO: నన్ను nannu, and no IPA letters or slashes under any word'); }
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
