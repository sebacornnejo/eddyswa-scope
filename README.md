# eddySWA Scope

[Español](#español) · [English](#english)

## Español

Remolinos con origen en la Confluencia Brasil-Malvinas que salen mar afuera, uno por uno, durante más de 60 años: **https://sebacornnejo.github.io/eddyswa-scope/**

Hermana de [dySWA Scope](https://sebacornnejo.github.io/dyswa-scope/) y [driftSWA Scope](https://sebacornnejo.github.io/driftswa-scope/). Es histórica: no se actualiza todos los días.

- **Mapa redondo** con las trayectorias de tres años (o de uno a cinco) y los frentes que chocan, y un anillo por año donde cada arco es la historia de vida de un remolino.
- **Todos, anticiclónicos o ciclónicos**, por duración y por recorrido.
- **Ficha de cada remolino:** dónde se formó, cuánto duró, hasta dónde llegó y si retiene su agua.
- **Historia:** cómo cambian con los años cuántos se forman, cuántos salen, hasta dónde llegan y la latitud donde la corriente de Brasil deja el talud.
- **Dos fuentes separadas:** modelo ACCESS-OM2-01 (1958–2023) y altimetría satelital (1993–2026).

El modelo es un hindcast sin observaciones del océano: sus remolinos no son los que hubo en cada fecha. Sirven sus estadísticas: en las dos fuentes salen unos 3 por año y llegan a unos 300 km, aunque el modelo forma más (16,5 contra 12,5 por año).

### Cómo está organizado

```
pipeline/  descarga, detección, seguimiento y selección (Python)
web/       aplicación estática (TypeScript, Vite, Canvas), en GitHub Pages
pruebas/   verificación de la selección y recorrido de la web
docs/      método con sus criterios y referencias
```

### Rehacer los datos

```bash
python pipeline/bajar.py                      # nivel del mar del modelo, 42 GB
python pipeline/bajar_satelite.py             # altimetría, 5 GB (requiere cuenta de Copernicus Marine)
python pipeline/isobata.py GEBCO.nc           # isobata de 1000 m y fondo, con un recorte de GEBCO
python pipeline/resumir.py                    # nivel del mar mensual del modelo
python pipeline/frentes.py                    # los dos frentes y la zona de la Confluencia
pipeline/detectar_todo.sh modelo              # remolinos de cada día
pipeline/detectar_todo.sh satelite
pipeline/todo.sh modelo; pipeline/todo.sh satelite   # trayectorias y archivos de la web
```

Necesita Python 3.10 con `pyeddytracker`, `matplotlib<3.8` y `netCDF4`.

### Web

```bash
cd web && npm ci
npm run dev      # interfaz
npm test         # pruebas
npm run build    # compila en web/dist
```

### Créditos

ACCESS-OM2-01: [COSIMA](https://cosima.org.au/) y NCI Australia, [Kiss et al. 2020](https://doi.org/10.5194/gmd-13-401-2020), licencia CC BY-NC-ND 4.0. Altimetría: [Copernicus Marine Service](https://doi.org/10.48670/moi-00148). Detección: [py-eddy-tracker](https://github.com/AntSimi/py-eddy-tracker). Batimetría: GEBCO. Costa: Natural Earth.

El repositorio no incluye los campos del modelo ni los del satélite.

### Agradecimientos

A COSIMA y NCI Australia, por dejar abiertos 66 años de su modelo:

> The authors thank the Consortium for Ocean-Sea Ice Modelling in Australia (COSIMA; [www.cosima.org.au](https://www.cosima.org.au)) for making the ACCESS-OM2 suite of models available at [github.com/COSIMA/access-om2](https://github.com/COSIMA/access-om2). Model runs were undertaken with the assistance of resources from the National Computational Infrastructure (NCI), which is supported by the Australian Government.

A Copernicus Marine, a quienes desarrollan py-eddy-tracker, y a [VisQuill](https://visquill.com/gallery/atlantic-hurricanes), cuya galería de huracanes inspiró el mapa redondo con anillos.

## English

Eddies formed in the Brazil-Malvinas Confluence and exported offshore, one by one, over more than 60 years: **https://sebacornnejo.github.io/eddyswa-scope/**

Sister site of [dySWA Scope](https://sebacornnejo.github.io/dyswa-scope/) and [driftSWA Scope](https://sebacornnejo.github.io/driftswa-scope/). It is historical and is not updated daily.

- **Round map** with the tracks of three years (or one to five) and the colliding fronts, and one ring per year where each arc is the lifetime of an eddy.
- **All, anticyclonic or cyclonic**, by lifetime and by journey.
- **A card for each eddy:** where it formed, how long it lasted, how far it got and whether it holds its water.
- **History:** how the number formed, the number exported, the distance they reach and the latitude where the Brazil Current leaves the slope change over the years.
- **Two separate sources:** the ACCESS-OM2-01 model (1958–2023) and satellite altimetry (1993–2026).

The model is a hindcast without ocean observations, so its eddies are not the ones that existed on each date. Its statistics are what matters: in both sources about 3 eddies per year are exported, reaching about 300 km, although the model forms more (16.5 against 12.5 per year).

### How it is organised

```
pipeline/  download, detection, tracking and selection (Python)
web/       static app (TypeScript, Vite, Canvas), on GitHub Pages
pruebas/   checks of the selection and a walkthrough of the site
docs/      method, criteria and references (in Spanish)
```

The commands to rebuild the data and the site are the same as above.

### Credits

ACCESS-OM2-01: [COSIMA](https://cosima.org.au/) and NCI Australia, [Kiss et al. 2020](https://doi.org/10.5194/gmd-13-401-2020), licence CC BY-NC-ND 4.0. Altimetry: [Copernicus Marine Service](https://doi.org/10.48670/moi-00148). Detection: [py-eddy-tracker](https://github.com/AntSimi/py-eddy-tracker). Bathymetry: GEBCO. Coastline: Natural Earth.

The repository does not include the model or satellite fields.

### Acknowledgements

To COSIMA and NCI Australia, for keeping 66 years of their model open:

> The authors thank the Consortium for Ocean-Sea Ice Modelling in Australia (COSIMA; [www.cosima.org.au](https://www.cosima.org.au)) for making the ACCESS-OM2 suite of models available at [github.com/COSIMA/access-om2](https://github.com/COSIMA/access-om2). Model runs were undertaken with the assistance of resources from the National Computational Infrastructure (NCI), which is supported by the Australian Government.

To Copernicus Marine, to the developers of py-eddy-tracker, and to [VisQuill](https://visquill.com/gallery/atlantic-hurricanes), whose hurricane gallery inspired the round map with rings.
