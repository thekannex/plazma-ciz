# Bizim G-code'u FreeCAD'in (bağımsız) kesim yoluyla karşılaştırır.
# Çalıştırma: IS=<is.json> freecadcmd karsilastir.py ; sonuç <is.json>.sonuc dosyasına yazılır.
# is.json: [{ad, kerf, kayma:[dx,dy], gcode, delikler:[..], dislar:[..]}]; kontur = {pts} ya da {fc:{c:[x,y,r]}}
import os, json, math, re, traceback
import FreeCAD as App, Part, Path
from FreeCAD import Vector as V

ORNEK = 0.02  # örnekleme (mm)

def tel(k, dx, dy):
    if k.get('fc'):
        x, y, r = k['fc']['c']
        return Part.Wire(Part.makeCircle(r, V(x + dx, y + dy, 0)))
    p = [V(x + dx, y + dy, 0) for x, y in k['pts']]
    return Part.makePolygon(p + [p[0]])

def freecad_yolu(k, isaret, kerf, dx, dy):
    a = Path.Area(); a.setPlane(Part.makeCircle(10)); a.add(Part.Face(tel(k, dx, dy)))
    a.setParams(Offset=isaret * kerf / 2, Fill=0, Coplanar=0, FitArcs=True, Accuracy=0.001)
    return a.getShape()

SAYI = re.compile(r'([A-Z])\s*(-?[\d.]+)')

def coz(metin, torclu):
    """G-code -> yollar. torclu: yalnızca M3 S>0 ile M3 S0 arası. Etiketlere bakılmaz."""
    yollar, cur, x, y, g = [], None, None, None, None
    for l in metin.split('\n'):
        w = SAYI.findall(re.split(r'[;(]', l)[0]); d = {a: float(v) for a, v in w}
        for a, v in w:
            if a == 'G' and float(v) in (0, 1, 2, 3): g = int(float(v))
        if torclu and d.get('M') == 3:
            if d.get('S', 0) > 0: cur = [(x, y)]
            elif cur: yollar.append(cur); cur = None
        if 'X' not in d and 'Y' not in d: continue
        nx, ny = d.get('X', x), d.get('Y', y)
        if not torclu and g == 0:
            if cur and len(cur) > 1: yollar.append(cur)
            cur = [(nx, ny)]
        elif cur is not None:
            if g in (2, 3):
                cx, cy = x + d.get('I', 0), y + d.get('J', 0); r = math.hypot(x - cx, y - cy)
                a0 = math.atan2(y - cy, x - cx); s = math.atan2(ny - cy, nx - cx) - a0
                if g == 3 and s <= 1e-9: s += 2 * math.pi
                if g == 2 and s >= -1e-9: s -= 2 * math.pi
                n = max(8, int(abs(s) * r / ORNEK)); r1 = math.hypot(nx - cx, ny - cy)
                cur += [(cx + (r + (r1 - r) * i / n) * math.cos(a0 + s * i / n), cy + (r + (r1 - r) * i / n) * math.sin(a0 + s * i / n)) for i in range(1, n + 1)]
            else:
                n = max(1, int(math.hypot(nx - x, ny - y) / ORNEK))
                cur += [(x + (nx - x) * i / n, y + (ny - y) * i / n) for i in range(1, n + 1)]
        x, y = nx, ny
    if cur and len(cur) > 1 and not torclu: yollar.append(cur)
    return yollar

class Izgara:
    def __init__(self, p, h=0.1):
        self.h, self.g = h, {}
        for q in p: self.g.setdefault((int(q[0] // h), int(q[1] // h)), []).append(q)
    def uzak(self, p):
        X, Y = int(p[0] // self.h), int(p[1] // self.h); en = 9.0  # 0,5 mm'den uzağı aranmaz: zaten hatalı
        for k in range(1, 6):
            for i in range(X - k, X + k + 1):
                for j in range(Y - k, Y + k + 1):
                    if k > 1 and max(abs(i - X), abs(j - Y)) < k: continue
                    for q in self.g.get((i, j), ()): en = min(en, math.hypot(p[0] - q[0], p[1] - q[1]))
            if en <= k * self.h: return en
        return min(en, 9.0)

def kontur(b):
    """Giriş ve bindirme etiketten değil, yolun kendi üstüne kapandığı yerden ayrılır: en uzun kapalı parça."""
    h, son, en = 0.01, {}, None
    for i, p in enumerate(b):
        X, Y = int(p[0] // h), int(p[1] // h)
        for a in (X - 1, X, X + 1):
            for c in (Y - 1, Y, Y + 1):
                for j in son.get((a, c), ()):
                    if i - j > 50 and math.hypot(p[0] - b[j][0], p[1] - b[j][1]) < 0.012 and (en is None or i - j > en[1] - en[0]): en = (j, i)
        son.setdefault((X, Y), []).append(i)
    return b[en[0]:en[1] + 1] if en else None

def icinde(p, q):
    k = False; j = len(q) - 1
    for i in range(len(q)):
        if (q[i][1] > p[1]) != (q[j][1] > p[1]) and p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]: k = not k
        j = i
    return k

def incele(o):
    dx, dy = o['kayma']; ref = []
    for k in o['delikler']: ref.append(('delik', freecad_yolu(k, -1, o['kerf'], dx, dy)))
    for k in o['dislar']: ref.append(('dis', freecad_yolu(k, 1, o['kerf'], dx, dy)))
    fc = [(t, y) for t, s in ref for y in coz(Path.fromShapes(s, feedrate=1000).toGCode(), False)]
    biz = coz(o['gcode'], True); r = {'ad': o['ad'], 'biz': len(biz), 'fc': len(fc), 'gidis': 9.0, 'donus': 9.0, 'delme': []}
    kap = [kontur(b) for b in biz]
    if not biz or any(k is None for k in kap): r['hata'] = 'kapanmayan yol'; return r
    A, B = Izgara([p for _, y in fc for p in y]), Izgara([p for k in kap for p in k])
    r['gidis'] = max(A.uzak(p) for k in kap for p in k)
    r['donus'] = max(B.uzak(p) for _, y in fc for p in y)
    # delme noktası hurdada mı: her yol en yakın FreeCAD konturuyla eşlenir
    for b, k in zip(biz, kap):
        m = k[len(k) // 3]; t, y = min(fc, key=lambda c: min((m[0] - p[0]) ** 2 + (m[1] - p[1]) ** 2 for p in c[1][::5]))
        if icinde(b[0], y) != (t == 'delik'): r['delme'].append([t, b[0]])
    return r

yol = os.environ['IS']; cikti = []
for o in json.load(open(yol)):
    try: cikti.append(incele(o))
    except Exception: cikti.append({'ad': o['ad'], 'hata': traceback.format_exc()})
json.dump(cikti, open(yol + '.sonuc', 'w'))
