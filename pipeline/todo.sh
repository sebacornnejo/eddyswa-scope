#!/usr/bin/env bash
# De los remolinos detectados cada día a los archivos de la web. Espera a que termine la detección de esa fuente.
#     pipeline/todo.sh modelo|satelite
set -Eeuo pipefail; cd "$(dirname "${BASH_SOURCE[0]}")/.."; export HDF5_USE_FILE_LOCKING=FALSE PYTHONDONTWRITEBYTECODE=1 TMPDIR="$PWD/trabajo/tmp"; PY="entorno/bin/python -W ignore"
F="$1"; case "$F" in modelo) L=trabajo/detectar.log; T=trayectorias;; satelite) L=trabajo/detectar_sat.log; T=trayectorias_sat;; *) exit 2;; esac
until grep -q '^FIN' "$L"; do sleep 60; done; echo "$(date '+%d/%m %H:%M') detección completa"
for q in A C; do $PY pipeline/seguir.py $q --fuente "$F" & done; wait
for q in A C; do [[ -s "datos/${T}_$q.npz" ]] || { echo "falló el seguimiento de $q"; exit 1; }; done
for q in A C; do $PY pipeline/coser.py $q --fuente "$F" & done; wait
$PY pipeline/frentes.py; $PY pipeline/exportar.py "$F"; $PY pipeline/confluencia.py; echo "LISTO $(date '+%d/%m %H:%M')"
