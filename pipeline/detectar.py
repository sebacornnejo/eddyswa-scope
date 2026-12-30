"""Detecta remolinos en el nivel del mar diario con py-eddy-tracker (Mason et al. 2014).

    python detectar.py [--desde 1958] [--hasta 2023] [--procesos 12]

Mismo criterio que el atlas de altimetría META3.x (Pegliasco et al. 2022): altura absoluta sin la escala mayor de 700 km (filtro de Bessel),
contornos cerrados cada 2 mm y error de forma hasta 70 %. Deja datos/remolinos/{A,C}/AAAAMMDD.nc: A anticiclónicos, C ciclónicos."""
import argparse, calendar, datetime as D, logging, os, sys, tempfile, time
for k in ('OMP_NUM_THREADS', 'NUMBA_NUM_THREADS', 'OPENBLAS_NUM_THREADS'): os.environ.setdefault(k, '1')
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from netCDF4 import Dataset
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); FUENTES = dict(modelo=('ssh', 'remolinos'), satelite=('sat', 'remolinos_sat'))          # carpeta de los campos y de los remolinos; el satélite (DUACS) ya viene a 0,125°
PASO = .125; ESTE, OESTE, SUR, NORTE = 20., -70., -60., -18.          # donde se buscan; los datos llegan más lejos para que el filtro no sienta el borde

def pesos(bordes_o, bordes_d):
    """Matriz que promedia celdas de origen en celdas de destino según lo que se superponen (conserva el promedio)."""
    a, b = bordes_o[:-1], bordes_o[1:]; return np.maximum(0, np.minimum(b, bordes_d[1:, None])-np.maximum(a, bordes_d[:-1, None]))
def bordes(x): m = (x[1:]+x[:-1])/2; return np.r_[2*x[0]-m[0], m, 2*x[-1]-m[-1]]

class Regular:
    """De la grilla del modelo (0,1° en longitud, más fina en latitud hacia el sur) a una regular, promediando solo mar."""
    def __init__(s, x, y, paso):
        s.lon, s.lat = np.arange(-71.8+paso/2, 29.9, paso), np.arange(-64.8+paso/2, -10.2, paso); bd = lambda c: np.r_[c-paso/2, c[-1]+paso/2]
        s.X = pesos(bordes(x), bd(s.lon)); g = lambda q: np.sin(np.radians(q)); s.Y = pesos(g(bordes(y)), g(bd(s.lat)))
    def __call__(s, z):
        m = np.isfinite(z); a = s.Y @ np.where(m, z, 0) @ s.X.T; w = s.Y @ m.astype('f8') @ s.X.T; t = s.Y.sum(1)[:, None]*s.X.sum(1); return np.where(w > .5*t, a/np.maximum(w, 1e-12), np.nan)

def leer(d, k):
    z = np.ma.filled(d['sea_level' if 'sea_level' in d.variables else 'adt'][k], np.nan).astype('f8'); z[~(abs(z) < 100)] = np.nan; return z

NUCLEOS = {}
def suavizar(g, largo):
    """Lo mismo que g.convolve_filter_with_dynamic_kernel(ssh, kernel_bessel), con sus núcleos y sus pesos, pero cada fila se calcula una sola vez (con Fourier
    en longitud) y solo entre SUR y NORTE. trabajo/filtro.py comprueba que da igual."""
    from scipy.fft import irfft, next_fast_len, rfft
    z = g.grid('ssh'); m = ~np.ma.getmaskarray(z); nx, ny = z.shape; ks = [j for j, y in enumerate(g.y_c) if SUR-1 <= y <= NORTE+1]
    if not NUCLEOS:
        ker = {j: g.kernel_bessel(g.y_c[j], largo, order=1) for j in ks}; n = next_fast_len(nx+max(k.shape[0]//2 for k in ker.values()), real=True)
        for j, k in ker.items(): h = k.shape[0]//2; q = np.zeros((n, k.shape[1])); q[:h+1] = k[h:]; q[-h:] = k[:h]; NUCLEOS[j] = rfft(q, axis=0).real          # simétrico en longitud: su transformada es real
        NUCLEOS['n'] = n
    n = NUCLEOS['n']; fz, fm = rfft(np.where(m, z.data, 0), n, axis=0), rfft(m.astype('f8'), n, axis=0); sal = np.ma.masked_all(z.shape)
    for j in ks:
        k = NUCLEOS[j]; h = k.shape[1]//2; a, b = max(0, j-h), min(ny, j+h+1); k = k[:, a-j+h:b-j+h]
        num, den = (irfft((f[:, a:b]*k).sum(1), n)[:nx] for f in (fz, fm)); v = m[:, j]; sal[v, j] = num[v]/den[v]
    return sal

def un_dia(z, lon, lat, dia, tmp, pixmin):
    from py_eddy_tracker.dataset.grid import RegularGridDataset
    f = f'{tmp}/g_{dia:%Y%m%d}.nc'
    with Dataset(f, 'w') as d:
        for n, v in (('longitude', lon), ('latitude', lat)): d.createDimension(n, v.size); d.createVariable(n, 'f8', (n,))[:] = v
        v = d.createVariable('ssh', 'f8', ('latitude', 'longitude'), fill_value=-9999.); v.units = 'm'; v[:] = np.where(np.isfinite(z), z, -9999.)
    g = RegularGridDataset(f, 'longitude', 'latitude')
    g.add_uv('ssh', 'u', 'v'); g.vars['ssh'] = g.grid('ssh')-suavizar(g, 700)
    X, Y = np.meshgrid(lon, lat, indexing='ij'); z = g.grid('ssh'); z[(X < OESTE-1) | (X > ESTE+1) | (Y < SUR-1) | (Y > NORTE+1)] = np.ma.masked          # ya filtrado, se busca solo en la región
    r = g.eddy_identification('ssh', 'u', 'v', D.datetime(dia.year, dia.month, dia.day), .002, pixel_limit=(pixmin, 4000), shape_error=70, nb_step_min=2); os.remove(f); return r

def mes(t):
    a, m, paso, sal, dias, ssh = t; logging.disable(logging.WARNING); n = calendar.monthrange(a, m)[1] if (a, m) != (2026, 5) else 15; c = 0; t0 = time.time()
    hechos = lambda k: all(os.path.exists(f'{sal}/{q}/{a}{m:02d}{k+1:02d}.nc') for q in 'AC'); falta = [k for k in range(n) if not hechos(k) and (dias is None or k in dias)]
    if not falta: return a, m, 0, 0, 0.
    with Dataset(f'{ssh}/{a}{m:02d}.nc') as d, tempfile.TemporaryDirectory(dir=f'{RAIZ}/trabajo/tmp') as tmp:
        if 'adt' in d.variables: R = lambda z: z; R.lon, R.lat = d['longitude'][:].data.astype('f8'), d['latitude'][:].data.astype('f8')
        else: R = Regular(d['xt_ocean'][:].data, d['yt_ocean'][:].data, paso)
        for k in falta:
            for q, e in zip('AC', un_dia(R(leer(d, k)), R.lon, R.lat, D.date(a, m, k+1), tmp, max(5, round(9*(.125/paso)**2)))):
                x = (e.lon+180) % 360-180; e = e.extract_with_mask((x > OESTE) & (x < ESTE) & (e.lat > SUR) & (e.lat < NORTE)); f = f'{sal}/{q}/{a}{m:02d}{k+1:02d}.nc'
                with Dataset(f+'.tmp', 'w') as h: e.to_netcdf(h)
                os.replace(f+'.tmp', f); c += len(e)
    return a, m, len(falta), c, time.time()-t0

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--desde', type=int, default=1958); p.add_argument('--hasta', type=int, default=2023); p.add_argument('--procesos', type=int, default=12); p.add_argument('--paso', type=float, default=PASO); p.add_argument('--fuente', choices=FUENTES, default='modelo'); p.add_argument('--salida'); p.add_argument('--dias', type=int, nargs='*'); p.add_argument('--meses', type=int, nargs='*', default=range(1, 13)); a = p.parse_args()
    import matplotlib
    if tuple(int(v) for v in matplotlib.__version__.split('.')[:2]) >= (3, 8): raise SystemExit('py-eddy-tracker 3.6 necesita matplotlib < 3.8')
    ssh, sal = (f'{RAIZ}/datos/{x}' for x in FUENTES[a.fuente]); a.salida = a.salida or sal
    for q in 'AC': os.makedirs(f'{a.salida}/{q}', exist_ok=True)
    os.makedirs(f'{RAIZ}/trabajo/tmp', exist_ok=True); t = [(y, m, a.paso, a.salida, a.dias, ssh) for y in range(a.desde, a.hasta+1) for m in a.meses if os.path.exists(f'{ssh}/{y}{m:02d}.nc')]
    with ProcessPoolExecutor(a.procesos) as ex:
        for y, m, n, c, dt in ex.map(mes, t):
            if n: print(f'{D.datetime.now():%d/%m %H:%M} {y}{m:02d}: {n} días, {c/n:.0f} remolinos por día, {dt/n:.1f} s por día', flush=True)
