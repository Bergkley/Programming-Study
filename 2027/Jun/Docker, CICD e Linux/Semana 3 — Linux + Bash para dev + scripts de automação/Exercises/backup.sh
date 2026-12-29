#!/usr/bin/env bash
set -eu

if [[ $# -ne 1 || ! -d "$1" ]]; then
    echo "Uso: bash backup.sh caminho-da-pasta" >&2
    exit 2
fi

pasta=$(cd -P -- "$1" && pwd)
if [[ $pasta == / ]]; then
    echo "Escolha uma pasta de projeto." >&2
    exit 2
fi

nome=$(basename -- "$pasta")
destino=$(dirname -- "$pasta")
data=$(date +%Y-%m-%d_%H-%M-%S)
arquivo=$(mktemp --suffix=.tar.gz "$destino/$nome-$data-XXXXXX")

trap 'rm -f -- "$arquivo"' EXIT
tar -czf "$arquivo" -C "$destino" -- "$nome"
trap - EXIT

echo "Backup criado em $arquivo"
