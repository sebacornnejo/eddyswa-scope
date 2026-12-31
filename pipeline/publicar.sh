#!/usr/bin/env bash
# Publica app/ (la web ya compilada, con sus datos) en la rama gh-pages, como un único commit. Se corre a mano: esta plataforma no se actualiza sola.
set -Eeuo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; RAIZ="$(dirname "$AQUI")"
REPO="${REPO:-git@github.com:sebacornnejo/eddyswa-scope.git}"; WEB="${WEB:-https://sebacornnejo.github.io/eddyswa-scope}"; APP="$RAIZ/app"
export GIT_DIR="$RAIZ/.git-publicacion" GIT_WORK_TREE="$APP" TMPDIR="$RAIZ/trabajo/tmp"
export GIT_SSH_COMMAND="ssh -i $HOME/.ssh/eddyswa_scope -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=30 -o UserKnownHostsFile=$AQUI/github_host -o StrictHostKeyChecking=yes -o CheckHostIP=no"
export GIT_AUTHOR_NAME="sebacornnejo" GIT_AUTHOR_EMAIL="121766445+sebacornnejo@users.noreply.github.com"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
for f in index.html data/modelo.bin data/satelite.bin data/confluencia.json data/frentes.json img/portada.webp geo/mapa.json; do [[ -s "$APP/$f" ]] || { echo "Falta app/$f" >&2; exit 1; }; done
mkdir -p "$TMPDIR"; touch "$APP/.nojekyll"; rm -rf "$RAIZ/.git-publicacion"; git init -q; git add -A
COMMIT="$(git commit-tree "$(git write-tree)" -m "Publicación")"; git push -q -f "$REPO" "$COMMIT:refs/heads/gh-pages"
echo "subido: $(du -sh "$APP" | cut -f1)"
for i in $(seq 1 30); do
  curl -fsS -m 20 "$WEB/index.html?t=$RANDOM$i" 2>/dev/null | cmp -s - "$APP/index.html" && curl -fsS -m 60 "$WEB/data/modelo.bin?t=$RANDOM$i" 2>/dev/null | cmp -s - "$APP/data/modelo.bin" && { echo "en línea: $WEB/"; exit 0; }
  sleep 20
done
echo "Subido, pero la web todavía no muestra esta versión" >&2; exit 1
