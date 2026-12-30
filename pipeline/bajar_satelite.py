"""Descarga la altimetría satelital reprocesada (DUACS, 0,125°, diaria) del Atlántico Sur: datos/sat/AAAAMM.nc.

    python bajar_satelite.py [--desde 1993] [--hasta 2026] [--conexiones 3]

Usa la cuenta de Copernicus Marine ya configurada en el equipo. Se puede cortar y volver a lanzar."""
import argparse, calendar, datetime as D, os, sys, time
from concurrent.futures import ProcessPoolExecutor
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SAL = f'{RAIZ}/datos/sat'; ID = 'cmems_obs-sl_glo_phy-ssh_my_allsat-l4-duacs-0.125deg_P1D'; ULTIMO = D.date(2026, 5, 15)
def mes(x):
    import copernicusmarine as cm, logging, numpy as np
    from netCDF4 import Dataset
    a, m = x; f = f'{SAL}/{a}{m:02d}.nc'; logging.getLogger('copernicusmarine').setLevel(logging.ERROR)
    if os.path.exists(f): return x, 0, ''
    n = calendar.monthrange(a, m)[1]; n = min(n, (ULTIMO-D.date(a, m, 1)).days+1); err = ''
    for i in range(4):
        try:
            t = f'{a}{m:02d}.parte.nc'; cm.subset(dataset_id=ID, variables=['adt'], minimum_longitude=-72, maximum_longitude=30, minimum_latitude=-65, maximum_latitude=-10, start_datetime=f'{a}-{m:02d}-01', end_datetime=f'{a}-{m:02d}-{n:02d}', output_directory=SAL, output_filename=t, netcdf_compression_level=4, overwrite=True, disable_progress_bar=True)
            with Dataset(f'{SAL}/{t}') as d:
                v = d['adt']; assert v.shape == (n, 440, 816), v.shape
                for k in range(n): q = np.ma.masked_invalid(v[k]); assert 2.2e5 < q.count() < 3e5 and .05 < q.std() < 2, (k, q.count(), q.std())
            os.replace(f'{SAL}/{t}', f); return x, os.path.getsize(f), ''
        except Exception as e: err = repr(e)[:200]; time.sleep(20*(i+1))
    return x, -1, err
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--desde', type=int, default=1993); p.add_argument('--hasta', type=int, default=2026); p.add_argument('--conexiones', type=int, default=3); a = p.parse_args(); os.makedirs(SAL, exist_ok=True); mal = []
    q = [(y, m) for y in range(a.desde, a.hasta+1) for m in range(1, 13) if D.date(y, m, 1) <= ULTIMO]
    with ProcessPoolExecutor(a.conexiones) as ex:
        for (y, m), s, e in ex.map(mes, q):
            if s < 0: mal.append((y, m))
            if s: print(f'{D.datetime.now():%d/%m %H:%M} {y}{m:02d} {s/1e6:.0f} MB {e}', flush=True)
    print('FIN', mal or 'sin fallas'); sys.exit(bool(mal))
