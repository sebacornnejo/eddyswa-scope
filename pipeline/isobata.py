"""De GEBCO: la isobata de 1000 m del talud, de 30 a 50°S (datos/isobata1000.npz: lat, lon; un punto cada 5 km, de norte a sur) y la profundidad suavizada
de la cuenca (datos/fondo.npz: lon, lat, prof en m).

    python isobata.py GEBCO.nc        # recorte de GEBCO con lon, lat, z que cubra 70°O-20°E y 60-18°S"""
import os, sys
import contourpy, numpy as np
from netCDF4 import Dataset
from scipy.ndimage import uniform_filter
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with Dataset(sys.argv[1]) as d:
    lo, la = d['lon'][:].data, d['lat'][:].data; j, i = np.where((la > -51) & (la < -29))[0], np.where((lo > -64) & (lo < -44))[0]
    z = uniform_filter(np.asarray(d['z'][j[0]:j[-1]+1, i[0]:i[-1]+1], 'f4'), 25)[::6, ::6]
    b, a = np.where((la > -60) & (la < -18))[0], np.where((lo > -70) & (lo < 20))[0]; p = uniform_filter(np.asarray(d['z'][b[0]:b[-1]+1:6, a[0]:a[-1]+1:6], 'f4'), 9)[::3, ::3]
    np.savez_compressed(f'{RAIZ}/datos/fondo.npz', lon=lo[a][::6][::3], lat=la[b][::6][::3], prof=-p.astype('f4'))
L = max(contourpy.contour_generator(lo[i][::6], la[j][::6], z).lines(-1000.), key=len); L = L if L[0, 1] > L[-1, 1] else L[::-1]
s = np.r_[0, np.cumsum(111.2*np.hypot(np.diff(L[:, 0])*np.cos(np.radians(L[1:, 1])), np.diff(L[:, 1])))]; q = np.arange(0, s[-1], 5.); lat, lon = np.interp(q, s, L[:, 1]), np.interp(q, s, L[:, 0]); k = (lat < -30) & (lat > -50)
f = f'{RAIZ}/datos/isobata1000.npz' if len(sys.argv) < 3 else sys.argv[2]; np.savez(f, lat=lat[k], lon=lon[k]); print(k.sum(), 'puntos')
