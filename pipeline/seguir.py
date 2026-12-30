"""Une los remolinos de cada día en trayectorias, con la regla del atlas META3.x: contornos que se superponen al menos 5 % de un día al siguiente,
tolerando hasta 4 días sin detección (Pegliasco et al. 2022).

    python seguir.py A|C [--fuente modelo|satelite] [--desde AAAA-MM-DD] [--hasta AAAA-MM-DD] [--min 2] [--entrada DIR] [--salida ARCHIVO.npz]

Guarda por observación: track, dia (desde 1950-01-01), lon, lat, amp (cm), radio y radio_v (km), vel (m/s), virtual (1: interpolada).
Las trayectorias de menos de --min días se descartan aquí."""
import argparse, datetime as D, logging, os, time
for k in ('OMP_NUM_THREADS', 'NUMBA_NUM_THREADS', 'OPENBLAS_NUM_THREADS'): os.environ.setdefault(k, '1')
import numpy as np
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def main():
    p = argparse.ArgumentParser(); p.add_argument('tipo', choices='AC'); p.add_argument('--desde'); p.add_argument('--hasta'); p.add_argument('--min', type=int, default=2); p.add_argument('--entrada'); p.add_argument('--salida'); p.add_argument('--fuente', choices=('modelo', 'satelite'), default='modelo')
    p.add_argument('--superposicion', type=float, default=.05); p.add_argument('--tolerancia', type=int, default=4); a = p.parse_args(); sat = a.fuente == 'satelite'; a.desde = a.desde or ('1993-01-01' if sat else '1958-01-01'); a.hasta = a.hasta or ('2026-05-15' if sat else '2023-12-31'); a.entrada = a.entrada or f'{RAIZ}/datos/remolinos{"_sat"*sat}'; logging.disable(logging.WARNING); t0 = time.time()
    from py_eddy_tracker.tracking import Correspondances
    from py_eddy_tracker.featured_tracking.area_tracker import AreaTracker
    class Liviana(Correspondances):
        """Para armar las trayectorias no hacen falta los contornos: sin ellos, 66 años ocupan veinte veces menos memoria."""
        solo = None
        def swap_dataset(s, dataset, *x, **k):
            if s.solo: k['include_vars'] = s.solo
            super().swap_dataset(dataset, *x, **k)
    d0, d1 = map(D.date.fromisoformat, (a.desde, a.hasta)); fs = [f'{a.entrada}/{a.tipo}/{d0+D.timedelta(days=k):%Y%m%d}.nc' for k in range((d1-d0).days+1)]; falta = [f for f in fs if not os.path.exists(f)]
    if falta: raise SystemExit(f'Faltan {len(falta)} días, el primero {falta[0]}')
    c = Liviana(datasets=fs, virtual=a.tolerancia, class_method=AreaTracker, class_kw=dict(cmin=a.superposicion)); c.track(); c.prepare_merging(); n = c.current_id; print(f'{len(fs)} días, {n} trayectorias, {time.time()-t0:.0f} s', flush=True)
    c.longer_than(a.min); c.solo = ['longitude', 'latitude', 'amplitude', 'effective_radius', 'speed_radius', 'speed_average', 'time']; e = c.merge(raw_data=False); e['virtual'][:] = e['time'] == 0; e.normalize_longitude(); e.filled_by_interpolation(e['virtual'] == 1)
    s = a.salida or f'{RAIZ}/datos/trayectorias{"_sat"*sat}_{a.tipo}.npz'; g = lambda k: np.asarray(e[k])
    np.savez_compressed(s, track=g('track').astype('i4'), dia=np.round(g('time')).astype('i4'), lon=((g('lon')+180) % 360-180).astype('f4'), lat=g('lat').astype('f4'), amp=(g('amplitude')*100).astype('f4'), radio=(g('radius_e')/1e3).astype('f4'), radio_v=(g('radius_s')/1e3).astype('f4'), vel=g('speed_average').astype('f4'), virtual=g('virtual').astype('i1'), total=n)
    import resource; print(f'memoria máxima {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e6:.1f} GB'); print(f'{a.tipo}: {len(np.unique(g("track")))} trayectorias de {a.min} días o más, {len(g("track"))} observaciones, {100*g("virtual").mean():.1f} % interpoladas; {time.time()-t0:.0f} s')
if __name__ == '__main__': main()
