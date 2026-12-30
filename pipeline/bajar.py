"""Descarga el nivel del mar diario de ACCESS-OM2-01 (COSIMA), solo el Atlántico Sur, del servidor público del NCI.

    python bajar.py [--desde 1958] [--hasta 2023] [--conexiones 12]

Ciclo 4 (1958-2018) y su extensión (2019-2023): una sola simulación continua. Un archivo por mes: datos/ssh/AAAAMM.nc.
Se puede cortar y volver a lanzar: lo que ya está no se repite. Cada mes se revisa antes de darlo por bueno."""
import argparse, calendar, datetime as D, json, os, re, sys, threading, time, urllib.request as W
from concurrent.futures import ThreadPoolExecutor
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SAL = f'{RAIZ}/datos/ssh'; LISTA = f'{RAIZ}/datos/lista.json'
H = 'https://thredds.nci.org.au/thredds'; B = 'cj50/access-om2/raw-output/access-om2-01'; CORRIDAS = ('01deg_jra55v140_iaf_cycle4', '01deg_jra55v140_iaf_cycle4_jra55v150_extension')
CAJA = dict(north=-10, south=-65, west=-72, east=30)          # deja más de 6° de margen: el filtro de 700 km no debe sentir el borde
candado = threading.Lock()          # la librería de NetCDF no admite varios hilos a la vez

def pedir(u, t=60): return W.urlopen(W.Request(u, headers={'User-Agent': 'python-urllib'}), timeout=t)
class Malo(Exception): pass          # llegó entero pero no es lo esperado: se reintenta una sola vez
def insistir(f, n=6):
    for i in range(n):
        try: return f()
        except Exception as e:
            print(f'{D.datetime.now():%d/%m %H:%M} intento {i+1}: {repr(e)[:160]}', flush=True)
            if i == n-1 or isinstance(e, Malo) and i: raise
            time.sleep(min(300, 10*2**i))

def listar():
    """{AAAAMM: ruta} de los archivos diarios. Se guarda: el catálogo es lento."""
    if os.path.exists(LISTA): return json.load(open(LISTA))
    tr = [(c, o) for c in CORRIDAS for o in sorted(set(re.findall(r'xlink:title="(output\d+)"', insistir(lambda: pedir(f'{H}/catalog/{B}/{c}/catalog.xml').read().decode()))))]
    def uno(x): return [(m[0]+m[1], f'{B}/{x[0]}/{x[1]}/ocean/ocean-2d-sea_level-1-daily-mean-ym_{m[0]}_{m[1]}.nc') for m in re.findall(r'<dataset name="ocean-2d-sea_level-1-daily-mean-ym_(\d{4})_(\d\d)\.nc"', insistir(lambda: pedir(f'{H}/catalog/{B}/{x[0]}/{x[1]}/ocean/catalog.xml').read().decode()))]
    with ThreadPoolExecutor(5) as e: q = sorted(k for v in e.map(uno, tr) for k in v)
    r = dict(q)
    if len(r) != len(q): raise SystemExit('Hay meses repetidos en el catálogo: revisar')
    os.makedirs(os.path.dirname(LISTA), exist_ok=True); json.dump(r, open(LISTA, 'w'), indent=0); return r

def revisar(f, mes):
    import numpy as np
    from netCDF4 import Dataset
    a, m = int(mes[:4]), int(mes[4:]); n = calendar.monthrange(a, m)[1]
    with candado, Dataset(f) as d:
        v = d['sea_level']; t = d['time'][:].data; t0 = (D.datetime(a, m, 1)-D.datetime(1900, 1, 1)).days+.5
        if v.shape != (n, 764, 1021): return f'forma {v.shape}'
        if '1900-01-01' not in d['time'].units or not np.allclose(t, t0+np.arange(n)): return f'fechas {t[0]}..{t[-1]}, esperaba {t0}'
        for k in range(n):
            z = np.ma.masked_invalid(v[k]); z = z[abs(z) < 100]
            if not 5e5 < z.count() < 7e5 or not .05 < z.std() < 2: return f'día {k+1}: {z.count()} puntos de mar, desvío {z.std()}'
    return ''

def bajar(x):
    mes, ruta = x; f = f'{SAL}/{mes}.nc'
    if os.path.exists(f): return mes, 0, 0
    q = '&'.join(f'{k}={v}' for k, v in CAJA.items()); u = f'{H}/ncss/grid/{ruta}?var=sea_level&{q}&horizStride=1&temporal=all&accept=netcdf4'
    def uno():
        t = time.time(); tmp = f'{f}.parte'
        with pedir(u, 120) as r, open(tmp, 'wb') as h:
            while b := r.read(1 << 18): h.write(b)
            largo = int(r.headers.get('content-length') or 0)
        if largo != os.path.getsize(tmp): raise OSError(f'{mes}: llegó cortado, {os.path.getsize(tmp)} de {largo} bytes')
        if m := revisar(tmp, mes): raise Malo(f'{mes}: {m}')
        os.replace(tmp, f); return mes, os.path.getsize(f), time.time()-t
    try: return insistir(uno)
    except Exception as e: return mes, -1, repr(e)[:200]

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--desde', type=int, default=1958); p.add_argument('--hasta', type=int, default=2023); p.add_argument('--conexiones', type=int, default=12); a = p.parse_args()
    L = listar(); q = [(m, r) for m, r in L.items() if a.desde <= int(m[:4]) <= a.hasta]; faltan = [f'{y}{m:02d}' for y in range(a.desde, a.hasta+1) for m in range(1, 13) if f'{y}{m:02d}' not in L]
    print(f'{len(q)} meses en el catálogo; faltan en el servidor: {faltan or "ninguno"}', flush=True); os.makedirs(SAL, exist_ok=True); t0 = time.time(); mal = []; tot = n = 0
    with ThreadPoolExecutor(a.conexiones) as e:
        for mes, s, dt in e.map(bajar, q):
            if s < 0: mal.append(mes); print(f'{D.datetime.now():%d/%m %H:%M} {mes} FALLÓ {dt}', flush=True)
            elif s: tot += s; n += 1; print(f'{D.datetime.now():%d/%m %H:%M} {mes} {s/1e6:.0f} MB en {dt:.0f} s; van {n}, {tot/1e9:.1f} GB, {tot/1e6/(time.time()-t0):.2f} MB/s', flush=True)
    print('FIN', 'sin fallas' if not mal else f'fallaron {mal}: volver a lanzar'); sys.exit(bool(mal))
