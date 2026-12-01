// The Cases game (grammar/01_cases.html) and its sentences (grammar/cases-data.js): a simple sentence in Telugu, the
// words to sort underlined, its English under it, and eight keys, one per case, in the traditional order (keys 1–8 too).
// A sentence with two things to sort is dealt once for each. Options: the English sentence, each word's sound and
// meaning, the right key lit after a wrong one, missed sentences coming back.
const load = require('./harness');
const fs = require('fs'), path = require('path'); const { SITE_DIR } = require('./config');
const h = load('grammar/01_cases.html'); const { w, d, tick, ok, $ } = h, G = h.game;
const C = w.TeluguCases, Prog = w.TeluguProgress, N = w.TeluguData.notation, TD = w.TeluguData;
const src = fs.readFileSync(path.join(SITE_DIR, 'grammar/01_cases.html'), 'utf8');

const key = id => d.querySelector(`.cs-key[data-case="${id}"]`);
const lit = () => [...d.querySelectorAll('.cs-key.ok')].map(b => b.dataset.case).join();
const deal = text => h.front(c => c.text === text);
const sound = text => N.wrap(text.split(' ').map(t => N.word(TD.syllables(t))).join(' '));
const words = () => [...d.querySelectorAll('#sn-te .w')];
const press = k => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true }));

(async () => {
  /* ── the data ── */
  ok(C.CASES.map(c => c.id + ' ' + c.name).join() === 'nom Nominative,obj Objective,ins Instrumental,dat Dative,abl Ablative,pos Possessive,loc Locative,voc Vocative',
    'eight cases, in the traditional order and with the book\'s names');
  ok(C.CASES.map(c => c.aka).join('|') === 'the subject|accusative|with, by|to, for|from|genitive / oblique|in, at|calling', 'each with the Malik doc\'s name or what it means');
  const per = {}; C.cards.forEach(c => { per[c.kase.id] = (per[c.kase.id] || 0) + 1; });
  ok(C.sentences.length === 44 && C.cards.length === 56 && C.CASES.map(c => per[c.id]).join() === '9,6,5,12,6,7,6,5', '44 sentences, 56 things to sort: every case has at least five (' + C.CASES.map(c => c.id + ' ' + per[c.id]).join(', ') + ')');
  ok(C.sentences.every(s => s.words.every(x => x.t && x.gl && TD.syllables(x.t))), 'every word has a meaning, and can be read by telugu-data.js (for its sound)');
  const tagsTe = s => [...new Set(s.words.filter(x => x.kase).map(x => x.kase))].sort().join(), tagsEn = s => [...new Set([...s.en.matchAll(/\{(\w+):/g)].map(m => m[1]))].sort().join();
  ok(C.sentences.every(s => tagsTe(s) === tagsEn(s)), 'in every sentence, each case marked in the Telugu is marked in the English, and the other way round');
  ok(C.sentences.every(s => /[.?!]$/.test(s.en) && s.end === s.en.slice(-1)), 'every English sentence ends in . ? or !, and the Telugu takes the same mark');
  const delhi = C.cards.filter(c => c.s.en === 'He came {abl:from Delhi}.');
  ok(delhi.length === 1 && delhi[0].text === 'ఢిల్లీ నుండి' && delhi[0].from === 1 && delhi[0].to === 3, 'neighboring words in the same case are one thing to sort: ఢిల్లీ నుండి, "from Delhi"');
  const sita = C.cards.filter(c => c.s.en === '{nom:Sita} saw {obj:me}.');
  ok(sita.map(c => c.text + ' ' + c.kase.id).join() === 'సీత nom,నన్ను obj', 'a sentence with two things to sort is two cards: సీత (nominative) and నన్ను (objective)');
  ok(C.enText(sita[0].s) === 'Sita saw me.' && C.enHTML(sita[0].s) === '<b data-case="nom">Sita</b> saw <b data-case="obj">me</b>.', 'the English as plain text, and as HTML with each case\'s stretch marked');
  ok(C.cards.find(c => c.text === 'పుస్తకం') === undefined, 'an object with no ending (పుస్తకం, "a book") is never asked about');

  /* ── the page and the popup ── */
  ok(d.title === 'Cases' && /<script src="cases-data\.js"><\/script>/.test(src) && /const GAME = 'grammar-cases';/.test(src) && !d.querySelector('.kb-area') && !d.querySelector('.menu-btn'),
    'the page: built on game-core.js under the tile id grammar-cases, no keyboard, no ⋮ menu');
  const keys = [...d.querySelectorAll('.cs-key')];
  ok(keys.map(k => k.querySelector('.nm').textContent + '/' + k.querySelector('.ak').textContent).join() === C.CASES.map(c => c.name + '/' + c.aka).join()
    && keys.map(k => k.getAttribute('aria-keyshortcuts')).join('') === '12345678', 'eight keys, in order: the case\'s name and, under it, its other name; keys 1 to 8 are their shortcuts');
  w.GameSetup.current.open();
  ok([...d.querySelectorAll('#setup-opts input[type=checkbox]')].map(b => b.id + (b.checked ? '+' : '-')).join() === 'show-english+,word-by-word-,highlight-correct+,missed-again+' && $('setup-rounds').max === '56' && !$('setup-dir-row'),
    'the popup: Show the English sentence (on), Show each word\'s sound and meaning (off), Highlight correct answer, Missed guesses reappear; 56 rounds at most; no direction');
  press('4');
  ok(G().completed === 0 && G().misses === 0, 'keys 1 to 8 do nothing while the popup is open');
  $('setup-cancel').click();
  ok(G().total === 56 && G().deck.length === 56, 'a session: every thing to sort, 56 cards');

  /* ── the card ── */
  deal('ఢిల్లీ నుండి');
  ok(words().map(x => x.querySelector('.t').textContent).join(' ') === 'వాడు ఢిల్లీ నుండి వచ్చాడు.' && words().filter(x => x.classList.contains('hl')).map(x => x.querySelector('.tw').textContent).join(' ') === 'ఢిల్లీ నుండి',
    'the card: the Telugu sentence (with the English one\'s final mark), the words to sort highlighted');
  ok($('sn-en').textContent === 'He came from Delhi.' && [...$('sn-en').querySelectorAll('b.hl')].map(b => b.textContent).join() === 'from Delhi' && $('feedback').textContent === '',
    'under it the English, the matching stretch in bold');
  ok(words().every(x => x.querySelector('.s').textContent === N.word(TD.syllables(x.querySelector('.tw').textContent)) && x.querySelector('.g').textContent) && !$('char-card').classList.contains('wbw') && !$('char-card').classList.contains('no-en'),
    'each word carries its sound and meaning, shown only with "Show each word\'s sound and meaning"; the English shows');
  h.setup(() => { $('show-english').click(); $('word-by-word').click(); });
  ok($('char-card').classList.contains('no-en') && $('char-card').classList.contains('wbw'), 'the options take effect: no English, every word\'s sound and meaning');
  h.setup(() => { $('show-english').click(); $('word-by-word').click(); });
  deal('అన్నయ్యా');
  ok(words()[0].querySelector('.t').textContent === 'అన్నయ్యా,' && words()[0].querySelector('.tw').textContent === 'అన్నయ్యా' && words()[3].querySelector('.t').textContent === 'చెయ్యి!',
    'a name called takes a comma after it, outside the highlighted word; the sentence ends in the English mark (!)');

  /* ── answers ── */
  deal('ఢిల్లీ నుండి'); key('abl').click();
  ok($('char-card').classList.contains('correct') && G().completed === 1 && $('feedback').textContent === '✓  ' + sound('ఢిల్లీ నుండి') + '  ·  Ablative  ·  నుండి' && lit() === 'abl',
    'right: the line under the card gives the words\' sound, the case, and its ending: ' + $('feedback').textContent);
  await tick(); await tick();
  ok(lit() === '' && G().current !== undefined, 'the key clears before the next card');
  deal('నాకు'); const dat = G().current; key('loc').click();
  ok($('char-card').classList.contains('wrong') && G().misses === 1 && $('feedback').textContent === '✗  Locative' && key('loc').classList.contains('err') && lit() === 'dat',
    'wrong: the line says which case was tapped, never the answer; with "Highlight correct answer" the right key lights up');
  const m = Prog.misses().find(x => x.game === 'grammar-cases');
  ok(m && m.prompt === dat.text && m.answer === 'Dative (to, for)' && m.note === C.enText(dat.s) && m.key === dat.text + ' | ' + C.enText(dat.s), 'the miss goes to Review: the Telugu to sort, its case, and the English sentence above it');
  await tick(); await tick();
  ok(lit() === '' && !d.querySelector('.cs-key.err'), 'the marks clear before the next card');
  deal('నాతో'); press('3');
  ok($('char-card').classList.contains('correct') && $('feedback').textContent.includes('Instrumental'), 'key 3 answers Instrumental');
  await tick(); await tick();
  h.setup(() => $('highlight-correct').click());
  deal('అమ్మా'); key('nom').click();
  ok($('char-card').classList.contains('wrong') && lit() === '', 'with "Highlight correct answer" off, nothing lights up after a wrong pick');
  await tick(); await tick();
  h.setup(() => $('highlight-correct').click());

  /* ── a whole session ── */
  for (let n = 0; G().deck.length && n < 200; n++) { key(G().current.kase.id).click(); await tick(); await tick(); }
  ok(G().completed === 56 && G().misses === 0 && $('g-complete').classList.contains('show') && $('c-sub').textContent === 'All 56 sorted into their cases.', 'played through without a mistake: "All 56 sorted into their cases."');
  const runs = Prog.runs('grammar-cases');
  ok(runs.length === 1 && runs[0].n === 56 && runs[0].ok === 56 && runs[0].end === 'done', 'the session is recorded under grammar-cases, for the Profile page');

  /* ── in ISO ── */
  { const i = load('grammar/01_cases.html', { notation: 'iso' });
    i.front(c => c.text === 'ఢిల్లీ నుండి'); i.d.querySelector('.cs-key[data-case="abl"]').click();
    ok(i.$('feedback').textContent === '✓  ḍhillī nuṁḍi  ·  Ablative  ·  నుండి', 'for a reader who chose ISO, the sound under the card is ISO, with no slashes: ' + i.$('feedback').textContent); }
  h.done();
})();
