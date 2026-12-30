"""Une las trayectorias que el seguimiento cortó y anota de quién se desprende cada remolino.

    python coser.py A|C [--fuente modelo|satelite] [--entrada ARCHIVO.npz] [--salida ARCHIVO.npz]

El contorno de un remolino grande a veces se reduce por un día a un anillo chico (al tocarse con otro, por ejemplo). El seguimiento pasa a ese anillo y,
cuando el contorno grande reaparece, lo toma por uno nuevo. Para cada recién nacido V se busca, en los 4 días previos, con quién estaba en contacto:
otro del mismo giro cuyo contorno contiene su centro, o al revés.
  1. Contacto con uno que ya terminó y al que se parece: V es su continuación. Si hay varios, el que más vivió. Cada uno se continúa una sola vez.
  2. Contacto con P, que sigue vivo, pero P quedó reducido a menos de la mitad de la amplitud que traía y V se parece más a lo que P era:
     V es la continuación y lo que queda de P es un pedazo.
  3. Contacto con otro, pero no es su continuación: V se desprendió de él.
  4. Sin contacto: V nació solo.
«Se parece» quiere decir dos cosas a la vez: aparece a menos de un radio de donde estaba en los 5 días previos al corte, y su amplitud es entre 0,4 y 2,5
veces la que traía (mediana de los 10 días previos) o la última que tuvo, si se venía apagando con el mismo tamaño.
Salida: como la de seguir.py, con track = remolino ya unido, más origen (por remolino: de cuál se desprendió, o -1) y tramos (cuántas trayectorias lo forman)."""
import argparse, datetime as D, os, time
for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS'): os.environ.setdefault(k, '1')
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from matplotlib.path import Path
import nacer
ATRAS = 4; REGION = (0., -28.)                    # solo se revisan los nacidos al oeste de 0° y al sur de 28°S: los de la Confluencia no llegan más allá
S = None

def contactos(tramo):
    """[(v, terminados [(t, distancia)], vivos [(p, distancia)])] de los nacidos en esos días."""
    s = S; mem = {}; sal = []
    def dia(d):
        if d not in mem:
            f = f'{s.dir}/{nacer.D0+D.timedelta(days=int(d)):%Y%m%d}.nc'
            if not os.path.exists(f): mem[d] = None
            else:
                lo, la, cx, cy = nacer.contornos(f); k = s.del_dia(d); k = k[s.q['virtual'][k] == 0]; quien = np.full(len(lo), -1)
                if len(k): r = np.abs(lo[None]-s.q['lon'][k][:, None])+np.abs(la[None]-s.q['lat'][k][:, None]); i = r.argmin(1); ok = r[np.arange(len(k)), i] < 2e-3; quien[i[ok]] = s.q['track'][k[ok]]
                mem[d] = lo, la, cx, cy, quien
            for e in [e for e in mem if e < d-ATRAS-1]: del mem[e]
        return mem[d]
    for d, vs in tramo:
        hoy = dia(d)
        for v in vs:
            i = np.where(hoy[4] == v)[0]
            if not len(i): continue
            i = i[0]; x, y = hoy[0][i], hoy[1][i]; mio = Path(np.c_[hoy[2][i], hoy[3][i]]); term, viv = {}, {}
            for a in range(1, ATRAS+1):
                q = dia(d-a) if d-a >= s.dias[0] else None
                if q is None: break
                r = 111.2*np.hypot((q[0]-x)*np.cos(np.radians(y)), q[1]-y)
                for j in np.where((r < 400) & (q[4] >= 0))[0]:
                    t = int(q[4][j])
                    if t in term or t in viv: continue
                    if mio.contains_point((q[0][j], q[1][j])) or Path(np.c_[q[2][j], q[3][j]]).contains_point((x, y)): (term if s.d1[t] < d else viv)[t] = float(r[j])
            sal.append((int(v), sorted(term.items()), sorted(viv.items(), key=lambda z: z[1])))
    return sal

def unir(s, con):
    """Recorre los nacimientos en orden y arma los remolinos: lista de tramos (trayectoria, desde, hasta) y origen de cada uno."""
    N = len(s.n); ent = []; ori = []; cola = np.full(N, -1); heredado = set(); amp = s.q['amp']; cuenta = dict(continua=0, releva=0, desprende=0)
    def nuevo(tr, o): ent.append([tr]); ori.append(o); cola[tr[0]] = len(ent)-1
    q = s.q; med = np.median
    def parecido(t, k, v):
        """¿V continúa a t, cortado en su día k? Compara posición y amplitud de los días previos con los primeros 4 de V."""
        i, j = s.i[t], s.i[v]; w = slice(j, j+min(4, s.n[v])); a = slice(i+max(0, k-10), i+k); u = slice(i+max(0, k-5), i+k); r = max(med(q['radio'][a]), med(q['radio'][w])); y = med(q['lat'][w])
        km = 111.2*np.hypot((med(q['lon'][u])-med(q['lon'][w]))*np.cos(np.radians(y)), med(q['lat'][u])-y); m = med(amp[w]); fin = amp[i+k-1]; rf = q['radio'][i+k-1]
        igual = .4 <= m/max(med(amp[a]), .1) <= 2.5; ultima = .4 <= m/max(fin, .1) <= 2.5 and .5 <= med(q['radio'][w])/max(rf, 1) <= 2
        return km <= r and (igual or ultima)
    for v in np.argsort(s.d0, kind='stable'):
        v = int(v); term, viv = con.get(v, ([], [])); d = int(s.d0[v]); todo = (v, 0, int(s.n[v])); juntos = sorted(term+viv, key=lambda z: z[1]) if term or viv else []; term = [t for t, _ in term if t not in heredado and parecido(t, int(s.n[t]), v)]
        if term:
            t = max(term, key=lambda t: s.n[t]); heredado.add(t); e = cola[t]; ent[e].append(todo); cola[v] = e; cuenta['continua'] += 1; continue
        if juntos and not (viv and juntos[0][0] == viv[0][0]): nuevo(todo, int(cola[juntos[0][0]])); cuenta['desprende'] += 1; continue
        if viv:
            p = viv[0][0]; e = cola[p]; k = d-int(s.d0[p]); a = amp[s.i[p]:s.i[p]+s.n[p]]; antes = np.max(a[max(0, k-10):k]); queda = np.median(a[k:k+4]); mia = np.median(amp[s.i[v]:s.i[v]+min(4, s.n[v])]); u = ent[e][-1]
            if queda < .5*antes and abs(mia-antes) < abs(queda-antes) and mia > 2*queda and parecido(p, k, v) and u[0] == p and u[1] < k < u[2]:
                ent[e][-1] = (p, u[1], k); ent[e].append(todo); cola[v] = e; nuevo((p, k, u[2]), e); cuenta['releva'] += 1; continue
            nuevo(todo, int(e)); cuenta['desprende'] += 1; continue
        nuevo(todo, -1)
    return ent, ori, cuenta

def main():
    global S
    p = argparse.ArgumentParser(); p.add_argument('tipo', choices='AC'); p.add_argument('--fuente', choices=('modelo', 'satelite'), default='modelo'); p.add_argument('--entrada'); p.add_argument('--salida'); p.add_argument('--procesos', type=int, default=6); a = p.parse_args(); t0 = time.time()
    s = S = nacer.Serie(a.fuente, a.tipo, carpeta=a.entrada); c = np.where((s.d0 > s.dias[0]) & (s.lon0 < REGION[0]) & (s.lat0 < REGION[1]))[0]; c = c[np.argsort(s.d0[c], kind='stable')]
    dias, i = np.unique(s.d0[c], return_index=True); por = list(zip(dias.tolist(), np.split(c, i[1:]))); T = 60
    with ProcessPoolExecutor(a.procesos) as ex: con = {v: (t, w) for r in ex.map(contactos, [por[k:k+T] for k in range(0, len(por), T)]) for v, t, w in r}
    ent, ori, cuenta = unir(s, con); campos = ('dia', 'lon', 'lat', 'amp', 'radio', 'radio_v', 'vel', 'virtual'); sal = {k: [] for k in ('track',)+campos}
    for e, tr in enumerate(ent):
        j = np.concatenate([np.arange(s.i[t]+x, s.i[t]+y) for t, x, y in tr]); dia = s.q['dia'][j]; todos = np.arange(dia[0], dia[-1]+1); assert (np.diff(dia) > 0).all()
        for k in campos[1:]: sal[k].append(np.interp(todos, dia, s.q[k][j]).astype('f4') if len(todos) > len(dia) else s.q[k][j].astype('f4'))
        if len(todos) > len(dia): sal['virtual'][-1][~np.isin(todos, dia)] = 1
        sal['dia'].append(todos); sal['track'].append(np.full(len(todos), e, 'i4'))
    sal = {k: np.concatenate(v) for k, v in sal.items()}; f = a.salida or f'{nacer.RAIZ}/datos/remolinos_{a.fuente}_{a.tipo}.npz'
    np.savez_compressed(f, origen=np.array(ori, 'i4'), tramos=np.array([len(t) for t in ent], 'i2'), **{k: v.astype('i4' if k in ('dia', 'track') else 'i1' if k == 'virtual' else 'f4') for k, v in sal.items()})
    print(f'{a.tipo}: {len(s.n)} trayectorias, {len(c)} revisadas -> {len(ent)} remolinos; {cuenta}; {time.time()-t0:.0f} s')
if __name__ == '__main__': main()
