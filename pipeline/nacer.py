"""Elige los remolinos que nacen en la Confluencia Brasil-Malvinas.

Regla: 1) la primera detección cae dentro de la ZONA; 2) no estaba ya el primer día de la serie; 3) vive al menos el mínimo de días; 4) no se
desprendió de un remolino que venía de afuera: se sigue la cadena de orígenes (coser.py) hasta el primero, que también tiene que haber nacido en la zona."""
import datetime as D, os
import numpy as np
from netCDF4 import Dataset
from matplotlib.path import Path
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D0 = D.date(1950, 1, 1)
# La zona: entre la isobata de 1000 m y 46°O, de 36 a 45°S.
SUR, NORTE, ESTE = -45., -36., -46.

def zona():
    with np.load(f'{RAIZ}/datos/isobata1000.npz') as q: la, lo = q['lat'], q['lon']
    k = (la <= NORTE) & (la >= SUR); la, lo = la[k][::3], lo[k][::3]
    return np.r_[[[ESTE, NORTE]], np.c_[lo, la], [[ESTE, SUR]], [[ESTE, NORTE]]]

class Serie:
    def __init__(s, fuente, tipo, carpeta=None):
        with np.load(carpeta or f'{RAIZ}/datos/trayectorias{"_sat" if fuente == "satelite" else ""}_{tipo}.npz') as q: s.q = {k: q[k] for k in q.files}
        s.n = np.bincount(s.q['track']); s.i = np.r_[0, np.cumsum(s.n)[:-1]]; s.tipo = tipo; s.dir = f'{RAIZ}/datos/remolinos{"_sat" if fuente == "satelite" else ""}/{tipo}'
        s.d0, s.lon0, s.lat0 = (s.q[k][s.i] for k in ('dia', 'lon', 'lat')); s.d1 = s.d0+s.n-1
        o = np.argsort(s.q['dia'], kind='stable'); s.orden = o; s.dias, c = np.unique(s.q['dia'], return_counts=True); s.corte = np.r_[0, np.cumsum(c)]
    def del_dia(s, d):
        k = np.searchsorted(s.dias, d)
        return s.orden[s.corte[k]:s.corte[k+1]] if k < len(s.dias) and s.dias[k] == d else np.empty(0, int)

def contornos(f):
    with Dataset(f) as h: return ((h['longitude'][:].data+180) % 360-180, h['latitude'][:].data, np.ma.filled((h['effective_contour_longitude'][:]+180) % 360-180, np.nan), np.ma.filled(h['effective_contour_latitude'][:], np.nan))

def elegir(s, minimo):
    """Índices de los remolinos elegidos y el informe de cuántos quedan en cada paso. Necesita la salida de coser.py."""
    ori = s.q['origen']; z = Path(zona()); dentro = z.contains_points(np.c_[s.lon0, s.lat0]); viejo = s.d0 == s.dias[0]; c = np.where(dentro & ~viejo & (s.n >= minimo))[0]
    def raiz(t):
        v = {t}
        while ori[t] >= 0 and ori[t] not in v: t = ori[t]; v.add(t)
        return t
    r = np.array([raiz(t) for t in c], int); ok = dentro[r] & ~viejo[r] if len(c) else np.zeros(0, bool)
    return c[ok], dict(nacen=int((dentro & ~viejo).sum()), duran=len(c), de_afuera=int((~ok).sum()), quedan=int(ok.sum()), desprendidos=int((ori[c[ok]] >= 0).sum()), cosidos=int((s.q['tramos'][c[ok]] > 1).sum()))
