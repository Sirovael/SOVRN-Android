import math, random, base64, sys, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
# Draws the pictures of the README. Needs fonttools and the C059 font (gsfonts).
# The screenshots in docs/shots are real; the SVGs carry their own copy of them.
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/docs/'; S = A + 'shots/'
C = dict(night='#04110e', deep='#08231d', water='#0f5244', glow='#2fb58f', mint='#87d6bc', ink='#e6f1eb', soft='#a9c4ba', cream='#f4f5cc', eye='#e6f04e', panel='#0f1512', splat='#16c98d', bark='#7c6349')
F = {}
def font(k):
    if k not in F:
        f = TTFont(f'/usr/share/fonts/gsfonts/C059-{k}.otf'); kern = {}
        if 'GPOS' in f:
            t = f['GPOS'].table
            idx = {i for r in t.FeatureList.FeatureRecord if r.FeatureTag == 'kern' for i in r.Feature.LookupListIndex}
            for i in idx:
                for st in t.LookupList.Lookup[i].SubTable:
                    st = getattr(st, 'ExtSubTable', st)
                    if getattr(st, 'LookupType', 2) != 2: continue
                    kern.setdefault('st', []).append(st)
        F[k] = (f, f.getGlyphSet(), f.getBestCmap(), kern.get('st', []), f['head'].unitsPerEm)
    return F[k]
def pair(sts, a, b):
    for st in sts:
        if a not in st.Coverage.glyphs: continue
        if st.Format == 1:
            for r in st.PairSet[st.Coverage.glyphs.index(a)].PairValueRecord:
                if r.SecondGlyph == b: return (r.Value1.XAdvance or 0) if r.Value1 and hasattr(r.Value1, 'XAdvance') else 0
        else:
            v = st.Class1Record[st.ClassDef1.classDefs.get(a, 0)].Class2Record[st.ClassDef2.classDefs.get(b, 0)].Value1
            if v and getattr(v, 'XAdvance', 0): return v.XAdvance
    return 0
def text(s, x, y, size, k='Roman', fill=C['ink'], track=0, anchor='start', extra=''):
    f, gs, cm, st, u = font(k); q = size / u; names = [cm[ord(c)] for c in s]; pos = []; w = 0
    for i, n in enumerate(names):
        pos.append(w); w += gs[n].width + track + (pair(st, n, names[i + 1]) if i + 1 < len(names) else 0)
    x -= w * q * {'start': 0, 'middle': .5, 'end': 1}[anchor]; pen = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    for n, p in zip(names, pos): gs[n].draw(TransformPen(pen, (q, 0, 0, -q, x + p * q, y)))
    return f'<path d="{pen.getCommands()}" fill="{fill}"{extra}/>'
n1 = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')
def smooth(pts):
    m = len(pts); d = f'M{n1(pts[0][0])} {n1(pts[0][1])}'
    for i in range(m):
        a, b, c, e = pts[i - 1], pts[i], pts[(i + 1) % m], pts[(i + 2) % m]
        d += f'C{n1(b[0] + (c[0] - a[0]) / 6)} {n1(b[1] + (c[1] - a[1]) / 6)} {n1(c[0] - (e[0] - b[0]) / 6)} {n1(c[1] - (e[1] - b[1]) / 6)} {n1(c[0])} {n1(c[1])}'
    return d + 'Z'
def cookie(r, n, a, cx=0, cy=0, sq=1, turn=0, m=None):
    m = m or n * 6
    return smooth([(cx + r * (1 + a * math.cos(n * t)) * math.cos(t + turn), cy + sq * r * (1 + a * math.cos(n * t)) * math.sin(t + turn)) for t in (2 * math.pi * i / m for i in range(m))])
def leaf(R, cx, cy, r, sq=.62):
    k = R.randint(6, 9); turn = R.random() * 6.3; long = R.uniform(1, 1.7); an = R.random() * 3.1
    pts = []
    for i in range(k):
        t = 2 * math.pi * i / k; q = r * R.uniform(.55, 1.15); x, y = q * long * math.cos(t), q * math.sin(t)
        pts.append((cx + x * math.cos(an) - y * math.sin(an), cy + sq * (x * math.sin(an) + y * math.cos(an))))
    return smooth(pts)

def pond(W, H, cx, cy, seed=4, count=150, keep=None, lum=1):
    """water, light and drifting leaves around the point cx, cy"""
    R = random.Random(seed)
    defs = f'''<radialGradient id="w" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate({cx} {cy}) scale({W * .62 * lum:.0f} {H * .82 * lum:.0f})"><stop offset="0" stop-color="#3cc79e"/><stop offset=".22" stop-color="#1c8a6e"/><stop offset=".5" stop-color="{C['water']}"/><stop offset=".78" stop-color="{C['deep']}"/><stop offset="1" stop-color="{C['night']}"/></radialGradient>'''
    s = f'<rect width="{W}" height="{H}" fill="url(#w)"/>'; groups = [[], [], []]
    for i in range(count):
        x, y = R.uniform(-40, W + 40), R.uniform(-20, H + 20); d = math.hypot((x - cx) / (W * .5), (y - cy) / (H * .62))
        if d < .34: continue
        if keep and keep(x, y): continue
        r = R.uniform(7, 30) * (0.7 + .5 * y / H)
        c, o = R.choice([('#1d7a62', .5), ('#2a9a7b', .38), ('#0b3a30', .75), ('#062019', .8), ('#06251d', .8), ('#155e4c', .7)])
        if d > .62 and R.random() < .16: c, o = C['bark'], .62
        if d > .4 and R.random() < .07: c, o = C['cream'], .92; r *= .5
        groups[i % 3].append(f'<path d="{leaf(R, x, y, r)}" fill="{c}" fill-opacity="{o}"/>')
    return defs, s, groups

CSS = '*{transform-box:view-box}@media(prefers-reduced-motion:reduce){*{animation:none!important}}'
def svg(W, H, title, css, defs, body, rx=20):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{title}"><title>{title}</title><style>{CSS}{css}</style>'
            f'<defs>{defs}<clipPath id="card"><rect width="{W}" height="{H}" rx="{rx}"/></clipPath></defs><g clip-path="url(#card)">{body}</g></svg>')

def cat():
    body = 'M-58-259C-47-254-34-245-24-236C-9-241 9-241 24-236C34-245 47-254 58-259C65-240 69-222 68-205C68-186 58-171 44-162C50-150 58-134 64-114C74-86 82-58 80-34C79-16 74-6 66 2Q0 18-66 2C-74-6-79-16-80-34C-82-58-74-86-64-114C-58-134-50-150-44-162C-58-171-68-186-68-205C-69-222-65-240-58-259Z'
    eye = 'M-15 0C-10-10 6-12 15-3C10 8-8 11-15 0Z'
    one = lambda x, s: f'<g transform="translate({x} -199) scale({s} 1)"><g class="bl"><path d="{eye}" fill="{C["eye"]}"/><ellipse cx="1" cy="-1" rx="2.7" ry="7.6" fill="#0b0f05"/><circle cx="5" cy="-4" r="1.7" fill="#fff" fill-opacity=".85"/></g></g>'
    return (f'<path d="{body}" fill="#040807"/><path d="{body}" fill="none" stroke="url(#rim)" stroke-width="2.6"/>'
            '<path d="M-52-246C-45-242-38-236-32-230C-41-227-49-222-55-215C-57-226-56-237-52-246ZM52-246C45-242 38-236 32-230C41-227 49-222 55-215C57-226 56-237 52-246Z" fill="#17332b" fill-opacity=".75"/>'
            '<path d="M0-88C-2-58-2-28 0 4M-27-104C-31-66-32-30-29 3M27-104C31-66 32-30 29 3M-60-66C-46-60-38-40-36-14M60-66C46-60 38-40 36-14" fill="none" stroke="#18382f" stroke-width="2.5" stroke-linecap="round" stroke-opacity=".9"/>'
            + one(-27, 1) + one(27, -1) +
            '<path d="M-4.500-181H4.500L0-176ZM0-176V-172" fill="#5f8d7e" stroke="#5f8d7e" stroke-width="1.500" stroke-linejoin="round"/>'
            '<path d="M-20-176L-74-184M-20-172L-76-168M20-176L74-184M20-172L76-168" stroke="#9fd8c4" stroke-opacity=".34" stroke-width="1.500" stroke-linecap="round"/>')

def hero():
    W, H, cx, cy = 1200, 600, 902, 440; R = random.Random(9)
    defs, base, groups = pond(W, H, cx, cy, 11, 230)
    defs += ('<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe6c9" stop-opacity=".6"/><stop offset=".6" stop-color="#3fae8f" stop-opacity=".5"/><stop offset="1" stop-color="#baf5de" stop-opacity=".9"/></linearGradient>'
             f'<linearGradient id="sh" x1="0" x2="1"><stop offset="0" stop-color="{C["night"]}" stop-opacity=".93"/><stop offset=".42" stop-color="{C["night"]}" stop-opacity=".62"/><stop offset=".68" stop-color="{C["night"]}" stop-opacity="0"/></linearGradient>'
             '<radialGradient id="mo"><stop offset="0" stop-color="#d9fff0" stop-opacity=".8"/><stop offset=".45" stop-color="#6fe3bf" stop-opacity=".34"/><stop offset="1" stop-color="#3cc79e" stop-opacity="0"/></radialGradient>')
    css = ('.d0{animation:d 19s ease-in-out infinite alternate}.d1{animation:d 26s ease-in-out infinite alternate-reverse}.d2{animation:d 33s ease-in-out infinite alternate}@keyframes d{from{transform:translate(-9px,-4px)}to{transform:translate(11px,6px)}}'
           '.t0{animation:t 90s linear infinite}.t1{animation:t 120s linear infinite reverse}@keyframes t{to{transform:rotate(360deg)}}'
           '.bl{animation:bl 7s infinite}@keyframes bl{0%,93%,97.500%,100%{transform:scaleY(1)}95%{transform:scaleY(.06)}}')
    bars = 9
    for i in range(bars):
        a, b, c, e = (R.uniform(.35, .75), R.uniform(.75, 1.25), R.uniform(.3, .7), R.uniform(.8, 1.35))
        css += f'.b{i}{{animation:b{i} {R.uniform(1.1, 1.9):.2f}s ease-in-out infinite alternate}}@keyframes b{i}{{0%{{transform:scaleX({a:.2f})}}35%{{transform:scaleX({b:.2f})}}65%{{transform:scaleX({c:.2f})}}100%{{transform:scaleX({e:.2f})}}}}'
    s = base + ''.join(f'<g class="d{i}">{"".join(g)}</g>' for i, g in enumerate(groups))
    # light on the water
    for r, o, seed in ((22, .9, 3), (15, .9, 5), (12, .85, 6)):
        Q = random.Random(seed); s += f'<path d="{leaf(Q, cx - 60 + (seed * 97) % 330, cy + 92 + (seed * 31) % 42, r, .5)}" fill="{C["cream"]}" fill-opacity="{o * .85:.2f}"/>'
    s += f'<ellipse cx="{cx}" cy="{cy}" rx="330" ry="150" fill="url(#mo)"/>'
    rings = ''
    for i, (r, o, w, dash) in enumerate(((128, .95, 3.4, ''), (262, .6, 2.4, '34 9 70 12'), (322, .46, 2, '90 16 22 12'), (388, .32, 1.8, '50 22 110 18'), (462, .2, 1.6, '30 26 80 30'))):
        rings += f'<g class="t{i % 2}"><path d="{cookie(r, 9, .045 + .006 * i, turn=.12 * i)}" fill="none" stroke="#c9ffe9" stroke-opacity="{o}" stroke-width="{w}" stroke-linecap="round"{f" stroke-dasharray={chr(34)}{dash}{chr(34)}" if dash else ""} vector-effect="non-scaling-stroke"/></g>'
    N = 72; g = ''
    for i in range(N):
        t = 360 * i / N; L = 46 + 40 * abs(math.sin(i * .61)) + R.uniform(0, 22); r0 = 146 * (1 + .05 * math.cos(9 * math.radians(t)))
        g += f'<g transform="rotate({n1(t)}) translate({n1(r0)} 0)"><rect class="b{(i * 4) % bars}" y="-3.500" width="{n1(L)}" height="7" rx="3.500" fill="{C["cream"] if i % 6 == 0 else "#a8f5da"}" fill-opacity=".93"/></g>'
    s += f'<g transform="translate({cx} {cy}) scale(1 .44)">{rings}{g}</g>'
    s += f'<g transform="translate({cx} {cy + 4}) scale(1.12)"><path d="M-66 2C-58 52-34 92 0 100C34 92 58 52 66 2Z" fill="#03100c" fill-opacity=".5"/>{cat()}<path d="{cookie(86, 9, .04, sq=.22, cy=4)}" fill="none" stroke="#e8fff5" stroke-opacity=".85" stroke-width="2.4" stroke-dasharray="60 8 30 6" clip-path="url(#fr)"/></g>'
    defs += '<clipPath id="fr"><rect x="-110" y="3" width="220" height="40"/></clipPath>'
    s += f'<rect width="{W}" height="{H}" fill="url(#sh)"/>'
    s += text('Sirovael', 66, 288, 156, 'Bold')
    s += text('I make music players, games', 74, 366, 37) + text('and things for my Linux desktop.', 74, 414, 37)
    return svg(W, H, 'Sirovael. I make music players, games and things for my Linux desktop.', css, defs, s)


RIM = '<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe6c9" stop-opacity=".6"/><stop offset=".6" stop-color="#3fae8f" stop-opacity=".5"/><stop offset="1" stop-color="#baf5de" stop-opacity=".9"/></linearGradient>'
GLOW = '<radialGradient id="mo"><stop offset="0" stop-color="#d9fff0" stop-opacity=".8"/><stop offset=".45" stop-color="#6fe3bf" stop-opacity=".34"/><stop offset="1" stop-color="#3cc79e" stop-opacity="0"/></radialGradient>'
DRIFT = '.d0{animation:d 19s ease-in-out infinite alternate}.d1{animation:d 26s ease-in-out infinite alternate-reverse}@keyframes d{from{transform:translate(-7px,-3px)}to{transform:translate(9px,5px)}}'
BLINK = '.bl{animation:bl 7s infinite}@keyframes bl{0%,93%,97.500%,100%{transform:scaleY(1)}95%{transform:scaleY(.06)}}'
def b64(f): return 'data:image/webp;base64,' + base64.b64encode(open(f, 'rb').read()).decode()
def rings(cx, cy, rs, sq=.44, n=9, o=.6, w=2.2):
    """ripples on the water, scalloped like the shell's shapes"""
    s = ''
    for i, r in enumerate(rs):
        dash = ('', '34 9 70 12', '90 16 22 12', '50 22 110 18', '30 26 80 30')[i % 5]
        s += f'<path d="{cookie(r, n, .045 + .005 * i, turn=.12 * i, m=n * 4)}" fill="none" stroke="#c9ffe9" stroke-opacity="{o * (1 - i / (len(rs) + 1)):.2f}" stroke-width="{w}" stroke-linecap="round"{f" stroke-dasharray={chr(34)}{dash}{chr(34)}" if dash else ""} vector-effect="non-scaling-stroke"/>'
    return f'<g transform="translate({cx} {cy}) scale(1 {sq})">{s}</g>'
def water(W, H, cx, cy, seed, count, shade=None, ripple='', lum=1):
    """bright pond; the leaves sit in a group that glass() can blur"""
    d, base, g = pond(W, H, cx, cy, seed, count, None, lum)
    s = f'<g id="pond">{base}{"".join("".join(x) for x in g)}<ellipse cx="{cx}" cy="{cy}" rx="{W * .36:.0f}" ry="{H * .4:.0f}" fill="url(#mo)" fill-opacity=".55"/></g>'
    d += GLOW; s += ripple
    if shade:
        x1, y1, x2, y2, a = shade
        d += f'<linearGradient id="sh" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}"><stop offset="0" stop-color="{C["night"]}" stop-opacity="{a}"/><stop offset=".5" stop-color="{C["night"]}" stop-opacity="{a * .6:.2f}"/><stop offset="1" stop-color="{C["night"]}" stop-opacity="0"/></linearGradient>'
        s += f'<rect width="{W}" height="{H}" fill="url(#sh)"/>'
    return d, s
def glass(f, x, y, w, h, r, i='g', blur=9, tint=.18):
    """a real, see-through window over the blurred pond"""
    d = (f'<clipPath id="{i}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/></clipPath>'
         f'<filter id="{i}b" filterUnits="userSpaceOnUse" x="{x - 40}" y="{y - 40}" width="{w + 80}" height="{h + 80}"><feGaussianBlur stdDeviation="{blur}"/></filter>'
         f'<filter id="{i}s" filterUnits="userSpaceOnUse" x="{x - 60}" y="{y - 60}" width="{w + 120}" height="{h + 130}"><feGaussianBlur stdDeviation="16"/></filter>')
    s = (f'<rect x="{x + 6}" y="{y + 18}" width="{w - 12}" height="{h - 6}" rx="{r}" fill="#01080a" fill-opacity=".55" filter="url(#{i}s)"/>'
         f'<g clip-path="url(#{i})"><use href="#pond" filter="url(#{i}b)"/><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{C["night"]}" fill-opacity="{tint}"/>'
         f'<image href="{b64(f)}" x="{x}" y="{y}" width="{w}" height="{h}" preserveAspectRatio="none"/></g>'
         f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="none" stroke="#c9ffe9" stroke-opacity=".3" stroke-width="1.6"/>')
    return d, s
def phone(f, x, y, w, i='p'):
    h = round(w * 2340 / 1080); b = round(w * .032); r = round(w * .11)
    d = (f'<clipPath id="{i}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/></clipPath>'
         f'<filter id="{i}s" filterUnits="userSpaceOnUse" x="{x - 60}" y="{y - 60}" width="{w + 120}" height="{h + 130}"><feGaussianBlur stdDeviation="14"/></filter>')
    s = (f'<rect x="{x}" y="{y + 16}" width="{w}" height="{h}" rx="{r}" fill="#01080a" fill-opacity=".6" filter="url(#{i}s)"/>'
         f'<rect x="{x - b}" y="{y - b}" width="{w + 2 * b}" height="{h + 2 * b}" rx="{r + b}" fill="#04100d" stroke="#8fe6c9" stroke-opacity=".45" stroke-width="1.6"/>'
         f'<image href="{b64(f)}" x="{x}" y="{y}" width="{w}" height="{h}" preserveAspectRatio="none" clip-path="url(#{i})"/>')
    return d, s, h
def logo(x, y, k, fill=C['ink'], ink=C['night']):
    return (f'<g transform="translate({x} {y}) scale({k})"><path d="M100 8 184 38V108C184 160 150 196 100 214C50 196 16 160 16 108V38Z" fill="{fill}"/>'
            + ''.join(f'<rect x="{a}" y="{b}" width="16" height="{h}" rx="8" fill="{ink}"/>' for a, b, h in ((40, 80, 48), (66, 62, 88), (92, 46, 124), (118, 62, 88), (144, 80, 48))) + '</g>')
def peek(cx, y, k=1.0, show=150):
    """the cat with only its head above the water"""
    top = -259; cut = top + show
    return (f'<clipPath id="pk"><path d="M-140-300H140V{cut - 8}Q0 {cut + 24}-140 {cut - 8}Z"/></clipPath>',
            f'<g transform="translate({cx} {y}) scale({k}) translate(0 {-cut})"><g clip-path="url(#pk)">{cat()}</g>'
            f'<path d="{cookie(92, 9, .04, sq=.2, cy=cut, m=36)}" fill="none" stroke="#e8fff5" stroke-opacity=".8" stroke-width="2.4" stroke-dasharray="60 8 30 6"/>'
            f'<path d="{cookie(132, 9, .05, sq=.2, cy=cut + 3, turn=.2, m=36)}" fill="none" stroke="#c9ffe9" stroke-opacity=".5" stroke-width="2" stroke-dasharray="34 9 70 12"/>'
            f'<path d="{cookie(180, 9, .05, sq=.2, cy=cut + 6, turn=.4, m=36)}" fill="none" stroke="#c9ffe9" stroke-opacity=".28" stroke-width="1.8" stroke-dasharray="50 22 110 18"/></g>')
def fish(x, y, k, turn=0, fill=C['cream'], cls=''):
    """a carp seen from above"""
    return (f'<g transform="translate({x} {y}) rotate({turn}) scale({k})"><g{f" class={chr(34)}{cls}{chr(34)}" if cls else ""}>'
            f'<path d="M58 0C50-15 26-20 2-15C-18-11-38-5-52-1C-64-12-78-18-90-17C-82-8-80-3-79 1C-80 6-83 12-90 20C-77 19-64 12-52 3C-38 7-18 12 2 15C26 19 50 14 58 0Z" fill="{fill}"/>'
            f'<path d="M20-16C14-30 2-36-10-36C-6-28-6-20-4-14ZM20 16C14 30 2 36-10 36C-6 28-6 20-4 14Z" fill="{fill}" fill-opacity=".7"/>'
            f'<path d="M34-15C20-14 10-6 12 4C16 12 30 10 38 4C44-2 44-12 34-15ZM-14-8C-24-8-30-2-26 4C-18 8-8 4-8-2C-8-6-10-8-14-8Z" fill="#e9824f" fill-opacity=".9"/><circle cx="46" cy="-6" r="2.4" fill="#0b0f05"/><circle cx="46" cy="6" r="2.4" fill="#0b0f05"/></g></g>')
def gap(W, H, x, w, inner_w=None):
    """clip rect for a card with see-through space beside it"""
    return f'<clipPath id="card"><rect x="{x}" width="{w}" height="{H}" rx="20"/></clipPath>'
def card(W, H, title, css, defs, body, x=0, w=None):
    w = w or W
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{title}"><title>{title}</title><style>{CSS}{css}</style>'
            f'<defs>{defs}{gap(W, H, x, w)}</defs><g clip-path="url(#card)">{body}</g></svg>')

ICON = dict(
    windows=f'<path d="M0 6 21 3V24H0ZM25 2.500 50-1V24H25ZM0 28H21V49L0 46ZM25 28H50V53L25 49.500Z" transform="translate(0 -1)" fill="{C["ink"]}"/>',
    linux=f'<path d="M25-3C15-3 12 4 13 14C13 22 4 30 4 42C4 50 12 54 25 54C38 54 46 50 46 42C46 30 37 22 37 14C38 4 35-3 25-3Z" fill="{C["ink"]}"/><path d="M25 21C16 28 13 34 14 43C15 49 20 51 25 51C30 51 35 49 36 43C37 34 34 28 25 21Z" fill="#0f5244"/><circle cx="20" cy="10" r="2.600" fill="#0f5244"/><circle cx="30" cy="10" r="2.600" fill="#0f5244"/><path d="M19 16 25 13 31 16 25 21Z" fill="#f2b45f"/><path d="M2 50C6 44 14 46 18 54H4ZM48 50C44 44 36 46 32 54H46Z" fill="#f2b45f"/>',
    android=f'<path d="M0 38C1 23 11 13 25 13C39 13 49 23 50 38Z" fill="{C["ink"]}"/><path d="M12 16 6 5M38 16 44 5" stroke="{C["ink"]}" stroke-width="3" stroke-linecap="round"/><circle cx="14" cy="28" r="2.800" fill="#0f5244"/><circle cx="36" cy="28" r="2.800" fill="#0f5244"/>')
def width(s, size, k='Roman'):
    f, gs, cm, st, u = font(k); return sum(gs[cm[ord(c)]].width for c in s) * size / u
def banner():
    W, H = 1200, 620; d, s = water(W, H, 890, 380, 131, 200, (0, 0, .66, 0, .93), rings(890, 430, (270, 360, 450, 550), .46, o=.85), 1.15)
    a, b, h = phone(S + 'home.webp', 700, 118, 200, 'p1'); a2, b2, h2 = phone(S + 'now-playing.webp', 934, 56, 226, 'p2')
    s += b + b2 + logo(52, 98, .5) + text('SOVRN', 60, 330, 128, 'Bold') + text('on your phone. Free,', 66, 398, 40) + text('no ads, no tracking.', 66, 448, 40)
    return card(W, H, 'SOVRN on your phone. Free, no ads, no tracking.', '', d + a + a2, s)
def download():
    W, H, w = 1200, 112, 1200; label = 'Download the APK'; R = random.Random(63); k = 'android'
    s = f'<rect width="{w}" height="{H}" fill="{C["mint"]}"/>' + ''.join(f'<path d="{leaf(R, R.uniform(0, w), R.uniform(0, H), R.uniform(9, 28))}" fill="{R.choice(["#a9ecd3", "#6cc5a7", "#74cdb0"])}" fill-opacity=".55"/>' for _ in range(46))
    x0 = w / 2 - (width(label, 40, 'Bold') + 88) / 2
    s += f'<path d="{cookie(38, 9, .07, cx=x0 + 34, cy=56)}" fill="{C["night"]}"/><g transform="translate({n1(x0 + 16.5)} 39.500) scale(.7)">{ICON[k].replace(C["ink"], C["mint"]).replace("#0f5244", C["night"])}</g>' + text(label, x0 + 88, 70, 40, 'Bold', C['night'])
    return card(W, H, label, '', '', s)
def screen(f, label, x, seed, W=400, w=384):
    H = 800; cx = x + w / 2; d, s = water(W, H, cx, 460, seed, 110, (0, 0, 0, .3, .75), rings(cx, 560, (180, 250, 330, 420), .5, o=.8), 1.3); pw = 292
    a, b, h = phone(S + f, round(cx - pw / 2), 124, pw)
    return card(W, H, label, '', d + a, s + text(label, cx, 84, 46, 'Bold', anchor='middle') + b, x, w)
def search(): return screen('search.webp', 'Search', 0, 141)
def library(): return screen('library.webp', 'Library', 8, 142)
def look(): return screen('look.webp', 'Your look', 16, 143)

if __name__ == '__main__':
    for k in sys.argv[1:] or ('banner', 'download', 'search', 'library', 'look'):
        t = globals()[k](); open(A + k + '.svg', 'w').write(t); print(k, len(t) // 1024, 'KB')
