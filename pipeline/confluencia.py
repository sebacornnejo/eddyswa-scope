"""Latitud de la Confluencia: por dónde se separa del talud la corriente de Brasil. Escribe web/public/data/confluencia.json (promedio por año).

Sobre la isobata de 1000 m el nivel del mar es alto donde pasa la corriente de Brasil y bajo donde pasa la de Malvinas. Cada día se toma el nivel
intermedio entre el promedio de 34,5-36,5°S y el de 42,5-44,5°S, y la latitud es la del cruce. Usar el nivel intermedio de cada día evita que el
ascenso global del mar mueva el resultado."""
import datetime as D, glob, json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from netCDF4 import Dataset
from scipy.ndimage import gaussian_filter1d, map_coordinates
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with np.load(f'{RAIZ}/datos/isobata1000.npz') as q: LAT, LON = q['lat'], q['lon']

def satelite(f):
    s = f'{RAIZ}/datos/clima_sat/{os.path.basename(f)[:6]}.npy'
    if not os.path.exists(s):
        with Dataset(f) as h:
            y, x = h['latitude'][:].data, h['longitude'][:].data; j, i = np.interp(LAT, y, np.arange(y.size)), np.interp(LON, x, np.arange(x.size)); v = np.array([map_coordinates(np.ma.filled(z, np.nan).astype('f8'), [j, i], order=1, cval=np.nan) for z in h['adt'][:]], 'f4')
        np.save(s+'.tmp.npy', v); os.replace(s+'.tmp.npy', s)
    return np.load(s)
def modelo(f):
    with np.load(f) as q: return q['talud']

def cruce(T):
    """Latitud del cruce en cada día; T: días x puntos de la isobata, de norte a sur."""
    m = np.isfinite(T); z = gaussian_filter1d(np.where(m, T, 0), 5, axis=1)/np.maximum(gaussian_filter1d(m.astype('f8'), 5, axis=1), 1e-9)
    n, s = (np.nanmean(T[:, (LAT <= a) & (LAT >= b)], 1) for a, b in ((-34.5, -36.5), (-42.5, -44.5))); nivel = (n+s)/2; k = np.where((LAT <= -34.5) & (LAT >= -44.5))[0]; r = np.full(len(T), np.nan)
    for d in range(len(T)):
        v = z[d, k]-nivel[d]; c = np.where((v[:-1] > 0) & (v[1:] <= 0))[0]
        # si cruza varias veces, el centro entre el primero y el último: los remolinos pegados al talud crean cruces de más
        if len(c): e = [LAT[k[i]]+(LAT[k[i+1]]-LAT[k[i]])*v[i]/(v[i]-v[i+1]) for i in (c[0], c[-1])]; r[d] = np.mean(e)
    return r

def main():
    os.makedirs(f'{RAIZ}/datos/clima_sat', exist_ok=True); sal = {}
    for n, f, pat in (('modelo', modelo, 'datos/clima/??????.npz'), ('satelite', satelite, 'datos/sat/??????.nc')):
        fs = sorted(glob.glob(f'{RAIZ}/{pat}'))
        if n == 'satelite': fs = sorted({os.path.basename(x)[:6]: x for x in fs+glob.glob(f'{RAIZ}/datos/clima_sat/??????.npy')}.values(), key=lambda x: os.path.basename(x))
        if not fs: continue
        with ProcessPoolExecutor(4) as ex: r = [cruce(T) for T in ex.map(f, fs)]
        por = {}
        for x, v in zip(fs, r): por.setdefault(int(os.path.basename(x)[:4]), []).append(v)
        ys = range(min(por), max(por)+1); sal[n] = dict(y0=min(por), lat=[round(float(np.nanmean(np.concatenate(por[y]))), 3) if y in por and len(por[y]) == 12 else None for y in ys])
        q = np.concatenate(r); print(n, len(fs), 'meses; media %.2f, desvío diario %.2f, sin cruce %.1f %%' % (np.nanmean(q), np.nanstd(q), 100*np.isnan(q).mean())); print('  por año:', sal[n]['lat'])
    f = f'{RAIZ}/web/public/data/confluencia.json'; json.dump(sal, open(f+'.tmp', 'w'), separators=(',', ':')); os.replace(f+'.tmp', f)
if __name__ == '__main__': main()
