#!/usr/bin/env bash
set -u

if [[ $# -eq 0 ]]; then
    set -- git node npm docker curl
fi

resultado=0
for ferramenta in "$@"; do
    if command -v -- "$ferramenta" > /dev/null; then
        echo "[OK] $ferramenta"
    else
        echo "[FALTA] $ferramenta"
        resultado=1
    fi
done

exit "$resultado"
