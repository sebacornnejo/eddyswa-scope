"""Tierra y profundidad para el mapa: web/public/geo/mapa.json, a partir de Natural Earth (dominio público).

Cada capa es una lista de anillos; cada anillo, enteros [lon0, lat0, dlon, dlat, ...] en centésimas de grado."""
import json, os, sys
import cartopy.io.shapereader as sr
from shapely.geometry import box
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); NE = f'{RAIZ}/almacen/ne'
CAPAS = dict(tierra=('ne_50m_land', .04, .05), d1000=('ne_10m_bathymetry_J_1000', .06, .15), d3000=('ne_10m_bathymetry_H_3000', .08, .4), d5000=('ne_10m_bathymetry_F_5000', .08, .4))
def anillos(g):
    for p in getattr(g, 'geoms', [g]):
        if p.geom_type == 'Polygon':
            yield p.exterior.coords
            for q in p.interiors: yield q.coords
        elif p.geom_type.startswith('Multi') or p.geom_type == 'GeometryCollection': yield from anillos(p)
def main():
    sal = {}
    for k, (n, tol, amin) in CAPAS.items():
        caja = box(-110, -84, 55, 25) if k == 'tierra' else box(-85, -75, 40, 5); q = []
        for g in sr.Reader(f'{NE}/{n}.shp').geometries():
            if not g.intersects(caja): continue
            g = g.buffer(0).intersection(caja).simplify(tol)
            for c in anillos(g):
                p = [(round(x*100), round(y*100)) for x, y, *_ in c]; p = [a for i, a in enumerate(p) if i == 0 or a != p[i-1]]
                area = abs(sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(p, p[1:])))/2e4
                if len(p) > 3 and area > amin: q.append([v for i, a in enumerate(p) for v in ((a[0], a[1]) if i == 0 else (a[0]-p[i-1][0], a[1]-p[i-1][1]))])
        sal[k] = q; print(k, len(q), 'anillos', sum(map(len, q))//2, 'puntos')
    f = f'{RAIZ}/web/public/geo/mapa.json'; json.dump(sal, open(f, 'w'), separators=(',', ':')); print(os.path.getsize(f)//1000, 'KB'); os.system(f'gzip -9c {f} | wc -c')
main()
