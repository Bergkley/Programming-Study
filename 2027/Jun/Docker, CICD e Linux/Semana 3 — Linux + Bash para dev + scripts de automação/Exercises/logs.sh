#!/usr/bin/env bash
set -u

if [[ $# -lt 1 || $# -gt 2 ]]; then
    echo "Uso: bash logs.sh arquivo.log [texto]" >&2
    exit 2
fi

arquivo=$1
texto=${2:-ERRO}

if [[ ! -f "$arquivo" || ! -r "$arquivo" ]]; then
    echo "Confira o caminho e a permissão de leitura de $arquivo" >&2
    exit 2
fi

grep -inF -- "$texto" "$arquivo"
resultado=$?

if [[ $resultado -eq 1 ]]; then
    echo "Nenhuma linha contém '$texto'."
fi

exit "$resultado"
