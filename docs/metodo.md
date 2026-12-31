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

## La zona de la Confluencia

Es donde chocan el Frente Subtropical y el Frente Subantártico (STF y SAF en Artana et al. 2019), y sale de los datos (`frentes.py`):

1. Nivel del mar promedio de cada mes, sin el promedio regional de ese mes. Así se quitan el ascenso global y la expansión de verano.
2. Cada frente es la línea abierta más larga del nivel donde el gradiente medio es máximo (como en Artana et al. 2018, con los niveles propios de cada fuente). Modelo: −17 cm el Subantártico y +8 cm el Subtropical. Satélite: −25 y +18 cm. Los contornos cerrados son remolinos y no cuentan.
3. La zona es donde los dos frentes están a menos de 150 km (dos radios de remolino) al menos 1 de cada 4 meses.
4. Límites: la isobata de 1000 m por el oeste y 50°O por el este, donde los frentes observados ya se abrieron.
5. El talud (hasta 3000 m) queda afuera al sur del punto donde el Frente Subantártico medio lo deja: ahí solo está la corriente de Malvinas.

| | Modelo | Satélite |
| --- | --- | --- |
| Latitudes | 38,0 a 44,4°S | 37,4 a 44,0°S |
| Longitudes | 50,0 a 55,6°O | 50,4 a 55,3°O |
| Área | 273 mil km² | 215 mil km² |
| Malvinas deja el talud | 39,9°S | 39,3°S |
| Donde los frentes están juntos más veces | 40,0°S 53,4°O | 39,4°S 53,4°O |

El último punto coincide con el que Saraceno et al. (2004) encontraron con temperatura satelital: un frente único que gira en torno a 39,5°S 53,5°O.

La zona es fija para que los años se puedan comparar. Cada fuente tiene la suya porque los frentes del modelo no están en el mismo lugar que los observados.

Sensibilidad. Los números dependen de cómo se define la zona, así que importan más los cambios entre años y la comparación entre fuentes que el valor exacto:

| | Modelo 1958–1966: por año, salen | Satélite 1993–2002: por año, salen |
| --- | --- | --- |
| La elegida (25 % de los meses, hasta 50°O) | 17,4 y 3,8 (22 %) | 11,0 y 2,7 (25 %) |
| 15 % de los meses | 22,5 y 3,0 (13 %) | 16,5 y 2,0 (12 %) |
| 35 % | 13,2 y 2,7 (20 %) | 6,6 y 1,5 (23 %) |
| 50 % | 8,3 y 2,1 (25 %) | 3,4 y 0,8 (24 %) |
| Hasta 52°O | 12,2 y 3,8 (31 %) | 7,7 y 2,1 (27 %) |

El límite de fondo para salir (1000, 3000 o 4000 m) no cambia nada.

## Origen en la Confluencia

1. La primera detección cae en la zona.
2. No estaba ya el primer día de la serie.
3. Dura al menos 28 días.
4. No se desprendió de un remolino que venía de otra parte.
5. No puede ser uno de afuera que se dejó de ver: se descarta si en los 10 días previos se perdió cerca otro del mismo giro que venía de afuera, con radio entre 0,5 y 2 veces y amplitud entre 0,4 y 2,5 veces la suya. «Cerca» es a menos de un radio más 5 km por día.

## Salir mar afuera

Sale el primer día desde el que pasa 7 días seguidos:

- entero fuera de la zona: su centro está a un radio o más del borde;
- sobre más de 3000 m de fondo;
- más lejos del talud que donde se formó. Los que se van contra el talud no exportan agua.

El mapa y los anillos muestran solo estos. Los números de arriba cuentan a todos los que tienen origen en la Confluencia.

| Duran 28 días o más | Modelo 1958–2023 | Satélite 1993–2026 |
| --- | --- | --- |
| Con origen en la Confluencia | 1088 (16,5 por año) | 417 (12,5 por año) |
| Salen mar afuera | 191 (2,9 por año) | 107 (3,2 por año) |
| Distancia a la que llegan, mediana | 309 km | 295 km |

En las dos fuentes los anticiclónicos salen sobre todo hacia el sur del Frente Subantártico y los ciclónicos hacia el norte del Frente Subtropical: agua subtropical hacia el sur y subantártica hacia el norte.

## Lo que se muestra

- Posición: suavizada con una gaussiana de 3 días que pesa cada día por el área del remolino.
- Amplitud: altura del centro respecto del contorno exterior. Radio: el del círculo de igual área que ese contorno. Giro: velocidad media sobre el contorno más rápido.
- Camino recorrido: suma de tramos de 5 días.
- Retiene agua: velocidad de giro sobre velocidad de avance; por encima de 1 el remolino arrastra el agua que encierra (Chelton et al. 2011).
- Frentes: con el nivel del mar promedio de cada año completo, y solo el tramo que choca. El Subantártico, desde los 40,5°S: más al sur, ese contorno sobre el talud es la corriente de Malvinas. El Subtropical, desde los 36°S. Los dos, hasta 48°O o 45°S.
- Latitud de la Confluencia: sobre la isobata de 1000 m, donde el nivel del mar cruza el valor intermedio entre 34,5-36,5°S y 42,5-44,5°S de ese día.
- Tendencias: Theil-Sen con prueba de Mann-Kendall. No se incluye el último año, porque a los formados al final no les dio tiempo de cumplir la duración mínima.

## Referencias

Artana et al. 2018, JGR Oceans 123 · Artana et al. 2019, JGR Oceans 124 · Chelton et al. 2011, Prog. Oceanogr. 91 · Kiss et al. 2020, GMD 13 · Lentini et al. 2006, JGR Oceans 111 · Mason et al. 2014, J. Atmos. Ocean. Technol. 31 · Mason et al. 2017, JGR Oceans 122 · Pegliasco et al. 2022, ESSD 14 · Pilo et al. 2015, Ocean Sci. 11 · Saraceno et al. 2004, JGR Oceans 109
