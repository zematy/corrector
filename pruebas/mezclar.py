"""Arma un PDF como el de un escáner de oficina: hojas en desorden, páginas en blanco y páginas ajenas.
uso: mezclar.py carpeta_simulada salida.pdf blancas ajenas repetidas semilla"""
import sys, json, random, io, numpy as np, cv2, img2pdf
d, sal, nb, na, nr, sem = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:7]); random.seed(sem); G = np.random.default_rng(sem)
V = json.load(open(d + '/verdad.json')); P = [('hoja', v['archivo'], open(f"{d}/{v['archivo']}", 'rb').read(), v['info']['ppp']) for v in V]
j = lambda im: cv2.imencode('.jpg', im, [1, 80])[1].tobytes()
P += [('repetida', p[1], p[2], p[3]) for p in random.sample(P, nr)]
for _ in range(nb): P.append(('blanco', '', j(np.clip(G.normal(246, 2.5, (2200, 1700)), 0, 255).astype(np.uint8)), 200))
for i in range(na):
    im = np.full((2200, 1700), 245, np.uint8)
    for k in range(40): cv2.putText(im, 'Pagina ajena: lista de asistencia de la sala ' + str(i + 1), (150, 200 + 45 * k), 0, 1.1, 40, 2)
    P.append(('ajena', '', j(im), 200))
random.shuffle(P)
open(sal, "wb").write(img2pdf.convert([p[2] for p in P], layout_fun=lambda w, h, dpi: (w * .36, h * .36, w * .36, h * .36)))
json.dump([dict(tipo=p[0], archivo=p[1]) for p in P], open(sal + '.json', 'w'))
