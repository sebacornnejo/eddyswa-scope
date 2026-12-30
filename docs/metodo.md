# Método

## Datos

| | Modelo | Satélite |
| --- | --- | --- |
| Fuente | ACCESS-OM2-01, corrida interanual ciclo 4 (JRA55-do 1.4 hasta 2018 y 1.5 desde 2019) | DUACS L4 reprocesado, `cmems_obs-sl_glo_phy-ssh_my_allsat-l4-duacs-0.125deg_P1D` |
| Período | 1958-01-01 a 2023-12-31, 24.106 días | 1993-01-01 a 2026-05-15, 12.188 días |
| Variable | `sea_level`, promedio diario | `adt`, diario |
| Resolución | 0,1°; se promedia a 0,125° conservando el área | 0,125° |
| Región | 72°O-30°E, 65-10°S | igual |

El modelo corre libre: no incorpora observaciones del océano. Sus remolinos no son los que hubo en cada fecha. Lo comparable con la realidad son las estadísticas.

## Detección

[py-eddy-tracker](https://github.com/AntSimi/py-eddy-tracker) 3.6 con el criterio del atlas META3.x (Pegliasco et al. 2022): se quita la escala mayor de 700 km con un filtro de Bessel de orden 1, contornos cada 2 mm, error de forma hasta 70 %, entre 9 y 4000 píxeles, dos escalones como mínimo. Se busca entre 70°O-20°E y 60-18°S.

El filtro está reescrito con Fourier por filas (`detectar.suavizar`). Da los mismos remolinos que el original: igual cantidad, posición, amplitud, radio y área.

La grilla de 0,125° encuentra el 99 % de los remolinos de más de 2 cm que aparecen a 0,1°, con contornos superpuestos en 98 %.

## Seguimiento

Dos detecciones de días seguidos son el mismo remolino si sus contornos se superponen al menos 5 %. Se toleran hasta 4 días sin detección.

Después, `coser.py` une trayectorias que quedaron cortadas porque el contorno se redujo por uno o más días a un anillo chico. Solo une si hay contacto entre los contornos, si la posición está a menos de un radio y si la amplitud es entre 0,4 y 2,5 veces la que traía. También anota de qué remolino se desprendió cada uno.

## Nacer en la Confluencia

1. La primera detección cae en la zona: entre la isobata de 1000 m (GEBCO 2026, suavizada) y 46°O, de 36 a 45°S. Ahí está el máximo de energía de remolinos, tanto en el modelo como en el satélite.
2. No estaba ya el primer día de la serie.
3. Vive al menos 28 días.
4. No se desprendió de un remolino que venía de afuera.
5. No puede ser uno de afuera que se dejó de ver: se descarta si en los 10 días previos se perdió cerca otro del mismo giro que venía de afuera, con radio entre 0,5 y 2 veces y amplitud entre 0,4 y 2,5 veces la suya. «Cerca» es a menos de un radio más 5 km por día.

Sale de la zona cuando pasa 7 días seguidos fuera.

## Lo que se muestra

- Posición: suavizada con una gaussiana de 3 días que pesa cada día por el área del remolino.
- Amplitud: altura del centro respecto del contorno exterior. Radio: el del círculo de igual área que ese contorno. Giro: velocidad media sobre el contorno más rápido.
- Camino recorrido: suma de tramos de 5 días.
- Retiene agua: velocidad de giro sobre velocidad de avance; por encima de 1 el remolino arrastra el agua que encierra (Chelton et al. 2011).
- Latitud de la Confluencia: sobre la isobata de 1000 m, donde el nivel del mar cruza el valor intermedio entre 34,5-36,5°S y 42,5-44,5°S de ese día.
- Tendencias: Theil-Sen con prueba de Mann-Kendall. No se incluye el último año, porque a los nacidos al final no les dio tiempo de cumplir la vida mínima.

## Referencias

Chelton et al. 2011, Prog. Oceanogr. 91 · Kiss et al. 2020, GMD 13 · Lentini et al. 2006, JGR Oceans 111 · Mason et al. 2014, J. Atmos. Ocean. Technol. 31 · Mason et al. 2017, JGR Oceans 122 · Pegliasco et al. 2022, ESSD 14 · Pilo et al. 2015, Ocean Sci. 11
