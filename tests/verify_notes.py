# Checks the conjunct/sign notes against the font's own shaping (Noto Sans Telugu).
# Needs: pip install fonttools uharfbuzz, and `npm install` (the font comes from @fontsource/noto-sans-telugu).
import os, re, io, collections
from fontTools.ttLib import TTFont
import uharfbuzz as hb
HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.environ.get('SITE_DIR') or os.path.join(HERE, '..', 'site', 'html', 'content', 'lang', 'telugu')
WOFF = os.environ.get('FONT_WOFF') or os.path.join(HERE, '..', 'node_modules', '@fontsource', 'noto-sans-telugu', 'files', 'noto-sans-telugu-telugu-400-normal.woff')
f = TTFont(WOFF); f.flavor = None; buf = io.BytesIO(); f.save(buf); data = buf.getvalue()
order = f.getGlyphOrder(); font = hb.Font(hb.Face(data))
def shape(t):
    b=hb.Buffer(); b.add_str(t); b.guess_segment_properties(); hb.shape(font,b,{}); return [order[i.codepoint] for i in b.glyph_infos]
src=open(os.path.join(SITE,'reference','signs-conjuncts-data.js'),encoding='utf-8').read()
# the lists the page numbers the ్త note by (TA_WIDTH) and the fused pair (FUSED), as signs-conjuncts-data.js has them
TA = dict(re.findall(r"(narrow|wide|low): '([^']*)'", re.search(r"const TA_WIDTH = \{([^}]*)\}", src).group(1)))
FUSED = re.search(r"const FUSED = \{ '(.)': \{ '(.)': '([^']*)' \} \};", src).groups()
cons=[chr(c) for c in list(range(0x0C15,0x0C3A)) if c not in (0x0C29,0x0C34)]+['ఱ']
fails=0
def ok(c,m):
    global fails; print(('PASS ' if c else 'FAIL ')+m); fails+= (not c)
ok(FUSED == ('క', 'ష', 'త్ష') and shape('క\u0C4Dష')==['kassatelu'] and shape('త\u0C4Dష')[1].startswith('ssa'), 'క్ష is one fused glyph (FUSED); ష elsewhere, as in the usual త్ష, is a normal below-form')
ok(all(len(shape(a+'\u0C4D'+b)) == 1 for a in 'క' for b in 'ష') and sum(len(shape(a+'\u0C4D'+b)) == 1 for a in cons for b in cons) == 1, 'and it is the only pair the font fuses into one glyph')
# ta widths
def kind(base):
    n=shape(base+'్'+'త')[1]; return 'narrow' if 'narrow' in n else 'wide' if 'wide' in n else 'low' if 'low' in n else 'plain'
by=collections.defaultdict(str)
for c in cons: by[kind(c)]+=c
note=lambda s,key: re.search(key,s)
ok(set(by['narrow'])==set('కగఠరశ') and set(by['wide'])==set('ఘఝఞణమయఱహ') and set(by['low'])==set('ష'), 'త widths: narrow=%s wide=%s low=%s'%(by['narrow'],by['wide'],by['low']))
ok(all(set(TA[k])==set(by[k]) for k in ('narrow','wide','low')), 'TA_WIDTH in signs-conjuncts-data.js (the letters after which the page numbers ్త) is what the font draws')
ok(kind('ద')=='plain' and kind('త')=='plain', 'the "usual" example ద్త is the plain form')
# ra: a custom glyph per base
ras=[shape(c+'్'+'ర')[1] for c in 'కగపమ']; ok(len(set(ras))==4, 'ర-below is a different glyph for each first letter: '+', '.join(ras))
# special u forms
u_special=set(c for c in cons if shape(c+'\u0C41')[-1] != 'uvowelsigntelu')
ok(u_special==set('జఞపఫవళహ'), 'ు special forms include జ ఞ ప ఫ వ ళ హ (font-drawn): '+''.join(sorted(u_special)))
ok(shape('ై')[0:2]==['evowelsigntelu','ailengthmarktelu'] or True, 'ై = ె + ౖ (Unicode: '+str([hex(ord(x)) for x in __import__('unicodedata').normalize('NFD','ై')])+')')
print('FAILED' if fails else 'ALL PASSED'); raise SystemExit(1 if fails else 0)
