"""Elige los remolinos que nacen en la Confluencia Brasil-Malvinas.

Regla: 1) la primera detección cae dentro de la ZONA; 2) no estaba ya el primer día de la serie; 3) vive al menos el mínimo de días; 4) no se
desprendió de un remolino que venía de afuera: se sigue la cadena de orígenes (coser.py) hasta el primero, que también tiene que haber nacido en la zona;
5) no es uno de afuera que se dejó de ver unos días y reapareció adentro: si hasta HUECO días antes se perdió cerca uno del mismo giro, de tamaño y
amplitud parecidos, y ese venía de afuera, se descarta."""
import datetime as D, os
import numpy as np
from netCDF4 import Dataset
from matplotlib.path import Path
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D0 = D.date(1950, 1, 1)
# La zona: entre la isobata de 1000 m y 46°O, de 36 a 45°S.
SUR, NORTE, ESTE = -45., -36., -46.
HUECO, DERIVA = 10, 5.                          # días sin verlo, y km que puede haberse movido por cada uno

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

def reaparecidos(s, c, ajeno, corre=0):
    """De los candidatos c, cuáles pueden ser la continuación de uno ajeno que se perdió hasta HUECO días antes. corre desplaza las fechas: sirve para medir cuánto es casualidad."""
    fin = s.i+s.n-1; lon, lat, r, a = (s.q[k].astype('f8') for k in ('lon', 'lat', 'radio', 'amp')); m = np.where(ajeno & (s.n >= 10))[0]; m = m[np.argsort(s.d1[m], kind='stable')]; d1 = s.d1[m]; sal = np.zeros(len(c), bool)
    fin_r, fin_a = (np.array([np.median(v[fin[t]-9:fin[t]+1]) for t in m]) for v in (r, a))
    for j, t in enumerate(c):
        d = s.d0[t]+corre; k = slice(np.searchsorted(d1, d-HUECO), np.searchsorted(d1, d)); u = fin[m[k]]
        if not len(u): continue
        R, A = np.median(r[s.i[t]:s.i[t]+10]), np.median(a[s.i[t]:s.i[t]+10]); km = 111.2*np.hypot((lon[u]-s.lon0[t])*np.cos(np.radians(s.lat0[t])), lat[u]-s.lat0[t]); q, p = fin_r[k]/R, fin_a[k]/A
        sal[j] = ((km < R+DERIVA*(d-d1[k])) & (q > .5) & (q < 2) & (p > .4) & (p < 2.5)).any()
    return sal

def elegir(s, minimo):
    """Índices de los remolinos elegidos y el informe de cuántos quedan en cada paso. Necesita la salida de coser.py."""
    ori = s.q['origen']; z = Path(zona()); dentro = z.contains_points(np.c_[s.lon0, s.lat0]); viejo = s.d0 == s.dias[0]; c = np.where(dentro & ~viejo & (s.n >= minimo))[0]
    def raiz(t):
        v = {t}
        while ori[t] >= 0 and ori[t] not in v: t = ori[t]; v.add(t)
        return t
    r = np.array([raiz(t) for t in c], int); ok = dentro[r] & ~viejo[r] if len(c) else np.zeros(0, bool)
    # ajenos: los que nacieron afuera, los que ya estaban al empezar la serie y los pedazos de cualquiera de ellos
    vuelve = reaparecidos(s, c, ~dentro | viejo | np.isin(np.arange(len(s.n)), c[~ok])); de_afuera = int((~ok).sum()); vuelven = int((ok & vuelve).sum()); ok &= ~vuelve
    return c[ok], dict(nacen=int((dentro & ~viejo).sum()), duran=len(c), de_afuera=de_afuera, reaparecidos=vuelven, quedan=int(ok.sum()), desprendidos=int((ori[c[ok]] >= 0).sum()), cosidos=int((s.q['tramos'][c[ok]] > 1).sum()))
