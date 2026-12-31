"""Simula hojas marcadas a mano y las 'escanea' o 'fotografía'. No comparte código con el motor de lectura.
uso: simular.py base.pdf salida/ semilla escaner|celular [alternativas] [preguntas]"""
import sys, json, os, subprocess, glob
import numpy as np, cv2
pdf, out, seed, modo = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
NA = int(sys.argv[5]) if len(sys.argv) > 5 else 5; NQ = int(sys.argv[6]) if len(sys.argv) > 6 else 80
PAUTA = os.environ.get('PAUTA', ''); R = np.random.default_rng(seed); os.makedirs(out, exist_ok=True)
D = 300 / 25.4
def dv(n):
    s, m = 0, 2
    for d in reversed(str(n)): s += int(d) * m; m = 2 if m == 7 else m + 1
    r = 11 - s % 11; return '0' if r == 11 else 'K' if r == 10 else str(r)
def rut(c, d): return (24 + c * 5.9 if c < 8 else 73), 60 + d * 5.4
def preg(q, a): return 20 + (q // 20) * 44 + 12 + a * 6.2, 132 + (q % 20) * 6.2
def suave(h, w, s):
    n = cv2.GaussianBlur(R.normal(0, 1, (h, w)).astype(np.float32), (0, 0), s); return n / (n.std() + 1e-6)
def capa(im, cx, cy, alfa):  # oscurece multiplicando
    h, w = alfa.shape; x, y = int(cx * D - w / 2), int(cy * D - h / 2)
    im[y:y+h, x:x+w] *= 1 - np.clip(alfa, 0, 1)
def marca(im, x, y, osc, tipo='relleno'):
    n = 84; m = np.zeros((n, n), np.float32); c = n / 2; r = 2.1 * D
    ox, oy = R.normal(0, .22, 2) * D
    if tipo == 'relleno':      # trazos de lápiz en zigzag dentro de la burbuja
        rr = r * R.uniform(.82, 1.12); ang = R.uniform(0, np.pi); paso = R.uniform(2.6, 4.6); g = int(R.integers(4, 7)); u = np.array([np.cos(ang), np.sin(ang)]); v = np.array([-u[1], u[0]]); pts = []
        k = -rr; s = 1
        while k < rr:
            L = np.sqrt(max(0, rr**2 - k**2)) * R.uniform(.85, 1.08); pts.append(np.array([c + ox, c + oy]) + v * k + u * L * s); s = -s; k += paso
        cv2.polylines(m, [np.int32(np.array(pts) * 8)], False, 1, g, cv2.LINE_AA, 3)
    elif tipo == 'cruz':
        for a in (.8, 2.35): p = np.array([np.cos(a), np.sin(a)]) * r; cv2.line(m, tuple(np.int32((c - p[0], c - p[1]))), tuple(np.int32((c + p[0], c + p[1]))), 1, 6, cv2.LINE_AA)
    elif tipo == 'borron':
        cv2.circle(m, (int(c + ox), int(c + oy)), int(r * R.uniform(.9, 1.25)), 1, -1); m = cv2.GaussianBlur(m, (0, 0), 5)
    m *= np.clip(osc * (1 + .18 * suave(n, n, 1.4)), 0, .95); capa(im, x, y, m)
def hoja(im, i):
    im = im.astype(np.float32); osc = R.uniform(.42, .85)            # presión habitual de este estudiante
    suave_ = R.random() < .15
    if suave_: osc = R.uniform(.28, .42)
    f = lambda: float(np.clip(osc * R.normal(1, .10), .24, .92))
    n = int(R.integers(7_000_000, 9_999_999)) if R.random() < .15 else int(R.integers(10_000_000, 25_999_999)); d = dv(n)
    for k, ch in enumerate(str(n).rjust(8)):
        if ch != ' ': marca(im, *rut(k, int(ch)), f())
    marca(im, *rut(8, 10 if d == 'K' else int(d)), f())
    resp = []; tags = []
    for q in range(NQ):
        u = R.random(); a = int(R.integers(NA)) if not PAUTA or R.random() > .62 else 'ABCDE'.index(PAUTA[q]); b = int((a + R.integers(1, NA)) % NA)
        if u < .05: resp.append(None); tags.append('omitida')
        elif u < .075: marca(im, *preg(q, a), f()); marca(im, *preg(q, b), f()); resp.append(''.join(sorted('ABCDE'[a] + 'ABCDE'[b]))); tags.append('doble')
        elif u < .125: marca(im, *preg(q, b), R.uniform(.03, .14), 'borron'); marca(im, *preg(q, a), f()); resp.append('ABCDE'[a]); tags.append('borron')
        elif u < .135: marca(im, *preg(q, b), R.uniform(.03, .14), 'borron'); resp.append(None); tags.append('borrada_sola')
        elif u < .142: marca(im, *preg(q, a), max(.5, f()), 'cruz'); resp.append('ABCDE'[a]); tags.append('cruz')
        elif u < .165: marca(im, *preg(q, a), R.uniform(.2, .3)); resp.append('ABCDE'[a]); tags.append('suave')
        else: marca(im, *preg(q, a), f()); resp.append('ABCDE'[a]); tags.append('normal')
    for _ in range(int(R.integers(0, 12))):                            # motas y rayitas sueltas
        x, y = R.uniform(15, 200) * D, R.uniform(40, 255) * D; cv2.circle(im, (int(x), int(y)), int(R.integers(1, 4)), float(R.uniform(60, 180)), -1)
    for y in (42, 50, 58):                                             # nombre manuscrito
        pts = np.cumsum(np.c_[np.full(60, 9.), R.normal(0, 9, 60)], 0); pts[:, 1] = np.clip(pts[:, 1], -30, 25); cv2.polylines(im, [np.int32(pts + [100 * D, y * D])], False, 70., 3, cv2.LINE_AA)
    return im, dict(rut=f'{n}-{d}', respuestas=resp, tags=tags, suave=bool(suave_))
def escaner(im):
    ppp = int(R.choice([200, 300])); esc = ppp / 300; h, w = im.shape
    ang = R.normal(0, 1.1) + float(R.choice([0, 0, 0, 90, 180, 270])); info = dict(ppp=ppp, giro=round(ang, 1))
    M = cv2.getRotationMatrix2D((w / 2, h / 2), ang, esc * R.uniform(.96, 1)); vert = abs(round(ang) % 180) < 45 or abs(round(ang) % 180) > 135
    W, Hh = (int(w * esc), int(h * esc)) if vert else (int(h * esc), int(w * esc)); M[:, 2] += [W / 2 - w / 2 + R.normal(0, 6), Hh / 2 - h / 2 + R.normal(0, 6)]
    o = cv2.warpAffine(cv2.GaussianBlur(im, (0, 0), 1.2 if ppp == 200 else .8), M, (W, Hh), flags=cv2.INTER_AREA, borderValue=float(R.uniform(225, 255)))
    o = o * R.uniform(.9, 1) + R.uniform(0, 12) + R.normal(0, R.uniform(1, 4), o.shape)
    if R.random() < .3: o += np.linspace(0, R.uniform(-25, 0), W)[None, :]
    info['modo'] = 'gris'
    return np.clip(o, 0, 255).astype(np.uint8), int(R.integers(60, 92)), info
def celular(im):
    h, w = im.shape; video = R.random() < .75; W, Hh = (1080, 1920) if video else (2250, 3000)
    # papel curvado
    amp = R.uniform(0, 1.6) * D; fase = R.uniform(0, 6.28); yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    im = cv2.remap(im.astype(np.float32), xx + amp * .5 * np.sin(yy / h * 3.1 + fase), yy + amp * np.sin(xx / w * 3.4 + fase), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=245)
    mesa = np.full((Hh, W), float(R.uniform(25, 190)), np.float32) + 9 * suave(Hh, W, 7)
    ocupa = R.uniform(.80, .96); s = min(W / w, Hh / h) * ocupa; bw, bh = w * s, h * s; cx, cy = W / 2 + R.normal(0, 8), Hh / 2 + R.normal(0, 20)
    q = np.float32([[-bw/2, -bh/2], [bw/2, -bh/2], [bw/2, bh/2], [-bw/2, bh/2]]); a = np.radians(R.normal(0, 3)); q = q @ np.float32([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]])
    q = q * (1 - np.abs(R.uniform(0, .09, (4, 2)))) + [cx, cy]
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), np.float32(q)); k = max(.6, .42 / s)
    p = cv2.warpPerspective(cv2.GaussianBlur(im, (0, 0), k), M, (W, Hh), flags=cv2.INTER_LINEAR, borderValue=0); al = cv2.warpPerspective(np.ones_like(im), M, (W, Hh)); o = p * al + mesa * (1 - al)
    yy, xx = np.mgrid[0:Hh, 0:W].astype(np.float32); t = R.uniform(0, 6.28); luz = R.uniform(.55, 1) * (1 + R.uniform(0, .3) * ((xx / W - .5) * np.cos(t) + (yy / Hh - .5) * np.sin(t)) * 1.6)
    info = dict(video=bool(video), sombra=False)
    if R.random() < .6:                                                # sombra del celular o de la mano
        info['sombra'] = True; t = R.uniform(0, 6.28); d = (xx - W * R.uniform(.25, .75)) * np.cos(t) + (yy - Hh * R.uniform(.25, .75)) * np.sin(t); b = R.uniform(4, 70) * W / 1080
        luz = luz * (1 - R.uniform(.2, .55) / (1 + np.exp(-np.clip(d / b, -30, 30))))
    o = cv2.GaussianBlur(o * luz, (0, 0), R.uniform(.5, 1.15) * W / 1080)
    if R.random() < .3:
        L = int(R.integers(2, 5)); K = np.zeros((L, L), np.float32); (K.__setitem__((slice(None), L // 2), 1 / L) if R.random() < .5 else K.__setitem__((L // 2, slice(None)), 1 / L)); o = cv2.filter2D(o, -1, K)
    o = o + R.normal(0, R.uniform(2, 6), o.shape); return np.clip(o, 0, 255).astype(np.uint8), int(R.integers(75, 93)), info
if __name__ == '__main__':
    t = f'{out}/_b'; subprocess.run(['pdftoppm', '-r', '300', '-gray', pdf, t], check=True); V = []
    for i, f in enumerate(sorted(glob.glob(t + '*.pgm'))):
        im, v = hoja(cv2.imread(f, 0), i); os.remove(f)
        o, c, info = (escaner if modo == 'escaner' else celular)(im); n = f'{i:04d}.jpg'; cv2.imwrite(f'{out}/{n}', o, [cv2.IMWRITE_JPEG_QUALITY, c]); V.append(dict(archivo=n, **v, info=info))
    json.dump(V, open(f'{out}/verdad.json', 'w'))
