"""Isobata de 1000 m del talud, de 30 a 50°S, a partir de GEBCO suavizada: datos/isobata1000.npz (lat, lon; un punto cada 5 km, de norte a sur).

    python isobata.py GEBCO.nc        # recorte de GEBCO con lon, lat, z que cubra 64-44°O y 51-29°S"""
import os, sys
import contourpy, numpy as np
from netCDF4 import Dataset
from scipy.ndimage import uniform_filter
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with Dataset(sys.argv[1]) as d:
    lo, la = d['lon'][:].data, d['lat'][:].data; j, i = np.where((la > -51) & (la < -29))[0], np.where((lo > -64) & (lo < -44))[0]
    z = uniform_filter(np.asarray(d['z'][j[0]:j[-1]+1, i[0]:i[-1]+1], 'f4'), 25)[::6, ::6]
L = max(contourpy.contour_generator(lo[i][::6], la[j][::6], z).lines(-1000.), key=len); L = L if L[0, 1] > L[-1, 1] else L[::-1]
s = np.r_[0, np.cumsum(111.2*np.hypot(np.diff(L[:, 0])*np.cos(np.radians(L[1:, 1])), np.diff(L[:, 1])))]; q = np.arange(0, s[-1], 5.); lat, lon = np.interp(q, s, L[:, 1]), np.interp(q, s, L[:, 0]); k = (lat < -30) & (lat > -50)
f = f'{RAIZ}/datos/isobata1000.npz' if len(sys.argv) < 3 else sys.argv[2]; np.savez(f, lat=lat[k], lon=lon[k]); print(k.sum(), 'puntos')
