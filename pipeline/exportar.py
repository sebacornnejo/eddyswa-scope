"""Escribe para la web los remolinos nacidos en la Confluencia: web/public/data/{fuente}.bin (gzip).

    python exportar.py modelo|satelite [--min 28] [--prueba ARCHIVO_A ARCHIVO_C]

Formato, todo little-endian, descomprimido:
  uint32 largo del encabezado; encabezado JSON (rellenado con espacios hasta múltiplo de 4); y las columnas, en este orden:
  por remolino:  dia0 int32 (días desde 1950-01-01) · n uint16 · sale uint16 (días hasta salir de la zona, 65535 si no sale) · tipo uint8 (0 anticiclónico,
                 1 ciclónico) · marcas uint8 (1: se desprendió de otro de la zona, 2: seguía vivo al terminar la serie)
  por día:       lon int16, lat int16 (centésimas de grado, diferencia con el día anterior; el primero de cada remolino es absoluto)
                 amp uint16 (mm) · radio uint8 (2 km) · vel uint8 (cm/s)
Los remolinos van por fecha de nacimiento."""
import argparse, datetime as D, gzip, json, os
import numpy as np
from matplotlib.path import Path
from scipy.ndimage import gaussian_filter1d
import nacer
RAIZ, D0 = nacer.RAIZ, nacer.D0
SUAVE = 3.                                         # días: el centro detectado salta de un día al otro; se suaviza con una gaussiana de esta sigma
SOSTENIDO = 7                                       # días seguidos fuera de la zona para decir que salió

def salida(fuera):
    """Primer día desde el que está SOSTENIDO días seguidos fuera (o hasta el final de su vida, si termina fuera antes de cumplirlos)."""
    c = 0
    for k, f in enumerate(fuera):
        c = c+1 if f else 0
        if c == SOSTENIDO: return k-SOSTENIDO+1
    return 65535

def main():
    p = argparse.ArgumentParser(); p.add_argument('fuente', choices=('modelo', 'satelite')); p.add_argument('--min', type=int, default=28); p.add_argument('--prueba', nargs=2); p.add_argument('--salida'); a = p.parse_args()
    filas = []; inf = {}; z = nacer.zona(); P = Path(z)
    for tipo, q in enumerate('AC'):
        s = nacer.Serie(a.fuente, q, carpeta=a.prueba[tipo] if a.prueba else f'{RAIZ}/datos/remolinos_{a.fuente}_{q}.npz'); c, inf[q] = nacer.elegir(s, a.min); fin = int(s.dias[-1]); ini = int(s.dias[0])
        for t in c:
            k = slice(s.i[t], s.i[t]+s.n[t]); v = {x: s.q[x][k] for x in ('lon', 'lat', 'amp', 'radio', 'vel', 'dia')}; assert (np.diff(v['dia']) == 1).all()
            # cada día pesa según el área: cuando el contorno se reduce a un anillo chico, su centro no representa al remolino
            w = v['radio'].astype('f8')**2; g = lambda y: gaussian_filter1d(y, SUAVE, mode='nearest')
            for x in ('lon', 'lat'): v[x] = g(v[x]*w)/g(w)
            filas.append((int(s.d0[t]), tipo, float(s.lon0[t]), v, salida(~P.contains_points(np.c_[v['lon'], v['lat']])), (s.q['origen'][t] >= 0)*1+(s.d1[t] >= fin-4)*2))
    filas.sort(key=lambda f: f[:3]); n = np.array([len(f[3]['lon']) for f in filas]); assert n.max() < 65535
    def dif(x):
        x = [np.round(f[3][x]*100).astype('i4') for f in filas]; return np.concatenate([np.r_[v[0], np.diff(v)] for v in x])
    junta = lambda x, e, tope: np.clip(np.round(np.concatenate([f[3][x] for f in filas])*e), 0, tope)
    lon, lat = dif('lon'), dif('lat'); assert max(abs(lon).max(), abs(lat).max()) < 32768
    cols = [np.array([f[0] for f in filas], '<i4'), n.astype('<u2'), np.array([f[4] for f in filas], '<u2'), lon.astype('<i2'), lat.astype('<i2'), junta('amp', 10, 65535).astype('<u2'), np.array([f[1] for f in filas], 'u1'), np.array([f[5] for f in filas], 'u1'), junta('radio', .5, 255).astype('u1'), junta('vel', 100, 255).astype('u1')]
    fecha = lambda d: (D0+D.timedelta(days=int(d))).isoformat()
    h = json.dumps(dict(v=1, id=a.fuente, desde=fecha(ini), hasta=fecha(fin), remolinos=len(filas), puntos=int(n.sum()), minimo=a.min, zona=[[round(float(x), 2), round(float(y), 2)] for x, y in z]), separators=(',', ':')).encode(); h += b' '*(-len(h) % 4)
    b = len(h).to_bytes(4, 'little')+h+b''.join(c.tobytes() for c in cols); f = a.salida or f'{RAIZ}/web/public/data/{a.fuente}.bin'; os.makedirs(os.path.dirname(f), exist_ok=True)
    with open(f+'.tmp', 'wb') as w: w.write(gzip.compress(b, 9, mtime=0))
    os.replace(f+'.tmp', f); print(f'{len(filas)} remolinos, {n.sum()} días; {len(b)/1e6:.2f} MB, comprimido {os.path.getsize(f)/1e6:.2f} MB'); print(inf)
if __name__ == '__main__': main()
