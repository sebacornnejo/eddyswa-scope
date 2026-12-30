"""Verifica por otro camino lo que muestra la web: lee el .bin publicado y lo contrasta con las detecciones de cada día, sin usar coser.py ni nacer.elegir.

    python pruebas/seleccion.py modelo|satelite [--bin ARCHIVO] [--n 150]

1. El archivo se lee completo y sus números son posibles. 2. Una muestra al azar: cada día, la posición publicada cae cerca de un remolino detectado del mismo giro.
3. Al nacer está en la zona, y el día anterior ningún remolino del mismo giro, de tamaño y amplitud comparables, ocupaba su lugar (con polígonos, no con centros)."""
import argparse, datetime as D, gzip, json, os, sys
import numpy as np
from matplotlib.path import Path
from netCDF4 import Dataset
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D0 = D.date(1950, 1, 1)
def leer(f):
    b = gzip.open(f).read(); n = int.from_bytes(b[:4], 'little'); h = json.loads(b[4:4+n]); N, M = h['remolinos'], h['puntos']; at = 4+n; r = {}
    for k, t, c in (('dia0', '<i4', N), ('n', '<u2', N), ('sale', '<u2', N), ('lon', '<i2', M), ('lat', '<i2', M), ('amp', '<u2', M), ('tipo', 'u1', N), ('marcas', 'u1', N), ('radio', 'u1', M), ('vel', 'u1', M)): r[k] = np.frombuffer(b, t, c, at); at += c*np.dtype(t).itemsize
    assert at == len(b), 'sobran o faltan bytes'; r['i'] = np.r_[0, np.cumsum(r['n'], dtype='i8')]
    for k in ('lon', 'lat'): r[k] = np.concatenate([np.cumsum(r[k][a:b].astype('i4')) for a, b in zip(r['i'], r['i'][1:])])/100
    return h, r
def dia(fuente, tipo, d):
    f = f'{RAIZ}/datos/remolinos{"_sat"*(fuente == "satelite")}/{"AC"[tipo]}/{D0+D.timedelta(days=int(d)):%Y%m%d}.nc'
    with Dataset(f) as h: g = lambda k: np.ma.filled(h[k][:], np.nan); return dict(x=(g('longitude')+180) % 360-180, y=g('latitude'), a=g('amplitude')*100, r=g('effective_radius')/1e3, cx=(g('effective_contour_longitude')+180) % 360-180, cy=g('effective_contour_latitude'))
km = lambda x0, y0, x, y: 111.2*np.hypot((x-x0)*np.cos(np.radians(y0)), y-y0)
def comun(a, i, b, j):
    """Superposición de dos contornos: área común sobre la del más chico."""
    A, B = np.c_[a['cx'][i], a['cy'][i]], np.c_[b['cx'][j], b['cy'][j]]; lo, hi = np.minimum(A.min(0), B.min(0)), np.maximum(A.max(0), B.max(0)); X, Y = np.meshgrid(*(np.linspace(lo[k], hi[k], 50) for k in (0, 1))); p = np.c_[X.ravel(), Y.ravel()]
    u, v = Path(A).contains_points(p), Path(B).contains_points(p); return (u & v).sum()/max(1, min(u.sum(), v.sum()))
def main():
    p = argparse.ArgumentParser(); p.add_argument('fuente'); p.add_argument('--bin'); p.add_argument('--n', type=int, default=150); a = p.parse_args(); h, r = leer(a.bin or f'{RAIZ}/web/public/data/{a.fuente}.bin'); mal = 0
    def ver(c, t): nonlocal mal; print(('  bien  ' if c else '  MAL   ')+t); mal += not c
    fin = (D.date.fromisoformat(h['hasta'])-D0).days; ini = (D.date.fromisoformat(h['desde'])-D0).days; z = Path(h['zona']); i0 = r['i'][:-1]
    ver((np.diff(r['dia0']) >= 0).all() and r['n'].min() >= h['minimo'] and (r['dia0'] > ini).all() and (r['dia0']+r['n']-1 <= fin).all(), f'{len(r["n"])} remolinos en orden, dentro de la serie y con la vida mínima')
    paso = np.concatenate([km(r['lon'][s:e-1], r['lat'][s:e-1], r['lon'][s+1:e], r['lat'][s+1:e]) for s, e in zip(i0, r['i'][1:])]); ver(np.percentile(paso, 99) < 25 and paso.max() < 120, f'avanzan por día {np.median(paso):.1f} km (mediana), {np.percentile(paso, 99):.0f} (99 %), {paso.max():.0f} (máximo)')
    ver(r['amp'].max() < 2000 and 10 < np.median(r['radio']*2) < 150 and r['vel'].max() < 250, f'amplitud hasta {r["amp"].max()/10:.0f} cm, radio mediano {2*np.median(r["radio"]):.0f} km, giro hasta {r["vel"].max()} cm/s')
    ver(((r['sale'] == 65535) | (r['sale'] < r['n'])).all(), 'los días de salida son posibles')
    m = np.random.default_rng(3).choice(len(r['n']), min(a.n, len(r['n'])), replace=False); dist = []; zona = 0; ocupado = 0; revisados = 0
    for t in m:
        s, n, d, q = i0[t], int(r['n'][t]), int(r['dia0'][t]), int(r['tipo'][t])
        for k in np.unique(np.linspace(0, n-1, 6).astype(int)):
            e = dia(a.fuente, q, d+k); g = km(r['lon'][s+k], r['lat'][s+k], e['x'], e['y']); j = g.argmin(); dist.append(g[j]/max(2.*np.median(r['radio'][s+max(0, k-10):s+min(n, k+11)]), 20))          # el radio habitual: hay días en que el contorno se achica
        e = dia(a.fuente, q, d); g = km(r['lon'][s], r['lat'][s], e['x'], e['y']); j = np.where((g < 150) & (abs(e['r']-2.*r['radio'][s]) < 3) & (abs(e['a']-r['amp'][s]/10) < .2))[0]
        if not len(j): continue
        j = j[g[j].argmin()]; zona += z.contains_point((e['x'][j], e['y'][j]), radius=.05) or z.contains_point((e['x'][j], e['y'][j]), radius=-.05); revisados += 1; y = dia(a.fuente, q, d-1); g = km(e['x'][j], e['y'][j], y['x'], y['y'])
        ocupado += any(.5 < y['r'][i]/e['r'][j] < 2 and .4 < y['a'][i]/max(e['a'][j], .1) < 2.5 and comun(e, j, y, i) > .5 for i in np.where(g < 200)[0]) and not r['marcas'][t] & 1
    dist = np.array(dist); ver(np.mean(dist < 1) > .95, f'{100*np.mean(dist < 1):.1f} % de {len(dist)} posiciones a menos de un radio de un remolino detectado ese día'); ver(revisados > .9*len(m), f'{revisados} de {len(m)} nacimientos hallados en la detección de su día'); ver(zona == revisados, f'{zona} de {revisados} nacen dentro de la zona'); ver(ocupado <= .02*revisados, f'{ocupado} de {revisados} tenían el lugar ocupado el día anterior')
    print('TODO BIEN' if not mal else f'{mal} FALLAS'); sys.exit(bool(mal))
main()
