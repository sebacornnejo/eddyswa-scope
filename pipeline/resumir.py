"""Resumen mensual de cada archivo de nivel del mar, para poder borrarlo después: datos/clima/AAAAMM.npz.

ssh promedio, u y v geostróficas promedio y de (u²+v²)/2 (con eso sale la EKE respecto de cualquier promedio), a 0,125°; y, por día, el nivel del mar
a lo largo de la isobata de 1000 m entre 30 y 50°S (para seguir la latitud de la confluencia)."""
import datetime as D, glob, os, sys, time
for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS'): os.environ.setdefault(k, '1')
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from netCDF4 import Dataset
from scipy.ndimage import map_coordinates
import detectar as d
SAL = f'{d.RAIZ}/datos/clima'

def isobata():
    """Puntos cada ~5 km de la isobata de 1000 m del talud argentino-uruguayo, de norte a sur: lat, lon."""
    with np.load(f'{d.RAIZ}/datos/isobata1000.npz') as q: return q['lat'], q['lon']

def deriv(z, eje, h):
    a = np.full(z.shape, np.nan); z = np.moveaxis(z, eje, 0); b = np.moveaxis(a, eje, 0); b[1:-1] = (z[2:]-z[:-2])/2; b[0], b[-1] = z[1]-z[0], z[-1]-z[-2]
    return a/h

def mes(f):
    m = os.path.basename(f)[:6]; s = f'{SAL}/{m}.npz'
    if os.path.exists(s): return m
    la, lo = isobata()
    with Dataset(f) as h:
        x, y = h['xt_ocean'][:].data, h['yt_ocean'][:].data; R = d.Regular(x, y, d.PASO); n = h.dimensions['time'].size; ac = 0; tal = []
        F = 2*7.2921e-5*np.sin(np.radians(R.lat))[:, None]; dy = np.radians(d.PASO)*6371e3; dx = dy*np.cos(np.radians(R.lat))[:, None]
        j, i = np.interp(la, y, np.arange(y.size)), np.interp(lo, x, np.arange(x.size))
        for k in range(n):
            q = d.leer(h, k); z = R(q); u, v = -9.81/F*deriv(z, 0, dy), 9.81/F*deriv(z, 1, dx); ac = ac+np.stack([z, u, v, (u*u+v*v)/2]); tal.append(map_coordinates(q, [j, i], order=1, cval=np.nan))
    ac = (ac/n).astype('f4'); np.savez_compressed(s+'.tmp.npz', ssh=ac[0], u=ac[1], v=ac[2], ke=ac[3], lon=R.lon, lat=R.lat, talud=np.array(tal, 'f4'), dias=n); os.replace(s+'.tmp.npz', s); return m

if __name__ == '__main__':
    os.makedirs(SAL, exist_ok=True); w = int(sys.argv[1]) if len(sys.argv) > 1 else 4
    while True:
        fs = sorted(f for f in glob.glob(f'{d.RAIZ}/datos/ssh/??????.nc') if not os.path.exists(f'{SAL}/{os.path.basename(f)[:6]}.npz'))
        with ProcessPoolExecutor(w) as ex:
            for k, m in enumerate(ex.map(mes, fs)): k % 12 or print(f'{D.datetime.now():%d/%m %H:%M} {m}', flush=True)
        if len(glob.glob(f'{SAL}/??????.npz')) >= 792 or '--una' in sys.argv: break
        time.sleep(300)
    print('FIN')
