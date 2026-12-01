const { SITE_DIR } = require('./config');
const { JSDOM } = require('jsdom'); const fs = require('fs'), path = require('path');
const dir = (SITE_DIR + '/'), page = 'reference/03_signs-conjuncts.html';
const raw = fs.readFileSync(dir + page, 'utf8');
const html = raw.replace(/<link[^>]*>/g, '').replace(/<script src="([^"]+)"><\/script>/g, (m, src) => '<script>' + fs.readFileSync(path.resolve(dir, path.dirname(page), src), 'utf8') + '</script>');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' + page });
const w = dom.window, d = w.document; let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const $ = id => d.getElementById(id);
const TD = w.TeluguData, SD = w.SignsConjunctsData;
const rows = () => [...d.querySelectorAll('#chart tbody tr')];
const cell = t => [...d.querySelectorAll('#chart td.c')].find(c => c.firstChild.textContent === t);
const card = ch => d.querySelector(`.cj[data-ch="${ch}"]`), cards = () => [...d.querySelectorAll('.cj')];      // drawn again whenever the first letter changes
const vis = els => els.filter(e => !e.hidden);

ok(d.title === 'Signs & Conjuncts' && /\.\.\/game\.css/.test(raw) && !d.querySelector('header, .g-header, #count'), 'titled, uses the shared stylesheet; no header bar of its own (the app\'s bar above it names the page), so no count');
/* ── the page: the rare-letters box, then the two charts, each with a line saying what it shows ── */
{ const wrap = d.querySelector('.wrap'), parts = [...d.querySelectorAll('section.part')];
  ok(wrap.firstElementChild.matches('.tools') && wrap.querySelectorAll(':scope > p').length === 0 && !d.querySelector('.hint, .jump, nav'), 'no paragraph above the charts, and no jump buttons: the page opens with the rare-letters box');
  ok(parts.map(s => s.id + ':' + s.querySelector('h2').textContent).join() === 'sec-signs:Vowel Diacritics,sec-conjuncts:Conjunct Forms', 'two sections: Vowel Diacritics, then Conjunct Forms');
  ok(parts.every(s => s.querySelector('h2 + p.lead')) && /each vowel diacritic/.test(parts[0].querySelector('.lead').textContent) && /Gold numbers/.test(parts[0].querySelector('.lead').textContent) && /Noto Sans Telugu, the app's default font/.test(parts[0].querySelector('.lead').textContent),
    'each heading is followed by a line saying what its chart shows (the first: the diacritics, the gold numbers, and the font the notes describe)');
  ok(/\.lead \{[^}]*\}/.test(raw) && !/\.lead \{[^}]*max-width/.test(raw), 'those lines (.lead) run the full width of the chart under them'); }
/* ── the chart ── */
const cons = TD.letters.filter(l => l.cat !== 'Vowel');
ok(rows().length === cons.length && rows().length === 38, 'one row per consonant plus క్ష: ' + rows().length);
ok(rows().every(r => r.querySelectorAll('td.c').length === 1 + SD.SIGN_ORDER.length), 'every row: the letter alone + ' + SD.SIGN_ORDER.length + ' signs');
ok([...d.querySelectorAll('#chart thead th .mark')].slice(1).map(m => m.textContent).join('') === SD.SIGN_ORDER.join(''), 'column headers are the bare signs, in textbook order');
ok(rows().every((r, i) => { const l = cons[i]; return [...r.querySelectorAll('td.c')].every((c, j) => c.firstChild.textContent === l.ch + (j === 0 ? '' : SD.SIGN_ORDER[j - 1])); }), 'every cell is exactly letter + sign');
ok(cell('మో') && cell('మో').classList.contains('n') && cell('మో').querySelector('sup').textContent === '1', 'మో is marked with note 1');
ok(['ఘో', 'ఝొ', 'యౌ', 'మొ'].every(t => cell(t).querySelector('sup').textContent === '1'), 'ఘో ఝొ యౌ మొ share note 1');
ok(['కో', 'నో', 'లో'].every(t => !cell(t).classList.contains('n')), 'కో నో లో (the usual looped form) are not marked');
ok(cell('జు').querySelector('sup').textContent === '2' && cell('యి').querySelector('sup').textContent === '3' && cell('హా').querySelector('sup').textContent === '4', 'జు → note 2, యి → 3, హా → 4');
ok(['జె', 'జొ', 'జో', 'ఖే', 'లై', 'బౌ', 'ఱె'].every(t => !cell(t).classList.contains('n') && !cell(t).querySelector('sup')), 'a mark that only sits a little higher is not flagged: జె జొ ఖే లై బౌ ఱె carry no note');
const marked = [...d.querySelectorAll('#chart td.c.n')];
ok(marked.length === 12 + 14 + 2 + 1 && marked.every(c => /^[1-4]$/.test(c.querySelector('sup').textContent)), 'the chart marks 29 cells in all, each with one of notes 1–4');
ok(!cell('కు').classList.contains('n') && !cell('క').classList.contains('n'), 'కు and క have no note');
/* ── the notes ── */
const sn = [...d.querySelectorAll('#sign-notes .note')], cn = [...d.querySelectorAll('#conj-notes .note')];
ok(sn.length === SD.signNotes.length && cn.length === SD.conjNotes.length && sn[0].querySelector('.num').textContent === '1', 'notes render: ' + sn.length + ' + ' + cn.length);
ok(SD.signNotes.map(n => n.id).join() === 'o-flat,u-own,ya-i,ha-aa,ai-two,vocalic,nasal,ardha' && SD.conjNotes.map(n => n.id).join() === 'first-full,kssa,ra,ta', '8 sign notes (the last on ఁ, the old mark) and 4 conjunct notes');
ok(/silent/.test(SD.signNotes.find(n => n.id === 'ardha').text) && /m̐/.test(SD.signNotes.find(n => n.id === 'ardha').text) && !SD.SIGN_ORDER.includes('ఁ'), 'ఁ is described in a note, not drawn as a chart column');
ok(/next consonant/.test(SD.signNotes.find(n => n.id === 'nasal').text) && !/nasalizes/.test(SD.signNotes.find(n => n.id === 'nasal').text) && /కృషి/.test(SD.signNotes.find(n => n.id === 'vocalic').text), 'ం is described as the nasal of the next consonant; ృ as part of everyday loanwords');
ok(![...SD.signNotes, ...SD.conjNotes].some(n => /sit noticeably higher|drawn lower|drop lower/.test(n.title + n.text)), 'no note is only about a mark sitting a little higher or lower');
ok(sn.map(n => n.querySelector('.num').textContent).join('') === '12345678' && cn.map(n => n.querySelector('.num').textContent).join('') === '1234', 'notes are numbered 1–8 and 1–4, with no gap');
ok(sn[0].querySelectorAll('.chip:not(.usual)').length === 12 && sn[0].querySelectorAll('.chip.usual').length === 3, 'note 1: 12 combinations + 3 usual ones to compare');
ok([...sn[0].querySelectorAll('.chip:not(.usual)')].map(c => c.textContent).includes('మో'), 'note 1 lists మో');
ok(sn[0].querySelector('h4 .te.bare') && /bare/.test(sn[0].querySelector('h4').innerHTML), 'bare signs in a title are wrapped so they cannot attach to the letter before');
ok(sn.every(n => n.querySelector('p').textContent.length > 30), 'every note has text');
/* ── the conjunct cards ── */
const all = [...d.querySelectorAll('.cj')];
const consOnly = TD.letters.filter(l => l.cat !== 'Vowel' && l.cat !== 'Conjunct');
ok(all.length === consOnly.length && all.length === 37, 'one card per consonant: ' + all.length);
const formed = all.filter(c => !SD.NONE.includes(c.dataset.ch)), tags = c => [...c.querySelectorAll('.meta .tag')].map(t => t.textContent).join(',');
ok(SD.HOST === 'క' && formed.length === 35 && formed.every(c => c.querySelector('.ex').firstChild.textContent === SD.HOST + '్' + c.dataset.ch), 'the page opens on ' + SD.HOST + ': every example is ' + SD.HOST + ' + virama + the letter');
ok(SD.NONE === 'ౘౙ' && ['ౘ', 'ౙ'].every(ch => card(ch).querySelector('.ex').textContent === '—' && tags(card(ch)).endsWith(',rare,unused') && card(ch).classList.contains('unused')), 'ౘ ౙ have no conjunct form: a dash, tagged rare and unused (no tag of their own)');
ok(all.every(c => !/^(below|beside|no conjunct form)$/m.test(tags(c).replace(/,/g, '\n'))) && SD.BELOW === undefined && SD.BESIDE === undefined && !/'(below|beside)'/.test(raw), 'no below/beside tags (the shapes show it), and no below/beside lists left in the data');
ok(card('ష').querySelector('.ex').textContent === 'క్ష2' && card('ష').querySelector('sup').textContent === '2' && card('ష').querySelector('.tag.alt').textContent === 'usualత్ష' && card('ష').querySelector('.tag.alt .te').textContent === 'త్ష',
  'ష after క is the fused letter క్ష (note 2); its usual below-form, త్ష, is in the tag row ("usual త్ష"), so the card keeps its height');
ok(/\.cjgrid \{[^}]*grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, 175px\), 1fr\)\);/.test(raw), 'the cards are 175px at the least (six to a row on a desktop, two on a phone)');
ok(card('ర').querySelector('sup').textContent === '3' && card('త').querySelector('sup').textContent === '4', 'ర → 3, త → 4');
ok(['జ', 'ట', 'డ', 'ద', 'ల'].every(ch => !card(ch).querySelector('sup')), 'జ ట డ ద ల carry no note (their below-forms only sit lower after some letters)');
ok([...d.querySelectorAll('.cj sup')].map(s => s.textContent).sort().join('') === '234' && ![...d.querySelectorAll('sup')].some(s => /\b[05-9]\b/.test(s.textContent)), 'only ష ర త are numbered; no stray 0 or 5 anywhere on the page');
ok(!card('క').querySelector('sup'), 'క has no note');
/* ── the first letter: a button per consonant that can lead a cluster; every card follows the one chosen ── */
const hk = ch => d.querySelector(`#hosts .hk[data-ch="${ch}"]`), pressed = () => [...d.querySelectorAll('#hosts .hk[aria-pressed="true"]')].map(b => b.dataset.ch).join();
const exOf = ch => card(ch).querySelector('.ex').firstChild.textContent, sups = () => [...d.querySelectorAll('.cj sup')].map(s => s.closest('.cj').dataset.ch + s.textContent).join(' ');
{ const btns = [...d.querySelectorAll('#hosts .hk')], heads = consOnly.filter(l => !SD.NONE.includes(l.ch));
  ok($('hosts').getAttribute('role') === 'group' && $('hosts').getAttribute('aria-label') === 'First letter' && btns.map(b => b.dataset.ch).join('') === heads.map(l => l.ch).join('') && btns.every(b => b.type === 'button' && b.textContent === b.dataset.ch && b.title.length > 1),
    'a button for each of the ' + btns.length + ' consonants with a conjunct form, in alphabet order, each with its sound as a tooltip');
  ok([...d.querySelectorAll('#hosts .grp')].map(g => g.children.length).join() === [...new Set(heads.map(l => l.cat))].map(c => heads.filter(l => l.cat === c).length).join(), 'grouped by where they are said: ' + [...d.querySelectorAll('#hosts .grp')].map(g => g.children.length).join('+'));
  ok(pressed() === 'క' && $('host').textContent === 'క' && hk('ఙ').classList.contains('rare') && hk('ఱ').classList.contains('rare') && hk('ఙ').dataset.rare === '1', 'క is chosen to begin with, and named in the line above; the rare ones (ఙ ఱ) sit back');
  hk('మ').click();
  ok(pressed() === 'మ' && $('host').textContent === 'మ' && formed.every(c => exOf(c.dataset.ch) === 'మ్' + c.dataset.ch), 'choosing మ redraws every card after మ (మ్క … మ్హ), and the line above names it');
  ok(sups() === 'త4 ర3' && !card('ష').querySelector('.tag.alt') && exOf('ష') === 'మ్ష', 'after మ: ర is noted (3), త too (wide after మ, 4); ష is not fused, and has no "usual" tag');
  hk('ద').click();
  ok(sups() === 'ర3' && exOf('త') === 'ద్త', 'after ద: only ర is noted (్త is ordinary after ద)');
  hk('ష').click(); ok(sups() === 'త4 ర3' && exOf('ష') === 'ష్ష', 'after ష: ్త sits low (note 4)');
  hk('ఱ').click(); $('show-rare').checked = false; $('show-rare').dispatchEvent(new w.Event('change'));
  ok(pressed() === 'క' && exOf('గ') === 'క్గ' && hk('ఱ').hidden && hk('ఙ').hidden && !hk('క').hidden, 'hiding rare letters while ఱ is chosen goes back to క, and hides the rare buttons');
  $('show-rare').checked = true; $('show-rare').dispatchEvent(new w.Event('change'));
  ok(!hk('ఱ').hidden && pressed() === 'క' && sups() === 'ష2 ర3 త4'.split(' ').sort((a, b) => formed.findIndex(c => c.dataset.ch === a[0]) - formed.findIndex(c => c.dataset.ch === b[0])).join(' '), 'and showing them again leaves క chosen, with its notes'); }
/* ── unused pairs: dimmed and tagged, from the word lists (SD.USED) ── */
{ const unusedNow = () => cards().filter(c => c.classList.contains('unused')).map(c => c.dataset.ch).join('');
  const cons37 = consOnly.map(l => l.ch);
  ok(Object.keys(SD.USED).join('') === cons37.join('') && Object.values(SD.USED).every(s => [...s].every(c => cons37.includes(c))) && Object.values(SD.USED).reduce((a, s) => a + s.length, 0) === 346,
    'USED has a line for every consonant, naming only consonants: 346 of the 1369 pairs are used');
  ok(['కక', 'కష', 'కత', 'కయ', 'కర', 'గగ', 'చచ', 'జజ', 'జఞ', 'టట', 'డడ', 'ణణ', 'తత', 'దద', 'నన', 'పప', 'బబ', 'మమ', 'యయ', 'లల', 'ళళ', 'వవ', 'సస', 'షట', 'సత', 'హమ', 'ళత', 'దయ', 'రమ'].every(p => SD.USED[p[0]].includes(p[1])),
    'the everyday pairs are all there: doubled letters, క్ష క్త క్య క్ర, ష్ట స్త హ్మ ద్య ర్మ, and spoken ళ్త (వెళ్తాడు)');
  { const data = fs.readFileSync(path.join(dir, 'reference', 'signs-conjuncts-data.js'), 'utf8'), block = (data.split('/* USED:BEGIN (tools/build-conjunct-usage.py writes these lines) */')[1] || '').split('/* USED:END */')[0];
    ok(block.trim().split('\n').length === 37 && block.trim().split('\n').every(l => /^'.': '[^']*',$/.test(l.trim())), 'its lines sit between the markers tools/build-conjunct-usage.py rewrites them by, one line a consonant'); }
  ok(SD.USED['ౘ'] === '' && SD.USED['ౙ'] === '' && SD.USED['ఝ'] === '' && !SD.USED['మ'].includes('క') && !SD.USED['న'].includes('ఞ'), 'and pairs Telugu spells otherwise are not (మ్క is written ంక)');
  ok(unusedNow() === 'ఘఙఛజఝఞౘౙఠఢణళఱదధఫభశ' && cards().filter(c => c.classList.contains('unused')).every(c => tags(c).endsWith('unused')), 'after క: the pairs no word uses are dimmed (.unused) and tagged "unused": ' + unusedNow());
  hk('మ').click();
  ok(cards().every(c => c.classList.contains('unused') === (SD.NONE.includes(c.dataset.ch) || !SD.USED['మ'].includes(c.dataset.ch))), 'every card follows USED for the letter chosen (and ౘ ౙ are always unused)');
  ok(/\.cj\.rare, \.cj\.unused \{ background: rgba\(255, 255, 255, \.025\); box-shadow: none; \}/.test(raw), 'an unused card is dimmed as a rare one is (flat, faint)');
  ok(/none found in two large word lists/.test($('sec-conjuncts').querySelector('.lead').textContent) && /ౘ and ౙ have no second-letter form/.test($('sec-conjuncts').querySelector('.lead').textContent), 'the line above the cards says what "unused" means, and what the dash is');
  hk('క').click(); }
/* ── rare and extra ── */
$('show-rare').checked = false; $('show-rare').dispatchEvent(new w.Event('change'));
ok(vis(rows()).length === 34, 'unchecked: ఙ ఱ ౘ ౙ rows hidden');
ok(vis(cards()).length === 33 && card('ఱ').hidden && card('ౘ').hidden && !card('ఞ').hidden && !card('క').hidden, 'unchecked: 4 cards hidden (ఞ is no longer rare)');
ok(['ౢ', 'ౣ'].every(s => [...d.querySelectorAll('#chart th.s')].find(h => h.textContent.startsWith(s)).hidden), 'unchecked: ౢ ౣ columns hidden');
$('show-rare').checked = true; $('show-rare').dispatchEvent(new w.Event('change'));
ok(vis(rows()).length === 38 && vis(cards()).length === 37, 'checking restores everything');
/* ── note 3, on ్ర: how this font draws it, how many others do, and three examples in one of them (Suranna) ── */
{ const ra = cn[2], other = [...ra.querySelectorAll('.chip.other')];
  ok(/hockey stick/.test(ra.querySelector('p').textContent) && /starts to the left of the first letter/.test(ra.querySelector('p').textContent) && /in Suranna\.$/.test(ra.querySelector('p').textContent), 'note 3 says many fonts draw ్ర as a hockey stick that starts left of the letter, and that the last examples are drawn so, in Suranna');
  ok(SD.OTHER_FONT === 'Suranna' && other.map(c => c.textContent).join(' ') === 'క్ర ప్ర మ్ర' && other.every(c => /Suranna/.test(c.style.fontFamily)) && [...ra.querySelectorAll('.chips .lbl')].at(-1).textContent === 'Suranna' && ra.querySelector('.chips').lastElementChild === other.at(-1),
    'after its usual examples: a "Suranna" label, then క్ర ప్ర మ్ర drawn in Suranna');
  ok(cn.filter(n => n.querySelector('.chip.other')).length === 1, 'no other note has examples in another font'); }
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
