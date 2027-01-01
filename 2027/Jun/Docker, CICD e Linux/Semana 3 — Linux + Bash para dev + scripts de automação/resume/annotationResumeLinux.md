# Linux + Bash para Dev

# + Scripts de Automação

Quase todo servidor, container e pipeline de CI onde uma aplicação roda é **Linux**. Saber navegar no sistema e escrever **scripts Bash** é o que separa quem "depende da interface" de quem automatiza o trabalho repetitivo: deploy, backup, limpeza, verificação de ambiente, processamento de logs.

Os três pilares principais desse tema são:

- **Linux no dia a dia**: arquivos, permissões, processos, rede e logs.
- **Bash na linha de comando**: pipes, redirecionamentos e ferramentas de texto.
- **Scripts de automação**: transformar sequências de comandos em programas reutilizáveis e seguros.

---

# Por que isso importa?

Imagine a rotina de um dev em um projeto com API, banco e deploy.

Sem domínio de Linux e Bash:

- tarefas repetitivas feitas "na mão", com risco de esquecer um passo;
- dificuldade para investigar um problema em um servidor ou container (só existe terminal);
- scripts frágeis que falham em silêncio e deixam o ambiente pela metade;
- dependência de terceiros para qualquer ajuste de infraestrutura.

Com esse domínio:

- investigação rápida de logs, processos, portas e espaço em disco;
- tarefas repetitivas viram **um comando**;
- scripts previsíveis, que falham alto e limpam o que criaram;
- mais autonomia com Docker, CI/CD e servidores.

Este tema se conecta diretamente com o **Docker** e o **Docker Compose** vistos antes: dentro de um container, o terminal Linux é a principal ferramenta de diagnóstico.

---

# Visão geral

```
Linux + Bash

        │

 ┌──────┼────────┐

 ▼      ▼        ▼

Sistema    Linha de      Scripts de
Linux      comando       automação
(arquivos, (pipes,       (variáveis,
permissões, redirecion., condicionais,
processos) grep/sed/awk) funções, cron)
```

---

# Parte 1 — Linux no dia a dia

# Estrutura de diretórios

Tudo no Linux é um arquivo, organizado em uma única árvore a partir da raiz `/`.

```
/
├── home/      → pastas dos usuários (~ é o seu home)
├── etc/       → arquivos de configuração do sistema
├── var/
│    └── log/  → logs do sistema e de serviços
├── tmp/       → arquivos temporários
├── usr/       → programas e bibliotecas instalados
├── opt/       → software de terceiros
└── proc/      → informações dos processos (virtual)
```

---

# Navegação e arquivos

```bash
pwd                      # diretório atual
ls -la                   # lista com detalhes, incluindo ocultos
cd /var/log              # entra em um diretório
cd ~                     # vai para o home
cd -                     # volta ao diretório anterior

mkdir -p projeto/src     # cria pastas (inclusive as intermediárias)
cp arquivo.txt copia.txt
cp -r pasta/ backup/     # copia diretório
mv antigo.txt novo.txt   # move ou renomeia
rm arquivo.txt
rm -r pasta/             # remove diretório (cuidado!)

cat arquivo.txt          # mostra o conteúdo
less arquivo.txt         # navega em arquivos grandes (q para sair)
head -n 20 arquivo.txt   # primeiras linhas
tail -n 20 arquivo.txt   # últimas linhas
tail -f app.log          # acompanha o arquivo em tempo real
```

**Atenção com `rm`:** não existe lixeira. Evite `rm -rf` com variáveis que podem estar vazias (`rm -rf "$DIR/"` com `DIR` vazio vira `rm -rf /`). Veremos como se proteger disso nos scripts.

---

# Buscando arquivos e textos

```bash
find . -name "*.log"                  # por nome
find . -type f -mtime -1              # modificados nas últimas 24h
find . -name "node_modules" -prune -o -name "*.ts" -print

grep "erro" app.log                   # linhas com "erro"
grep -i "erro" app.log                # ignora maiúsculas/minúsculas
grep -rn "TODO" src/                  # busca recursiva, com número da linha
grep -v "DEBUG" app.log               # linhas SEM "DEBUG"
grep -c "500" access.log              # conta ocorrências
```

---

# Permissões

Cada arquivo tem um **dono**, um **grupo** e permissões de **leitura (r)**, **escrita (w)** e **execução (x)**.

```bash
ls -l script.sh
# -rwxr-xr--  1 sheila dev  420 jan  1 10:00 script.sh
#  │└┬┘└┬┘└┬┘
#  │ │  │  └── outros: r--  (só leitura)
#  │ │  └───── grupo:  r-x  (leitura e execução)
#  │ └──────── dono:   rwx  (tudo)
#  └────────── tipo: - (arquivo) ou d (diretório)
```

Cada permissão tem um valor numérico: **r = 4, w = 2, x = 1**.

```bash
chmod +x script.sh        # torna executável
chmod 755 script.sh       # dono: rwx (7), grupo: r-x (5), outros: r-x (5)
chmod 644 arquivo.txt     # dono: rw- (6), grupo: r-- (4), outros: r-- (4)
chmod 600 chave.pem       # só o dono lê e escreve (chaves e segredos)

chown sheila:dev arquivo  # muda dono e grupo
```

| Valor | Permissão | Uso comum |
|---------|----------|----------|
| 755 | rwxr-xr-x | scripts e programas |
| 644 | rw-r--r-- | arquivos comuns |
| 600 | rw------- | chaves privadas, `.env` com segredos |
| 777 | rwxrwxrwx | **evitar**: qualquer um pode alterar |

Aplicando: `.env` e chaves SSH devem ser `600`; o SSH inclusive recusa chaves privadas com permissão aberta demais.

---

# Processos

```bash
ps aux                    # lista todos os processos
ps aux | grep node        # filtra por nome
top                       # monitor interativo (q para sair)
htop                      # versão melhorada (se instalada)

kill 1234                 # pede ao processo 1234 que encerre (SIGTERM)
kill -9 1234              # força o encerramento (SIGKILL), último recurso
pkill -f "node server"    # encerra por nome/padrão

command &                 # roda em segundo plano
jobs                      # lista jobs do terminal
nohup command &           # continua rodando após fechar o terminal
```

**SIGTERM x SIGKILL:** o `kill` padrão (SIGTERM) permite que a aplicação encerre de forma limpa (fechar conexões, terminar requisições). O `kill -9` mata instantaneamente, sem limpeza; use apenas se o processo não responder.

---

# Rede e portas

```bash
ss -tulpn                 # portas em escuta e processos donos
ss -tulpn | grep :3000    # quem está usando a porta 3000?

curl -I https://exemplo.com          # só os cabeçalhos
curl -s https://api.exemplo.com/health
curl -X POST -H "Content-Type: application/json" \
     -d '{"nome":"Sheila"}' https://api.exemplo.com/usuarios
curl -o /dev/null -s -w "%{http_code}\n" https://exemplo.com   # só o status

ping -c 3 exemplo.com
dig exemplo.com           # consulta DNS
```

O `curl -w "%{http_code}"` é muito usado em scripts de **health check**. O erro clássico "address already in use" se resolve com `ss -tulpn | grep :PORTA` para descobrir quem ocupa a porta.

---

# Disco, memória e logs

```bash
df -h                     # espaço livre por disco
du -sh *                  # tamanho de cada item da pasta atual
du -sh * | sort -h        # ordenado por tamanho
free -h                   # memória

journalctl -u meu-servico -f          # logs de um serviço systemd (em tempo real)
journalctl -u meu-servico --since "1 hour ago"
tail -f /var/log/nginx/error.log
```

Comandos de diagnóstico que valem decorar para investigar lentidão: `top`, `free -h`, `df -h`, `ss -tulpn`. Isso conecta com `docker stats` e `docker compose logs` do tema anterior.

---

# Parte 2 — Bash na linha de comando

# Pipes e redirecionamentos

O grande poder do Bash é **combinar comandos pequenos** em pipelines.

```
comando1  |  comando2  |  comando3

   │           │            │
   └─ saída ───┘            │
            └── saída ──────┘
```

```bash
cat access.log | grep "500" | wc -l      # quantos erros 500?

comando > arquivo.txt       # saída para arquivo (SOBRESCREVE)
comando >> arquivo.txt      # saída para arquivo (ACRESCENTA)
comando < entrada.txt       # lê a entrada de um arquivo
comando 2> erros.txt        # só os erros (stderr) para arquivo
comando > saida.txt 2>&1    # saída e erros no mesmo arquivo
comando > /dev/null 2>&1    # descarta tudo
```

Todo processo tem três fluxos: **stdin (0)** entrada, **stdout (1)** saída normal, **stderr (2)** saída de erro. Separar stdout de stderr é o que permite redirecionar só os erros.

---

# Ferramentas de texto: grep, sed, awk, sort, uniq, cut

```bash
# Os 5 IPs que mais acessaram
awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -5

# Quantidade de respostas por status HTTP (campo 9)
awk '{print $9}' access.log | sort | uniq -c | sort -rn

# Substituir texto em um arquivo
sed -i 's/localhost/db/g' config.env

# Extrair colunas separadas por vírgula
cut -d',' -f1,3 dados.csv

# Somar uma coluna
awk -F',' '{soma += $3} END {print soma}' dados.csv
```

| Ferramenta | Uso principal |
|---------|----------|
| `grep` | Filtrar linhas por padrão |
| `sed` | Substituir/editar texto em fluxo |
| `awk` | Processar colunas e fazer cálculos |
| `sort` / `uniq` | Ordenar e contar repetidos (`uniq` exige entrada ordenada) |
| `cut` | Extrair colunas por delimitador |
| `wc` | Contar linhas, palavras, bytes |
| `xargs` | Transformar a entrada em argumentos de outro comando |

---

# JSON no terminal: jq

Como APIs retornam JSON, o `jq` é quase obrigatório.

```bash
curl -s https://api.exemplo.com/usuarios | jq '.'             # formata
curl -s https://api.exemplo.com/usuarios | jq '.[].nome'      # só os nomes
curl -s https://api.exemplo.com/usuarios | jq -r '.[] | "\(.id) \(.nome)"'
curl -s https://api.exemplo.com/usuarios | jq 'map(select(.ativo)) | length'
```

---

# xargs e find combinados

```bash
# Apagar todos os .log com mais de 7 dias
find /var/log/app -name "*.log" -mtime +7 -delete

# Rodar um comando para cada arquivo encontrado
find src -name "*.ts" -print0 | xargs -0 grep -l "console.log"
```

O par `-print0` / `xargs -0` protege contra nomes de arquivo com **espaços** ou caracteres especiais.

---

# Variáveis de ambiente e PATH

```bash
echo $HOME
echo $PATH                     # onde o shell procura executáveis

export NODE_ENV=production     # disponível para processos filhos
NODE_ENV=production node app.js  # só para este comando

env | grep DATABASE            # lista variáveis
```

Para persistir configurações, coloque-as em `~/.bashrc` (ou `~/.zshrc`) e recarregue com `source ~/.bashrc`. **Não** grave segredos em arquivos versionados.

---

# Aliases e atalhos

```bash
# ~/.bashrc
alias gs='git status'
alias dc='docker compose'
alias dcl='docker compose logs -f'
alias portas='ss -tulpn'
```

Atalhos do terminal que poupam muito tempo: `Ctrl+R` (busca no histórico), `Ctrl+A`/`Ctrl+E` (início/fim da linha), `Ctrl+C` (interrompe), `Ctrl+L` (limpa a tela), `!!` (repete o último comando).

---

# Parte 3 — Scripts de automação

# Anatomia de um script

```bash
#!/usr/bin/env bash
# deploy.sh — exemplo de estrutura

set -euo pipefail

echo "Olá, $USER"
```

```bash
chmod +x deploy.sh
./deploy.sh
```

- **`#!/usr/bin/env bash`** (shebang): informa qual interpretador executa o arquivo.
- **`chmod +x`**: torna o arquivo executável.
- **`./deploy.sh`**: executa o script (o `./` indica "neste diretório").

---

# O "modo seguro": set -euo pipefail

Por padrão, o Bash **continua executando** mesmo depois de um erro, o que pode deixar o ambiente em um estado inconsistente. Estas opções mudam isso:

```bash
set -euo pipefail
```

| Opção | Efeito |
|---------|----------|
| `-e` | Encerra o script se um comando falhar (código de saída ≠ 0) |
| `-u` | Erro ao usar uma variável **não definida** (evita o `rm -rf "$DIR/"` com `DIR` vazio) |
| `-o pipefail` | Um pipeline falha se **qualquer** comando dele falhar (não só o último) |

```
Sem set -e

↓

cd pasta-que-nao-existe   ← falha

rm -rf *                  ← roda na pasta ERRADA

Com set -e

↓

cd falha → script para ali
```

Esse é o item mais importante de qualquer script: **falhar cedo e alto**.

---

# Variáveis e aspas

```bash
nome="Sheila"
echo "Olá, $nome"
echo "Olá, ${nome}!"          # chaves evitam ambiguidade

arquivos=$(ls | wc -l)        # substituição de comando
echo "Há $arquivos arquivos"

data=$(date +%Y-%m-%d)
echo "backup-$data.sql"
```

**Regra de ouro: sempre use aspas duplas ao redor de variáveis.**

```bash
arquivo="meu relatorio.txt"

rm $arquivo       # ERRADO: vira rm meu relatorio.txt (dois arquivos!)
rm "$arquivo"     # CERTO
```

Sem aspas, o Bash separa o valor por espaços (*word splitting*), um dos erros mais comuns e perigosos.

---

# Códigos de saída

Todo comando devolve um **código de saída**: `0` significa sucesso; qualquer outro valor, falha.

```bash
ls /tmp
echo $?            # 0

ls /pasta-inexistente
echo $?            # 2
```

```bash
if grep -q "ERRO" app.log; then
  echo "Há erros no log"
fi

comando && echo "deu certo"        # só executa o próximo se der certo
comando || echo "deu errado"       # só executa o próximo se der errado
```

Em scripts, use `exit 1` para sinalizar falha ao chamador (CI, cron, outro script) e `exit 0` para sucesso.

---

# Condicionais

```bash
if [[ -f "$ARQUIVO" ]]; then
  echo "O arquivo existe"
elif [[ -d "$ARQUIVO" ]]; then
  echo "É um diretório"
else
  echo "Não existe"
fi
```

Testes mais usados (dentro de `[[ ... ]]`):

| Teste | Significado |
|---------|----------|
| `-f arq` | É um arquivo |
| `-d dir` | É um diretório |
| `-e caminho` | Existe |
| `-z "$v"` | String vazia |
| `-n "$v"` | String não vazia |
| `"$a" == "$b"` | Strings iguais |
| `$n -gt 10` | Maior que (`-lt`, `-ge`, `-le`, `-eq`, `-ne`) |

Prefira `[[ ]]` a `[ ]` em Bash: é mais seguro e permite `&&`, `||` e padrões.

---

# Laços

```bash
# Sobre uma lista
for servico in app db cache; do
  echo "Verificando $servico"
done

# Sobre arquivos
for arq in logs/*.log; do
  echo "Processando $arq"
done

# Lendo um arquivo linha a linha
while IFS= read -r linha; do
  echo "Linha: $linha"
done < lista.txt

# Contador
for i in {1..5}; do
  echo "Tentativa $i"
done
```

---

# Funções e argumentos

```bash
#!/usr/bin/env bash
set -euo pipefail

log() {
  echo "[$(date +%H:%M:%S)] $*"
}

uso() {
  echo "Uso: $0 <ambiente> [tag]"
  exit 1
}

# Argumentos do script
[[ $# -lt 1 ]] && uso

AMBIENTE="$1"
TAG="${2:-latest}"       # valor padrão se o 2º argumento não existir

log "Ambiente: $AMBIENTE | Tag: $TAG"
```

| Variável | Significado |
|---------|----------|
| `$0` | Nome do script |
| `$1`, `$2`... | Argumentos posicionais |
| `$#` | Quantidade de argumentos |
| `$@` | Todos os argumentos (use `"$@"` entre aspas) |
| `$?` | Código de saída do último comando |
| `${VAR:-padrao}` | Usa `padrao` se `VAR` estiver vazia/indefinida |
| `${VAR:?mensagem}` | Erro com mensagem se `VAR` estiver vazia/indefinida |

---

# Limpeza com trap

O `trap` executa um comando quando o script termina (com sucesso, erro ou `Ctrl+C`). Ideal para **limpar arquivos temporários**.

```bash
TMP_DIR=$(mktemp -d)

limpar() {
  rm -rf "$TMP_DIR"
}
trap limpar EXIT

# ... usa $TMP_DIR à vontade ...
# ao terminar (qualquer que seja o motivo), limpar() é chamado
```

O `mktemp -d` cria um diretório temporário com nome único e seguro, melhor que inventar um caminho fixo em `/tmp`.

---

# Script 1 — Health check de um serviço

```bash
#!/usr/bin/env bash
set -euo pipefail

URL="${1:?Uso: $0 <url>}"
TENTATIVAS=10
INTERVALO=3

for i in $(seq 1 "$TENTATIVAS"); do

  STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$URL" || true)

  if [[ "$STATUS" == "200" ]]; then
    echo "OK: $URL respondeu 200 (tentativa $i)"
    exit 0
  fi

  echo "Tentativa $i/$TENTATIVAS: status=$STATUS, aguardando ${INTERVALO}s..."
  sleep "$INTERVALO"

done

echo "FALHA: $URL não ficou saudável a tempo" >&2
exit 1
```

Note o `|| true` no `curl`: com `set -e`, uma falha de conexão encerraria o script; aqui queremos tratar o erro e tentar de novo. A mensagem de erro vai para **stderr** (`>&2`) e o código de saída `1` avisa o CI/deploy.

Esse padrão é o mesmo do `healthcheck` do Docker Compose, agora sob seu controle.

---

# Script 2 — Backup do PostgreSQL com rotação

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/app}"
RETENCAO_DIAS=7
DATA=$(date +%Y-%m-%d_%H%M%S)
ARQUIVO="$BACKUP_DIR/appdb_$DATA.sql.gz"

mkdir -p "$BACKUP_DIR"

echo "Gerando backup em $ARQUIVO"

docker compose exec -T db pg_dump -U app appdb | gzip > "$ARQUIVO"

# Confere se o arquivo foi criado e não está vazio
[[ -s "$ARQUIVO" ]] || { echo "Backup vazio!" >&2; exit 1; }

echo "Removendo backups com mais de $RETENCAO_DIAS dias"
find "$BACKUP_DIR" -name "appdb_*.sql.gz" -mtime +"$RETENCAO_DIAS" -delete

echo "Backup concluído"
```

- `docker compose exec -T`: `-T` desativa o terminal interativo, necessário em scripts e cron.
- O `pipefail` garante que, se o `pg_dump` falhar, o pipeline inteiro falhe (sem ele, só o `gzip` seria considerado).
- Lembre: backup só vale se for **testado na restauração**.

---

# Script 3 — Deploy simples com Docker Compose

```bash
#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

log() { echo "[$(date +%H:%M:%S)] $*"; }

log "Atualizando código"
git pull --ff-only

log "Construindo imagens"
docker compose build --pull

log "Aplicando migrations"
docker compose run --rm migrate

log "Subindo serviços"
docker compose up -d --remove-orphans

log "Aguardando a aplicação ficar saudável"
./healthcheck.sh "http://localhost:3000/health"

log "Limpando imagens antigas"
docker image prune -f

log "Deploy concluído"
```

- `cd "$(dirname "$0")"`: garante que o script rode a partir da própria pasta, não importa de onde foi chamado.
- `git pull --ff-only`: falha em vez de criar um merge inesperado no servidor.
- Se o health check falhar, o script termina com erro e o CI/quem executou é avisado.

---

# Script 4 — Verificação de ambiente (pré-requisitos)

```bash
#!/usr/bin/env bash
set -euo pipefail

FALTANDO=0

precisa() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Faltando: $1" >&2
    FALTANDO=1
  else
    echo "OK: $1 ($("$1" --version 2>&1 | head -n1))"
  fi
}

precisa node
precisa npm
precisa docker
precisa git
precisa jq

[[ -f .env ]] || { echo "Faltando: arquivo .env (copie de .env.example)" >&2; FALTANDO=1; }

if [[ $FALTANDO -ne 0 ]]; then
  echo "Ambiente incompleto" >&2
  exit 1
fi

echo "Ambiente pronto"
```

Útil no **onboarding**: um único `./scripts/setup.sh` diz exatamente o que falta na máquina.

---

# Script 5 — Análise de logs

```bash
#!/usr/bin/env bash
set -euo pipefail

LOG="${1:?Uso: $0 <arquivo-de-log>}"

echo "== Total de requisições =="
wc -l < "$LOG"

echo "== Respostas por status =="
awk '{print $9}' "$LOG" | sort | uniq -c | sort -rn

echo "== Top 5 IPs =="
awk '{print $1}' "$LOG" | sort | uniq -c | sort -rn | head -5

echo "== Últimos 5 erros 5xx =="
awk '$9 ~ /^5/' "$LOG" | tail -5
```

---

# Agendando com cron

O **cron** executa comandos em horários definidos.

```bash
crontab -e      # edita suas tarefas agendadas
crontab -l      # lista
```

```
┌───────────── minuto (0-59)
│ ┌─────────── hora (0-23)
│ │ ┌───────── dia do mês (1-31)
│ │ │ ┌─────── mês (1-12)
│ │ │ │ ┌───── dia da semana (0-7, domingo = 0 ou 7)
│ │ │ │ │
* * * * *  comando
```

```bash
# Backup todo dia às 03:00
0 3 * * * /opt/app/scripts/backup.sh >> /var/log/backup.log 2>&1

# Health check a cada 5 minutos
*/5 * * * * /opt/app/scripts/healthcheck.sh http://localhost:3000/health

# Limpeza de logs toda segunda às 04:30
30 4 * * 1 find /var/log/app -name "*.log" -mtime +14 -delete
```

**Cuidados com o cron:**

- o ambiente do cron é **mínimo** (o `PATH` é curto): use **caminhos absolutos** para scripts e comandos;
- sempre redirecione a saída (`>> arquivo.log 2>&1`), senão os erros se perdem;
- evite execuções sobrepostas de tarefas longas (veja `flock` abaixo);
- o script agendado deve ser **idempotente**: rodar duas vezes não pode causar dano.

---

# Evitando execuções simultâneas (flock)

```bash
# No crontab
*/10 * * * * flock -n /tmp/sync.lock /opt/app/scripts/sync.sh
```

Com `flock -n`, se a execução anterior ainda estiver rodando, a nova é **descartada** em vez de rodar em paralelo.

---

# Boas práticas de scripts

- Comece sempre com `#!/usr/bin/env bash` e `set -euo pipefail`.
- **Aspas duplas** em todas as variáveis: `"$var"`.
- Valide argumentos e variáveis obrigatórias cedo (`${1:?mensagem}`).
- Use `mktemp` e `trap ... EXIT` para limpar temporários.
- Torne o script **idempotente**: rodar de novo não deve quebrar nada.
- Envie erros para **stderr** (`>&2`) e use códigos de saída corretos.
- Use **caminhos absolutos** ou `cd "$(dirname "$0")"` para não depender do diretório atual.
- Nunca coloque **segredos** no script ou no Git: leia de variáveis de ambiente ou de um `.env` com permissão `600`.
- Antes de operações destrutivas (`rm`, `DROP`), confirme ou faça um modo `--dry-run`.
- Use o **ShellCheck** (`shellcheck script.sh`) para encontrar erros comuns automaticamente.
- Se o script ficar grande ou complexo (estruturas de dados, JSON pesado, muita lógica), considere migrar para **Node.js/TypeScript** ou Python.

---

# Quando usar Bash (e quando não)?

| Use Bash quando... | Considere outra linguagem quando... |
|----------|----------|
| Encadear comandos do sistema (`docker`, `git`, `curl`) | Há muita lógica de negócio ou estruturas de dados complexas |
| Tarefa curta, de operação/infra (deploy, backup, limpeza) | O script precisa de testes automatizados robustos |
| O script roda em servidores/CI onde só há shell | Manipulação extensa de JSON, datas ou APIs |
| Processar texto e logs rapidamente | O código vai crescer e ser mantido por muita gente |

---

# Bash x sh x zsh

| bash | sh | zsh |
|----------|----------|----------|
| Shell padrão na maioria das distribuições Linux | Shell POSIX mínimo (`dash` no Debian/Ubuntu, `ash` no Alpine) | Padrão no macOS, com mais recursos interativos |
| Suporta `[[ ]]`, arrays, `${var}` avançado | Só o básico do padrão POSIX | Bom para uso interativo; scripts devem declarar o shell |

Atenção: imagens **Alpine** (tema de Docker) **não têm Bash** por padrão, apenas `sh`. Em scripts para containers Alpine, use `#!/bin/sh` (e sintaxe POSIX) ou instale o Bash explicitamente.

---

# Comparando os conceitos

| Conceito | Objetivo |
|---------|----------|
| Permissões (`chmod`) | Controlar quem lê, escreve e executa |
| Pipes e redirecionamentos | Combinar comandos e direcionar saídas |
| `set -euo pipefail` | Fazer o script falhar cedo e alto |
| `trap` | Limpar recursos ao terminar |
| Códigos de saída | Comunicar sucesso ou falha ao chamador |
| cron | Executar scripts em horários definidos |

---

# Exemplo prático

Rotina de manutenção de um servidor com a stack do tema anterior (app + PostgreSQL + Redis).

```
cron às 03:00

        │

        ▼

backup.sh

pg_dump | gzip → arquivo datado

        │

        ▼

Confere se o backup não está vazio

        │

        ▼

Remove backups com mais de 7 dias

        │

        ▼

Falhou?

   │           │
  Não          Sim

   ▼            ▼

Log de       exit 1 +

sucesso      mensagem em stderr

             (alerta / CI / e-mail)
```

---

# Erros comuns

| Erro | Consequência | Correção |
|---------|----------|----------|
| Variável sem aspas | Nomes com espaço quebram o comando | Sempre `"$var"` |
| Sem `set -e` | O script segue após uma falha | `set -euo pipefail` |
| `rm -rf "$DIR/"` com `DIR` vazio | Pode apagar o diretório raiz | `set -u` e `${DIR:?}` |
| Caminho relativo no cron | "Arquivo não encontrado" | Caminhos absolutos |
| Saída do cron sem redirecionar | Erros perdidos | `>> log 2>&1` |
| `chmod 777` "para resolver" | Brecha de segurança | Ajustar dono e permissão corretos |
| Segredos no script | Vazamento via Git | Variáveis de ambiente / `.env` com `600` |
| Script não idempotente | Execução dupla causa dano | Checar estado antes de agir |

---

# Resumo

| Conceito | Resolve |
|---------|----------|
| Linux (arquivos, permissões, processos, rede) | Navegar e diagnosticar servidores e containers |
| Pipes + grep/sed/awk/jq | Processar texto, logs e JSON rapidamente |
| Script Bash seguro | Automatizar tarefas com previsibilidade |
| trap, exit codes, stderr | Limpeza e comunicação correta de falhas |
| cron + flock | Executar rotinas periódicas sem sobreposição |

---

# Fluxo mental

```
Tenho uma tarefa repetitiva...

            │

   ┌────────┼────────┐

   ▼        ▼        ▼

Investigar  Processar    Automatizar
um problema texto/logs   e agendar

   │        │        │

ss, ps, df, pipes +      script Bash
tail, journalctl grep/awk/jq  (set -euo pipefail)
                              + cron

            │
            ▼
   Ficou grande ou complexo?
            │
            ▼
   Migrar para Node.js/TS ou Python
```

---

# Referências

- GNU Bash Reference Manual: https://www.gnu.org/software/bash/manual/bash.html
- Bash Guide (Greg's Wiki): https://mywiki.wooledge.org/BashGuide
- ShellCheck (analisador de scripts): https://www.shellcheck.net/
- The Linux Command Line (William Shotts): https://linuxcommand.org/tlcl.php
- jq — manual: https://jqlang.github.io/jq/manual/
- crontab guru (ajuda com expressões cron): https://crontab.guru/
- explainshell (explica comandos): https://explainshell.com/