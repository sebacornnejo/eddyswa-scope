#!/usr/bin/env bash
# Detecta los meses a medida que llegan, hasta completar la fuente. Se puede cortar y volver a lanzar.
#     pipeline/detectar_todo.sh modelo|satelite [procesos]
cd "$(dirname "${BASH_SOURCE[0]}")/.."; export HDF5_USE_FILE_LOCKING=FALSE PYTHONDONTWRITEBYTECODE=1 TMPDIR="$PWD/trabajo/tmp"
case "$1" in modelo) c=remolinos; dias=24106;; satelite) c=remolinos_sat; dias=12188;; *) echo "modelo o satelite"; exit 2;; esac
exec 9>"trabajo/.detectar_$1"; flock -n 9 || { echo "Ya hay una detección en marcha"; exit 1; }
while :; do
  entorno/bin/python -W ignore pipeline/detectar.py --fuente "$1" --desde 1958 --hasta 2026 --procesos "${2:-10}"
  [[ $(ls datos/$c/A | grep -c '\.nc$') == "$dias" && $(ls datos/$c/C | grep -c '\.nc$') == "$dias" ]] && { echo "FIN $(date '+%d/%m %H:%M')"; break; }
  sleep 120
done
