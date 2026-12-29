#!/usr/bin/env bash
set -eu

url=${1:-http://localhost:3000/health}

if ! codigo=$(curl -sS --max-time 5 -o /dev/null -w '%{http_code}' -- "$url"); then
    echo "Falha ao acessar $url" >&2
    exit 1
fi

echo "$url respondeu HTTP $codigo"
if [[ $codigo != 2?? ]]; then
    exit 1
fi
