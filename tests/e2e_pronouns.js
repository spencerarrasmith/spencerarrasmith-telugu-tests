// The Pronouns game (grammar/01_pronouns.html) and its table (grammar/pronouns-data.js): a pronoun on the card, in
// Telugu only, and the whole pronoun table under it, its cells empty, to tap the right one. The setup popup chooses the
// cases (Nominative, Genitive / Oblique, Accusative, Dative) under a heading of their own, and whether the table is
// filled in as you go: on, a form that sits in several cells is dealt once per cell and only a cell still without it
// is right; off, it is dealt once and any of its cells is right (and, with "Highlight correct answer", all light up).
const load = require('./harness');
const fs = require('fs'), path = require('path'); const { SITE_DIR } = require('./config');
const h = load('grammar/01_pronouns.html'); const { w, d, tick, ok, $ } = h, G = h.game;
const P = w.TeluguPronouns, Prog = w.TeluguProgress, N = w.TeluguData.notation;
const src = fs.readFileSync(path.join(SITE_DIR, 'grammar/01_pronouns.html'), 'utf8');

const cell = (group, row, kase, place = null) => P.cells.find(c => c.group.title === group && c.row.label === row && c.kase.id === kase && (c.place ? c.place.id : null) === place);
const btn = c => d.querySelector(`.pr-cell[data-cell="${c.i}"]`);
const shown = c => [...btn(c).querySelectorAll('span')].map(s => s.textContent).join('/');
const lit = () => [...d.querySelectorAll('.pr-cell.ok')].map(b => +b.dataset.cell).sort((a, b) => a - b).join();
const deal = form => h.front(c => c.form === form);
const sound = form => N.wrap(N.word(w.TeluguData.syllables(form)));
const copies = form => G().deck.filter(c => c.form === form).length;

(async () => {
  /* ── the data ── */
  ok(P.groups.map(g => g.title).join(' | ') === '1st Person | 2nd Person | 3rd Person · Masculine | 3rd Person · Feminine | 3rd Person · Masculine & Feminine | 3rd Person · Neuter',
    'six groups: 1st Person, 2nd Person, then the 3rd person by gender: Masculine, Feminine, Masculine & Feminine, Neuter');
  ok(P.groups.map(g => g.rows.map(r => r.label).join(',')).join(' | ') === 'Singular,Plural Exclusive,Plural Inclusive | Informal,Formal / Plural | Casual,Informal,Formal,Plural | Casual,Informal,Formal,Plural | Informal,Formal / Plural | Singular,Plural',
    'the rows: Singular, Plural Exclusive, Plural Inclusive; Informal, Formal / Plural; Casual (not "Very informal"), Informal, Formal, Plural; Informal (తను), Formal / Plural; Singular, Plural');
  ok(P.CASES.map(c => c.name).join() === 'Nominative,Genitive / Oblique,Accusative,Dative' && P.PLACES.map(p => p.name).join() === 'Here,There', 'four cases, Nominative, Genitive / Oblique, Accusative, Dative; the 3rd person split into Here and There');
  ok(P.cells.length === 112 && P.forms.length === 100 && P.cells.reduce((n, c) => n + c.forms.length, 0) === 146, '112 cells holding 146 entries: 100 distinct forms (some cells hold two, ఇతను / ఇతడు; some forms sit in several cells)');
  const tanu = c => c.group.title === '3rd Person · Masculine & Feminine' && c.row.label === 'Informal';
  ok(P.cells.filter(c => c.group.title.startsWith('3rd')).every(c => !!c.place !== tanu(c)) && P.cells.filter(c => /^[12]/.test(c.group.title)).every(c => !c.place),
    'the 1st and 2nd person, and తను, have no Here / There: one cell per case; every other 3rd person row has both');
  ok(['తను', 'తన', 'తనను', 'తనకు'].every((f, i) => cell('3rd Person · Masculine & Feminine', 'Informal', P.CASES[i].id).forms.join() === f), 'తను, తన, తనను, తనకు: one form per case, with no near and far');
  const people = P.forms.find(f => f.form === 'వారు').cells.map(c => c.group.title + ' ' + c.row.label).join(' | ');
  ok(people === '3rd Person · Masculine Plural | 3rd Person · Feminine Plural | 3rd Person · Masculine & Feminine Formal / Plural', 'the plural of people (వారు …) is one set of forms, in three rows: ' + people);
  ok(P.forms.find(f => f.form === 'ఇది').cells.map(c => c.group.title + ' ' + c.row.label).join(' | ') === '3rd Person · Feminine Casual | 3rd Person · Neuter Singular' && P.forms.find(f => f.form === 'ఆయన').cells.map(c => c.kase.id).join() === 'nom,gen',
    'ఇది is casual she and it; ఆయన is both nominative and genitive');
  ok(cell('1st Person', 'Singular', 'dat').forms.join() === 'నాకు' && cell('3rd Person · Masculine', 'Casual', 'dat', 'there').forms.join() === 'వాడికి' && cell('3rd Person · Masculine', 'Informal', 'dat', 'here').forms.join() === 'ఇతనికి,ఇతడికి'
    && cell('3rd Person · Feminine', 'Formal', 'dat', 'there').forms.join() === 'ఆవిడకు' && cell('3rd Person · Neuter', 'Plural', 'dat', 'here').forms.join() === 'వీటికి', 'the dative: the oblique + -కి / -కు (నాకు, వాడికి, ఇతనికి / ఇతడికి, ఆవిడకు, వీటికి)');
  ok(P.forms.every(f => w.TeluguData.syllables(f.form)), 'every form can be read by telugu-data.js (for its sound under the card)');
  ok(P.describe(cell('3rd Person · Masculine', 'Informal', 'acc', 'there')) === 'he, informal · there · accusative' && P.describe(cell('1st Person', 'Singular', 'gen')) === 'I · genitive', 'describe(): what a cell means, in words ("he, informal · there · accusative", "I · genitive")');

  /* ── the page, and the popup ── */
  ok(d.title === 'Pronouns' && /<script src="pronouns-data\.js"><\/script>/.test(src) && !d.querySelector('.kb-area') && !d.querySelector('#cat-badge') && !d.querySelector('.menu-btn'), 'the page: no keyboard (the table is what is tapped), no category label on the card, no ⋮ menu');
  w.GameSetup.current.open();
  const heads = [...d.querySelectorAll('#setup-opts .setup-head')].map(e => e.textContent), boxes = [...d.querySelectorAll('#setup-opts input[type=checkbox]')].map(b => b.id + (b.checked ? '+' : '-'));
  ok(heads.join() === 'Cases,Options' && boxes.join() === 'case-nom+,case-gen+,case-acc+,case-dat+,fill-table+,highlight-correct+,missed-again+' && !$('setup-dir-row'),
    'the popup: "Cases" (a box for each, all checked) and "Options" (Fill in the table as you go, Highlight correct answer, Missed guesses reappear, all checked); no direction');
  ok([...d.querySelectorAll('#setup-opts .setup-head')].every(e => !e.querySelector('input') && !e.closest('label')), 'the two headings are headings (game-setup.js { heading }), not rows with a box');
  ok($('setup-rounds').max === '146', 'filling in the table, a session can be 146 cards: one for every entry of the table');
  $('case-acc').click(); $('case-gen').click(); $('case-nom').click(); $('case-dat').click();
  ok($('case-dat').checked && !$('case-nom').checked, 'the last case box cannot be unchecked (the click is refused, so the slider below keeps its number): at least one case is played');
  ok([...d.querySelectorAll('.pr-group th.pr-case')].map(e => e.textContent).join() === 'Dative' && d.querySelectorAll('.pr-cell').length === 28 && $('setup-rounds').max === '36', 'the table behind the popup follows the boxes: only Dative (28 cells, 36 cards)');
  $('setup-cancel').click();
  ok(['case-nom', 'case-gen', 'case-acc', 'case-dat'].every(id => $(id).checked) && d.querySelectorAll('.pr-cell').length === 112, 'Cancel puts the cases back, and the table with them');

  /* ── the table ── */
  ok(!d.querySelector('.pr-table thead') && d.querySelectorAll('.pr-cell').length === 112 && d.querySelectorAll('.pr-cell span').length === 0, 'the table: 112 cells, all empty to begin with, and no header row of its own');
  const bands = [...d.querySelectorAll('tr.pr-group')].map(tr => [tr.querySelector('th').textContent.replace(/\u00a0/g, ' '), ...[...tr.querySelectorAll('th')].slice(1).map(t => t.textContent)].join(','));
  ok(bands.join(' | ') === '1st Person,Nominative,Genitive / Oblique,Accusative,Dative | 2nd Person | 3rd Person · Masculine,Here,There,Here,There,Here,There,Here,There | 3rd Person · Feminine | 3rd Person · Masculine & Feminine | 3rd Person · Neuter',
    'the case names in the 1st Person band, and Here / There once, in the 3rd Person · Masculine band; every other band is its title alone');
  ok([...d.querySelectorAll('tr.pr-group')].filter((tr, i) => i !== 0 && i !== 2).every(tr => tr.children.length === 1 && tr.firstElementChild.colSpan === 9)
    && [...d.querySelectorAll('th.pr-case')].every(t => t.colSpan === 2) && d.querySelectorAll('th.pr-place').length === 8, 'a title band spans the table; a case name spans its two columns');
  ok(btn(cell('1st Person', 'Singular', 'nom')).parentElement.colSpan === 2 && btn(cell('3rd Person · Masculine', 'Casual', 'nom', 'here')).parentElement.colSpan === 1, 'a cell with no near and far spans both columns of its case');
  ok([...d.querySelectorAll('th.pr-row')].map(t => t.textContent).join() === P.groups.flatMap(g => g.rows.map(r => r.label)).join(), 'row labels at the left, in the order of the data');
  ok(btn(cell('3rd Person · Feminine', 'Formal', 'acc', 'here')).getAttribute('aria-label') === 'she, formal · here · accusative', 'each cell is labeled with what it means, for a screen reader');

  /* ── the card ── */
  const g0 = G();
  ok(g0.total === 146 && copies('వారు') === 3 && copies('ఆయన') === 2 && copies('నేను') === 1 && copies('ఇతను') === 1, 'filling in the table: 146 cards, a form once for each cell it sits in (వారు 3, ఆయన 2, నేను 1)');
  deal('ఆయన');
  ok($('tel-char').textContent === 'ఆయన' && $('char-card').textContent.trim() === 'ఆయన' && $('feedback').textContent === '', 'the card shows the pronoun in Telugu, and nothing else');

  /* ── filling in: a right answer is written into the cell tapped, and only a cell still without it is right ── */
  const fNom = cell('3rd Person · Masculine', 'Formal', 'nom', 'there'), fGen = cell('3rd Person · Masculine', 'Formal', 'gen', 'there');
  btn(fNom).click();
  ok($('char-card').classList.contains('correct') && G().completed === 1 && shown(fNom) === 'ఆయన' && shown(fGen) === '' && lit() === String(fNom.i),
    'ఆయన in the nominative: right, written into that cell only (not the genitive one it also belongs in), and only that cell lights up');
  ok($('feedback').textContent === '✓  ' + sound('ఆయన') + '  ·  he, formal · there · nominative' && $('feedback').textContent.includes('/aːjɐnɐ/'), 'the line under the card: its sound, and what the cell means: ' + $('feedback').textContent);
  await tick(); await tick();
  deal('ఆయన'); btn(fNom).click();
  ok($('char-card').classList.contains('wrong') && G().misses === 1 && $('feedback').textContent === '✗  he, formal · there · nominative  ·  already filled in' && btn(fNom).classList.contains('err'),
    'the second ఆయన in the same cell is wrong: it is already there, and the line says so');
  ok(lit() === String(fGen.i), 'with "Highlight correct answer", the cell still waiting for it lights up (the genitive), not the one already filled');
  const m = Prog.misses().find(x => x.game === 'grammar-pronouns' && x.key === 'ఆయన');
  ok(m && m.prompt === 'ఆయన' && m.answer === 'he, formal · there · nominative  or  he, formal · there · genitive', 'the miss goes to Review: the pronoun, and every cell it belongs in, in words');
  await tick(); await tick();
  ok(lit() === '' && !d.querySelector('.pr-cell.err'), 'the marks clear before the next card');
  deal('ఆయన'); btn(fGen).click();
  ok($('char-card').classList.contains('correct') && shown(fGen) === 'ఆయన' && shown(fNom) === 'ఆయన', 'in the genitive it is right, and is written there too');
  await tick(); await tick();
  deal('నేను'); btn(cell('2nd Person', 'Informal', 'nom')).click();
  ok($('feedback').textContent === '✗  you, informal · nominative' && lit() === String(cell('1st Person', 'Singular', 'nom').i), 'a wrong cell: the line says what was tapped, never the answer; the right cell lights up');
  await tick(); await tick();
  h.setup(() => $('highlight-correct').click());
  deal('నేను'); btn(cell('1st Person', 'Plural Exclusive', 'nom')).click();
  ok($('char-card').classList.contains('wrong') && lit() === '', 'with "Highlight correct answer" off, nothing lights up after a wrong pick');
  await tick(); await tick();
  ok(d.querySelectorAll('.pr-cell span').length === 0, 'a new session starts from an empty table');
  h.setup(() => $('highlight-correct').click());

  /* ── a whole session, filling in the table ── */
  for (let n = 0; G().deck.length && n < 400; n++) {
    const cur = G().current, c = cur.cells.find(x => !shown(x).split('/').includes(cur.form));
    btn(c).click(); await tick(); await tick();
  }
  const full = P.cells.every(c => shown(c) === c.forms.join('/'));
  ok(full && G().completed === 146 && G().misses === 0 && $('g-complete').classList.contains('show') && $('c-sub').textContent === 'All 146 entries of the table filled in.', 'played through without a mistake, every cell ends up holding all its forms: "All 146 entries of the table filled in."');
  const runs = Prog.runs('grammar-pronouns');
  ok(runs.length === 1 && runs[0].n === 146 && runs[0].ok === 146 && runs[0].tries === 146 && runs[0].end === 'done', 'the session is recorded under grammar-pronouns, for the Profile page');

  /* ── not filling in: one card per form, any of its cells is right, and all of them light up ── */
  h.again(); h.setup(() => $('fill-table').click());
  ok(G().total === 100 && copies('వారు') === 1 && copies('ఆయన') === 1 && $('setup-rounds').max === '100', 'not filling in: 100 cards, one per form');
  const vNeuter = cell('3rd Person · Masculine & Feminine', 'Formal / Plural', 'nom', 'there');
  deal('వారు'); btn(vNeuter).click();
  const all = P.forms.find(f => f.form === 'వారు').cells.map(c => c.i).sort((a, b) => a - b).join();
  ok($('char-card').classList.contains('correct') && lit() === all && d.querySelectorAll('.pr-cell span').length === 0, 'వారు in any of its three cells is right; all three light up, and nothing is written into the table');
  await tick(); await tick();
  h.setup(() => $('highlight-correct').click());
  deal('ఆయన'); btn(fGen).click();
  ok($('char-card').classList.contains('correct') && lit() === String(fGen.i), 'with "Highlight correct answer" off, only the cell tapped lights up');
  await tick(); await tick();
  h.setup(() => { $('highlight-correct').click(); $('fill-table').click(); });

  /* ── choosing cases ── */
  h.setup(() => { $('case-nom').click(); $('case-gen').click(); $('case-acc').click(); });
  ok(G().total === 36 && G().deck.every(c => c.cells.every(x => x.kase.id === 'dat')) && d.querySelectorAll('.pr-cell').length === 28, 'Dative alone: 36 cards (filling in), each right only in its dative cells; the table has only the dative columns');
  h.setup(() => $('fill-table').click());
  ok(G().total === 26, 'and not filling in, 26 dative forms');
  h.setup(() => { $('case-nom').click(); $('case-gen').click(); $('case-acc').click(); $('fill-table').click(); });
  ok(G().total === 146 && d.querySelectorAll('.pr-cell').length === 112, 'all four again: 146 cards, 112 cells');

  /* ── in ISO ── */
  { const i = load('grammar/01_pronouns.html', { notation: 'iso' }), c = i.w.TeluguPronouns.cells.find(x => x.forms.includes('ఆయన') && x.kase.id === 'nom');
    i.front(x => x.form === 'ఆయన'); i.d.querySelector(`.pr-cell[data-cell="${c.i}"]`).click();
    ok(i.$('feedback').textContent === '✓  āyana  ·  he, formal · there · nominative', 'for a reader who chose ISO, the sound under the card is ISO, with no slashes: ' + i.$('feedback').textContent); }

  /* ── what the page keeps to itself ── */
  ok(!/<script src="\.\.\/game-menu\.js">/.test(src) && /GameCore\.create\(\{\s*id:\s*GAME,/.test(src) && /const GAME = 'grammar-pronouns';/.test(src), 'built on game-core.js and game-setup.js, under the tile id grammar-pronouns; no ⋮ menu');
  h.done();
})();
