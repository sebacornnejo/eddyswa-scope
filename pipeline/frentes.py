"""Los dos frentes que chocan en la Confluencia y la zona donde están juntos.

    python frentes.py                 # las dos fuentes, con lo que haya; escribe datos/zona_{fuente}.npz y web/public/data/frentes.json

Frentes. En el nivel del mar mensual, sin el promedio regional de cada mes (quita el ascenso global y la expansión de verano), el gradiente medio por nivel
tiene dos máximos: uno bajo, el Frente Subantártico (SAF), y uno alto, el Frente Subtropical (STF), los nombres de Artana et al. 2019. Cada frente es la línea abierta
más larga de su nivel; los contornos cerrados son remolinos. Sobre la plataforma (menos de 700 m) ese nivel ya no es el frente y no se usa.

Zona. Donde los dos frentes están a menos de JUNTOS km (dos radios de remolino) en al menos UNO_DE de los meses, mar adentro de la isobata de 1000 m y al oeste
de ESTE, donde los frentes observados ya se abrieron. Al sur del punto donde el Frente Subantártico medio deja el talud, el talud (hasta TALUD m) es solo
corriente de Malvinas y no entra."""
import glob, json, os, sys
from concurrent.futures import ProcessPoolExecutor
import contourpy, numpy as np
from netCDF4 import Dataset
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NIVEL = dict(modelo=(-.17, .08), satelite=(-.25, .18))                # m, Subantártico y Subtropical: donde el gradiente medio es máximo
JUNTOS, UNO_DE, ESTE, TALUD = 150., .25, -50., 3000.
DIBUJO = dict(talud=(-40.5, -36.), este=-48., sur=-45.)                # lo que se dibuja de cada frente: ver tramo()
CAJA = -65.5, -34.5, -50.5, -29.5

def profundidad(lon, lat):
    with np.load(f'{RAIZ}/datos/fondo.npz') as q: x, y, z = q['lon'], q['lat'], q['prof']
    return map_coordinates(z, [np.interp(lat, y, np.arange(y.size)), np.interp(lon, x, np.arange(x.size))], order=1, mode='nearest')

def _modelo(f):
    with np.load(f) as q: j, i = (q['lat'] > CAJA[2]) & (q['lat'] < CAJA[3]), (q['lon'] > CAJA[0]) & (q['lon'] < CAJA[1]); return q['ssh'][np.ix_(j, i)], q['lon'][i], q['lat'][j]
def _satelite(f):
    with Dataset(f) as h:
        x, y = h['longitude'][:].data, h['latitude'][:].data; j, i = np.where((y > CAJA[2]) & (y < CAJA[3]))[0], np.where((x > CAJA[0]) & (x < CAJA[1]))[0]
        return np.ma.filled(h['adt'][::3, j[0]:j[-1]+1, i[0]:i[-1]+1].mean(0), np.nan).astype('f4'), x[i], y[j]
def mensual(fuente):
    """Nivel del mar mensual sin el promedio regional: meses x lat x lon. Se guarda: sirve aunque después se borren los campos diarios."""
    g = f'{RAIZ}/datos/mensual_{fuente}.npz'; fs = sorted(glob.glob(f'{RAIZ}/datos/'+('clima/??????.npz' if fuente == 'modelo' else 'sat/??????.nc'))); mes = [os.path.basename(f)[:6] for f in fs]
    if os.path.exists(g):
        with np.load(g) as q:
            if len(q['mes']) >= len(mes): return {k: q[k] for k in q.files}
    with ProcessPoolExecutor(4) as ex: r = list(ex.map(_modelo if fuente == 'modelo' else _satelite, fs, chunksize=8))
    z = np.array([a[0] for a in r]); lon, lat = r[0][1:]; w = np.cos(np.radians(lat))[:, None]*np.isfinite(z).all(0); z -= (np.nansum(z*w, (1, 2))/w.sum())[:, None, None]
    q = dict(z=z, lon=lon, lat=lat, mes=np.array(mes)); np.savez(g, **q); return q

def frente(z, lon, lat, nivel):
    L = [c for c in contourpy.contour_generator(lon, lat, np.ma.masked_invalid(z)).lines(nivel) if len(c) > 40 and np.hypot(*(c[0]-c[-1])) > 1]
    if not L: return None
    c = max(L, key=len); k = np.where(profundidad(*c.T) > 700)[0]
    return c[k[0]:k[-1]+1] if len(k) > 20 else None

plano = lambda x, y: np.c_[(np.asarray(x)+52)*111.2*np.cos(np.radians(40.5)), np.asarray(y)*111.2]
def _cerca(a):
    z, lon, lat, niveles, P = a; c = [frente(z, lon, lat, v) for v in niveles]
    return None if c[0] is None or c[1] is None else np.logical_and(*(cKDTree(plano(*l.T)).query(P, distance_upper_bound=JUNTOS)[0] < JUNTOS for l in c))

def zona(fuente, q):
    X, Y = np.meshgrid(q['lon'], q['lat']); P = plano(X.ravel(), Y.ravel())
    with ProcessPoolExecutor(4) as ex: r = [x for x in ex.map(_cerca, ((z, q['lon'], q['lat'], NIVEL[fuente], P) for z in q['z']), chunksize=8) if x is not None]
    f = np.mean(r, 0).reshape(X.shape); fondo = profundidad(X, Y); medio = frente(q['z'].mean(0), q['lon'], q['lat'], NIVEL[fuente][0]); separa = medio[medio[:, 0] < -52, 1].max()
    s = gaussian_filter(np.where((fondo < 1000) | (X > ESTE) | ((fondo < TALUD) & (Y < separa)), 0, gaussian_filter(f, 1.)), 1.5)
    L = max(contourpy.contour_generator(q['lon'], q['lat'], s).lines(UNO_DE), key=len); L = L[::2]; L = np.r_[L, L[:1]] if (L[0] != L[-1]).any() else L
    np.savez(f'{RAIZ}/datos/zona_{fuente}.npz', borde=L, frecuencia=f, lon=q['lon'], lat=q['lat']); x, y = plano(*L.T).T; area = abs(np.sum(x[:-1]*y[1:]-x[1:]*y[:-1]))/2
    j = np.unravel_index(f.argmax() if fuente == 'satelite' else np.where(X > -52, 0, f).argmax(), f.shape)
    print(f'{fuente}: {len(r)} de {len(q["z"])} meses; zona de {L[:, 1].min():.1f} a {L[:, 1].max():.1f}, {L[:, 0].min():.1f} a {L[:, 0].max():.1f}, {area/1e3:.0f} mil km²; Malvinas deja el talud a {-separa:.1f}°S; centro del choque {Y[j]:.1f}, {X[j]:.1f} ({100*f[j]:.0f} % de los meses)')

def tramo(c, desde, sube):
    """El tramo que choca. Sobre el talud, el contorno del Subantártico sigue hacia el sur por la corriente de Malvinas, y el Subtropical hacia el norte por la de
    Brasil: eso es corriente de borde, no frente en la Confluencia. Se dibuja desde que llega a la latitud dada (el Subantártico subiendo, el Subtropical bajando)
    y hasta alejarse de ella hacia el este o el sur. Un año en que el Subtropical deja el talud más al sur que esa latitud va desde el talud."""
    c = c if c[0, 0] < c[-1, 0] else c[::-1]; k = np.where(c[:, 1] >= desde if sube else c[:, 1] <= desde)[0]; c = c[k[0] if len(k) else c[:, 1].argmax():]
    k = np.where((c[:, 0] > DIBUJO['este']) | (c[:, 1] < DIBUJO['sur']))[0]; return c[:k[0]] if len(k) else c

def anuales(fuente, q):
    """Los frentes de cada año completo, con el nivel del mar promedio del año, para dibujarlos en el mapa: centésimas de grado, un punto cada ~20 km, en diferencias."""
    ys = np.array([int(m[:4]) for m in q['mes']]); sal = []
    for y in range(ys[0], ys[-1]+1):
        k = ys == y; par = []
        for v, desde, sube in zip(NIVEL[fuente], DIBUJO['talud'], (True, False)):
            c = frente(q['z'][k].mean(0), q['lon'], q['lat'], v) if k.sum() == 12 else None
            c = None if c is None else tramo(c, desde, sube)
            if c is None or len(c) < 8: par.append(None); continue
            c = np.c_[gaussian_filter(c[:, 0], 1.5, mode='nearest'), gaussian_filter(c[:, 1], 1.5, mode='nearest')]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(plano(*c.T), axis=0).T))]; u = np.linspace(0, s[-1], max(2, int(s[-1]/20))); e = np.round(np.c_[np.interp(u, s, c[:, 0]), np.interp(u, s, c[:, 1])]*100).astype(int)
            par.append(np.r_[e[:1], np.diff(e, axis=0)].ravel().tolist())
        sal.append(par)
    return dict(y0=int(ys[0]), anual=sal)

def main():
    sal = {}
    for f in ('modelo', 'satelite'): q = mensual(f); zona(f, q); sal[f] = anuales(f, q)
    g = f'{RAIZ}/web/public/data/frentes.json'; json.dump(sal, open(g+'.tmp', 'w'), separators=(',', ':')); os.replace(g+'.tmp', g); print('frentes.json', os.path.getsize(g)//1000, 'KB')
if __name__ == '__main__': main()
