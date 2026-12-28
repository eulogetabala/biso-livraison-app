#!/usr/bin/env python3
"""Génère les illustrations du splash et de l'onboarding (assets/ride/*.png).

Usage : python3 scripts/ride-art/build.py   (nécessite Google Chrome)
"""
import base64, os, random, subprocess, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../assets/ride')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
ORANGE, ORANGE_D, ORANGE_L = '#FE6400', '#C94D00', '#FF9A4D'
NAVY, NAVY_D, INK = '#002774', '#001233', '#070B18'
MARK = base64.b64encode(open(os.path.join(HERE, 'mark.png'), 'rb').read()).decode()


def render(name, w, h, body, scale=3):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>'
    with tempfile.TemporaryDirectory() as tmp:
        page = os.path.join(tmp, 'a.html')
        open(page, 'w').write(f'<html><body style="margin:0;overflow:hidden">{svg}</body></html>')
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                        f'--force-device-scale-factor={scale}', f'--window-size={w},{h}',
                        '--default-background-color=00000000',
                        f'--screenshot={os.path.abspath(os.path.join(OUT, name))}.png', 'file://' + page],
                       check=True, capture_output=True)


# ---------------------------------------------------------------- moto
def wheel():
    spokes = ''.join(f'<rect x="38.6" y="15" width="2.8" height="25" rx="1.4" fill="#C9D4EA" transform="rotate({a} 40 40)"/>' for a in range(0, 360, 60))
    return f'''<circle cx="40" cy="40" r="39" fill="{INK}"/>
<circle cx="40" cy="40" r="39" fill="none" stroke="#3A4874" stroke-width="1.5"/>
<circle cx="40" cy="40" r="27" fill="#16203F" stroke="#E8EEF8" stroke-width="4"/>
{spokes}<circle cx="40" cy="40" r="9" fill="{ORANGE}"/><circle cx="40" cy="40" r="3.5" fill="#fff"/>'''


def moto():
    # Roues posées à part : centres (72,190) et (262,190).
    return f'''
<defs>
 <linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{ORANGE_L}"/><stop offset=".45" stop-color="{ORANGE}"/><stop offset="1" stop-color="{ORANGE_D}"/></linearGradient>
 <linearGradient id="j" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4C8BF5"/><stop offset="1" stop-color="#1B46A8"/></linearGradient>
</defs>
<!-- pot et bras oscillant -->
<path d="M70 190 L150 176" stroke="#8C9AB8" stroke-width="9" stroke-linecap="round"/>
<path d="M40 176 L128 184" stroke="#C9D4EA" stroke-width="11" stroke-linecap="round"/>
<path d="M40 176 L58 177.6" stroke="#55627F" stroke-width="11" stroke-linecap="round"/>
<!-- moteur -->
<path d="M118 150 h62 l10 34 q-4 12 -18 12 h-34 q-14 0 -18 -12z" fill="#222C4A"/>
<circle cx="148" cy="177" r="15" fill="#8C9AB8"/><circle cx="148" cy="177" r="7" fill="#222C4A"/>
<!-- fourche -->
<path d="M262 190 L226 100" stroke="#C9D4EA" stroke-width="9" stroke-linecap="round"/>
<!-- coque arrière + selle -->
<path d="M40 138 Q62 124 100 134 L168 142 L178 170 L118 170 Q96 140 62 148 Q44 152 34 156z" fill="url(#o)"/>
<path d="M80 130 q4 -10 18 -9 l70 8 q9 2 8 13 l-90 -3z" fill="{INK}"/>
<!-- réservoir + tablier -->
<path d="M160 136 Q184 112 214 122 L232 108 Q252 118 254 140 Q258 160 246 168 L206 188 Q190 190 184 180 L176 156z" fill="url(#o)"/>
<path d="M190 142 Q214 132 244 134" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"/>
<!-- garde-boue avant -->
<path d="M222 160 Q262 130 302 172 L292 177 Q262 150 232 170z" fill="url(#o)"/>
<!-- phare -->
<path d="M226 94 q20 -4 27 10 l-4 16 q-14 6 -26 -4z" fill="url(#o)"/>
<ellipse cx="250" cy="108" rx="6" ry="10" fill="#FFF4C2" transform="rotate(-16 250 108)"/>
<!-- feu arrière -->
<rect x="33" y="139" width="12" height="9" rx="3" fill="#FF3B30" transform="rotate(-20 39 143)"/>
<!-- porte-bagage + caisson de livraison -->
<path d="M44 130 h54" stroke="#8C9AB8" stroke-width="6" stroke-linecap="round"/>
<rect x="14" y="62" width="86" height="66" rx="10" fill="#fff"/>
<path d="M14 82 v-10 q0 -10 10 -10 h66 q10 0 10 10 v10z" fill="url(#o)"/>
<rect x="46" y="68" width="22" height="5" rx="2.5" fill="#fff" opacity=".85"/>
<image href="data:image/png;base64,{MARK}" x="30" y="84" width="52" height="44" preserveAspectRatio="xMidYMid meet"/>
<!-- jambe -->
<path d="M122 126 Q150 124 182 128 Q196 132 193 146 L184 178" stroke="#1B2A5C" stroke-width="24" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M178 180 h22 q8 2 7 10 h-33z" fill="{INK}"/>
<!-- buste -->
<path d="M102 122 Q106 76 140 58 Q162 52 170 72 L156 126 Q130 136 102 122z" fill="url(#j)"/>
<path d="M118 104 L162 84" stroke="{ORANGE}" stroke-width="8" stroke-linecap="round"/>
<!-- bras -->
<path d="M150 74 Q166 98 186 106 L222 100" stroke="#2F6BD6" stroke-width="16" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="224" cy="99" r="9" fill="{INK}"/>
<path d="M216 90 L236 96" stroke="{INK}" stroke-width="6" stroke-linecap="round"/>
<!-- tête + casque -->
<rect x="150" y="50" width="14" height="14" fill="#8A4B2A"/>
<circle cx="163" cy="34" r="28" fill="#fff"/>
<path d="M136 28 Q160 0 188 22" stroke="{ORANGE}" stroke-width="9" fill="none" stroke-linecap="round"/>
<path d="M166 28 Q190 26 191 38 Q189 50 170 50 Q160 42 166 28z" fill="{NAVY_D}"/>
<path d="M174 32 q8 0 11 5" stroke="#7FB0FF" stroke-width="3" fill="none" stroke-linecap="round"/>
'''


# ---------------------------------------------------------------- décors raccordables (800 px)
W = 800


def skyline_far():
    random.seed(7)
    s = f'<path d="M0 190 Q100 150 200 176 T400 168 T600 180 T800 190 V240 H0z" fill="#24418F" opacity=".55"/>'
    x = 0
    while x < W - 20:
        bw, bh = random.randint(26, 52), random.randint(30, 78)
        if 250 < x + bw and x < 340 or 470 < x + bw and x < 720:
            x += 18
            continue
        bw = min(bw, W - x)
        s += f'<rect x="{x}" y="{210-bh}" width="{bw}" height="{bh+30}" fill="#1C3277"/>'
        for wy in range(218 - bh, 200, 12):
            for wx in range(x + 6, x + bw - 6, 10):
                if random.random() < .28:
                    s += f'<rect x="{wx}" y="{wy}" width="3.5" height="4.5" fill="#FFC27A"/>'
        x += bw + random.randint(2, 12)
    # Tour Nabemba
    s += '<path d="M268 215 Q282 120 278 46 h38 Q312 120 326 215z" fill="#2A4596"/>'
    for y in range(56, 205, 9):
        s += f'<path d="M279 {y} h36" stroke="#FFC27A" stroke-width="2" opacity="{.75 if y % 27 else .25}"/>'
    s += '<rect x="284" y="34" width="26" height="12" rx="3" fill="#3C58AD"/><path d="M297 34 V12" stroke="#8FA6E6" stroke-width="2"/><circle cx="297" cy="11" r="3" fill="#FF5A36"/>'
    # pont à haubans
    s += '<path d="M470 196 H720" stroke="#8FA6E6" stroke-width="5"/>'
    for px in (535, 655):
        s += f'<path d="M{px} 215 V100" stroke="#8FA6E6" stroke-width="6"/>'
        for d in range(1, 6):
            s += f'<path d="M{px} {100+d*7} L{px-d*12} 195 M{px} {100+d*7} L{px+d*12} 195" stroke="#8FA6E6" stroke-width="1" opacity=".7"/>'
    s += '<rect x="0" y="214" width="800" height="26" fill="#173070"/>'
    for i in range(46):
        s += f'<path d="M{random.randint(0, 770)} {random.randint(219, 236)} h{random.randint(8, 24)}" stroke="#FF9A4D" stroke-width="1.6" opacity=".45" stroke-linecap="round"/>'
    return s


def palm(x, y, h, c):
    top = y - h
    s = f'<path d="M{x} {y} Q{x-8} {y-h*.55} {x+4} {top}" stroke="{c}" stroke-width="6" fill="none" stroke-linecap="round"/>'
    for dx, dy, ex, ey in [(-20, -20, -44, 4), (-6, -28, -28, -26), (10, -28, 30, -24), (26, -16, 46, 8), (4, -18, 8, 20)]:
        s += f'<path d="M{x+4} {top} Q{x+4+dx} {top+dy} {x+4+ex} {top+ey} Q{x+4+dx*.6} {top+dy*.45} {x+4} {top+5}z" fill="{c}"/>'
    return s


def skyline_near():
    random.seed(21)
    c = '#0B1C4E'
    s = ''
    for x, w, h in [(10, 92, 44), (150, 70, 34), (262, 110, 52), (430, 80, 38), (560, 96, 48), (700, 68, 32)]:
        s += f'<path d="M{x-8} {150-h} L{x+w/2} {128-h} L{x+w+8} {150-h}z" fill="#14296A"/><rect x="{x}" y="{149-h}" width="{w}" height="{h+11}" fill="{c}"/>'
        for wx in range(x + 12, x + w - 14, 26):
            s += f'<rect x="{wx}" y="{160-h}" width="11" height="14" rx="1.5" fill="#FFB35C" opacity="{random.choice([1, .9, .25])}"/>'
    for x, h in [(122, 108), (240, 76), (400, 118), (530, 70), (676, 96), (772, 80)]:
        s += palm(x, 160, h, c)
    s += f'<rect x="0" y="146" width="800" height="14" fill="{c}"/>'
    return s


# ---------------------------------------------------------------- arrêts (300 × 270, sol à y=270)
def awning(x, y, w, a, b, n=7):
    s, step = '', w / n
    for i in range(n):
        c = a if i % 2 == 0 else b
        s += f'<path d="M{x+i*step} {y} h{step} v22 a{step/2} {step/2} 0 0 1 -{step} 0z" fill="{c}"/>'
    return s


def lights(x1, x2, y, sag):
    mx = (x1 + x2) / 2
    s = f'<path d="M{x1} {y} Q{mx} {y+sag*2} {x2} {y}" stroke="#0B1020" stroke-width="1.5" fill="none"/>'
    for i in range(1, 8):
        t = i / 8
        px = (1-t)**2*x1 + 2*(1-t)*t*mx + t*t*x2
        py = (1-t)**2*y + 2*(1-t)*t*(y+sag*2) + t*t*y
        s += f'<circle cx="{px}" cy="{py+4}" r="7" fill="#FFD27A" opacity=".25"/><circle cx="{px}" cy="{py+4}" r="3.5" fill="#FFE3A3"/>'
    return s


def sign(x, y, w, text, fill=NAVY):
    return (f'<rect x="{x}" y="{y}" width="{w}" height="34" rx="8" fill="{fill}" stroke="#fff" stroke-width="2.5"/>'
            f'<text x="{x+w/2}" y="{y+23}" text-anchor="middle" font-family="Arial Rounded MT Bold, Helvetica" font-weight="700" font-size="17" letter-spacing="1.5" fill="#fff">{text}</text>')


def stop_resto():
    s = f'<rect x="30" y="78" width="240" height="192" rx="8" fill="#C2452D"/><rect x="30" y="78" width="240" height="14" fill="#8F2F1F"/>'
    s += sign(78, 40, 144, 'MAQUIS', ORANGE)
    s += '<rect x="48" y="132" width="122" height="96" rx="6" fill="#FFCE7A"/>'
    # cuisinière et marmite
    s += '<circle cx="86" cy="168" r="14" fill="#6B3418"/><path d="M64 228 q2 -46 22 -46 t22 46z" fill="#fff"/><path d="M74 156 q-2 -16 12 -14 q14 -2 12 14z" fill="#fff"/>'
    s += '<path d="M118 204 h40 l-4 24 h-32z" fill="#222C4A"/><rect x="114" y="198" width="48" height="8" rx="4" fill="#55627F"/>'
    for x in (128, 144):
        s += f'<path d="M{x} 192 q-8 -10 0 -18 t0 -18" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".85"/>'
    s += '<rect x="186" y="132" width="66" height="138" rx="6" fill="#5A1F14"/><circle cx="242" cy="204" r="4" fill="#FFD27A"/>'
    s += awning(36, 104, 228, ORANGE, '#fff', 8)
    s += '<rect x="42" y="228" width="134" height="10" rx="4" fill="#fff"/>'
    s += lights(14, 286, 88, 9)
    s += '<path d="M14 270 V86 M286 270 V86" stroke="#0B1020" stroke-width="4"/>'
    return s


def stop_market():
    s = '<path d="M44 92 V270 M256 92 V270" stroke="#8C5A2E" stroke-width="9"/>'
    s += '<path d="M24 100 Q150 40 276 100z" fill="#0F8A5F"/>'
    s += awning(24, 98, 252, '#14A873', '#FFF4DC', 9)
    s += sign(92, 30, 116, 'MARCHÉ', NAVY)
    s += lights(48, 252, 138, 8)
    s += '<rect x="34" y="208" width="232" height="14" rx="4" fill="#B57A42"/><rect x="48" y="222" width="204" height="48" fill="#8C5A2E"/>'
    random.seed(3)
    for cx, col, r in [(72, '#FF8A1F', 11), (128, '#E23B3B', 10), (184, '#FFD23F', 11), (232, '#57B947', 10)]:
        for dx, dy in [(-18, 0), (0, 0), (18, 0), (-9, -15), (9, -15), (0, -29)]:
            s += f'<circle cx="{cx+dx*.95}" cy="{198+dy}" r="{r}" fill="{col}"/><circle cx="{cx+dx*.95-3}" cy="{194+dy}" r="2.5" fill="#fff" opacity=".55"/>'
    for x in (62, 122, 182):
        s += f'<rect x="{x}" y="234" width="54" height="30" rx="5" fill="#B57A42"/><path d="M{x+6} 244 h42 M{x+6} 254 h42" stroke="#8C5A2E" stroke-width="3"/>'
    return s


def stop_home():
    s = '<rect x="56" y="124" width="188" height="146" rx="6" fill="#F3E6D0"/>'
    s += f'<path d="M36 132 L150 62 L264 132z" fill="{ORANGE_D}"/><path d="M36 132 L150 62 L264 132" stroke="{ORANGE_L}" stroke-width="6" fill="none" stroke-linejoin="round"/>'
    s += '<rect x="126" y="178" width="50" height="92" rx="5" fill="#1B46A8"/><circle cx="166" cy="226" r="3.5" fill="#FFD27A"/>'
    for x in (72, 192):
        s += f'<rect x="{x}" y="164" width="38" height="40" rx="4" fill="#FFCE7A" stroke="#fff" stroke-width="4"/><path d="M{x+19} 164 v40 M{x} 184 h38" stroke="#fff" stroke-width="3"/>'
    s += f'<path d="M108 270 h86" stroke="#fff" stroke-width="6"/>'
    # habitant ravi sur le pas de la porte
    s += '<circle cx="207" cy="222" r="12" fill="#8A4B2A"/><path d="M190 270 q0 -36 17 -36 t17 36z" fill="#14A873"/><path d="M220 244 q16 -8 14 -30" stroke="#14A873" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="234" cy="212" r="5.5" fill="#8A4B2A"/>'
    s += palm(30, 270, 130, '#0E3B36') + palm(276, 270, 96, '#0E3B36')
    return s


# ---------------------------------------------------------------- lettrage BISO (boîtes de hauteur 140)
LETTERS = {
    'b': (124, 'M22 62 H60 a22 22 0 0 0 0-44 H22 V106 H66 a22 22 0 0 0 0-44 H22', 0),
    'i': (64, 'M22 4 V120', 0),
    's': (118, 'M90 33 C83 21 70 18 56 18 C34 18 23 27 23 40 C23 54 37 59 56 62 C76 65 89 71 89 84 C89 98 75 106 56 106 C40 106 28 102 19 92', 0),
}
DEPTH = 11


def lettering(inner):
    """Relief orange en biais sous une face blanche, penché comme en pleine course."""
    s = '<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="140" gradientUnits="userSpaceOnUse"><stop offset=".35" stop-color="#fff"/><stop offset="1" stop-color="#C9DAFF"/></linearGradient></defs>'
    place = lambda dx, dy: f'translate({dx+22} {dy+4}) skewX(-9)'
    for k in range(DEPTH, 0, -1):
        color = '#8F3600' if k > DEPTH - 3 else ORANGE
        s += f'<g transform="{place(k*.55, k)}">{inner(color)}</g>'
    return s + f'<g transform="{place(0, 0)}">{inner("url(#f)")}</g>'


def letter(path):
    return lettering(lambda c: f'<path d="{path}" fill="none" stroke="{c}" stroke-width="29" stroke-linejoin="round"/>')


def wheel_o():
    """Le « O » : une roue. Ronde (non penchée) pour pouvoir tourner sur elle-même."""
    s = ''.join(f'<rect x="67" y="30" width="6" height="40" rx="3" fill="#fff" transform="rotate({a} 70 70)"/>' for a in range(0, 360, 60))
    return (f'<circle cx="70" cy="70" r="50" fill="none" stroke="#fff" stroke-width="27"/>'
            f'<circle cx="70" cy="70" r="50" fill="none" stroke="{NAVY}" stroke-width="3" stroke-dasharray="9 17"/>'
            f'{s}<circle cx="70" cy="70" r="17" fill="{ORANGE}"/><circle cx="70" cy="70" r="6" fill="#fff"/>')


def pin():
    return (f'<path d="M32 78 C14 56 4 44 4 30 a28 28 0 0 1 56 0 c0 14 -10 26 -28 48z" fill="{ORANGE}" stroke="#fff" stroke-width="4"/>'
            '<circle cx="32" cy="30" r="12" fill="#fff"/>')


if __name__ == '__main__':
    for key, (w, path, _) in LETTERS.items():
        render(f'letter-{key}', w + 12, 140, letter(path))
    render('letter-o', 140, 140, wheel_o())
    ring = f'<circle cx="70" cy="70" r="50" fill="none" stroke="{{}}" stroke-width="27"/>'
    render('letter-o-depth', 154, 154, ''.join(
        f'<g transform="translate({k*.55} {k})">{ring.format("#8F3600" if k > DEPTH - 3 else ORANGE)}</g>' for k in range(DEPTH, 0, -1)))
    render('wheel', 80, 80, wheel())
    render('moto', 320, 232, moto())
    render('skyline-far', W, 240, skyline_far())
    render('skyline-near', W, 160, skyline_near())
    render('stop-resto', 300, 270, stop_resto())
    render('stop-market', 300, 270, stop_market())
    render('stop-home', 300, 270, stop_home())
    render('pin', 64, 82, pin())
    # planche de contrôle (non embarquée dans l'app)
