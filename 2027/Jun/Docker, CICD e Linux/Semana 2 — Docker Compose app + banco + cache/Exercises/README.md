# Docker Compose: Node.js + PostgreSQL + Redis

Ambiente simples para aprender como o Docker Compose conecta uma aplicação, um banco de dados e um cache.

## Arquitetura

```text
Navegador/Postman
       |
       | localhost:3000
       v
   API Node.js
       |
       +------> db:5432
       |        PostgreSQL
       |        fonte oficial
       |
       +------> cache:6379
                Redis
                cache de 30 segundos
```

Somente a API publica uma porta no computador. PostgreSQL e Redis ficam acessíveis apenas pela rede interna `backend`.

## Serviços

| Serviço | Responsabilidade | Imagem |
|---------|------------------|--------|
| `api` | API Express e cache-aside | construída pelo Dockerfile |
| `db` | produtos persistidos | `postgres:18.1-alpine3.23` |
| `cache` | cópias temporárias | `redis:8.12.2-alpine3.23` |

## Iniciar

Abra o Docker Desktop e execute nesta pasta:

```bash
docker compose up --build -d --wait
```

Verifique:

```bash
docker compose ps
```

A API estará disponível em <http://localhost:3000>.

## Testar a saúde

```powershell
Invoke-RestMethod http://localhost:3000/health
```

Resposta esperada:

```json
{
  "status": "ok",
  "database": "ok",
  "cache": "ok"
}
```

## Listar produtos

```powershell
Invoke-RestMethod http://localhost:3000/products
```

O script `database/init.sql` cria três produtos na primeira inicialização do volume PostgreSQL.

## Observar cache miss e hit

Primeira consulta:

```powershell
Invoke-RestMethod http://localhost:3000/products/1
```

Retorna:

```json
{
  "source": "postgres",
  "ttlSeconds": 30
}
```

Execute novamente antes de 30 segundos:

```powershell
Invoke-RestMethod http://localhost:3000/products/1
```

Agora retorna:

```json
{
  "source": "redis"
}
```

Fluxo:

```text
GET produto
    |
    v
Redis possui a chave?
    |
  +-+-+
  |   |
 sim não
  |   |
  |   v
  | PostgreSQL
  |   |
  |   v
  | SET no Redis com TTL 30
  |   |
  +---+
    |
    v
 resposta
```

## Atualizar e invalidar o cache

```powershell
Invoke-RestMethod -Method Put `
  -Uri http://localhost:3000/products/1 `
  -ContentType "application/json" `
  -Body '{"name":"Teclado mecânico","price":190}'
```

O fluxo é:

```text
UPDATE no PostgreSQL
        |
        v
DEL product:1 no Redis
        |
        v
próximo GET volta ao PostgreSQL
```

## Rede interna

Dentro do container da API:

```text
db       resolve para o container PostgreSQL
cache    resolve para o container Redis
```

Por isso as URLs usam:

```text
postgresql://...@db:5432/estudo
redis://cache:6379
```

`localhost` dentro do container apontaria para o próprio container da API.

## `depends_on` e healthchecks

O Compose inicia banco e cache antes da API. As condições `service_healthy` fazem a API aguardar os healthchecks, não apenas a criação dos containers.

```text
db saudável -----+
                 +--> inicia api
cache saudável --+
```

Healthchecks:

- PostgreSQL: `pg_isready`;
- Redis: `redis-cli ping`;
- API: `GET /health` pelo Dockerfile.

## Volumes

```text
postgres-data -> /var/lib/postgresql
redis-data    -> /data
```

Os dados sobrevivem a:

```bash
docker compose down
```

Para remover containers, rede e dados:

```bash
docker compose down -v
```

O segundo comando apaga os produtos e o cache armazenados nos volumes.

PostgreSQL 18 usa `/var/lib/postgresql` como ponto de montagem do volume. Versões 17 e anteriores normalmente usavam `/var/lib/postgresql/data`.

## Script de inicialização

Este arquivo é montado em:

```text
/docker-entrypoint-initdb.d/01-init.sql
```

Ele é executado somente quando o volume do PostgreSQL está vazio. Alterar `init.sql` depois da primeira inicialização não modifica automaticamente um banco existente.

Para reinicializar durante o estudo:

```bash
docker compose down -v
docker compose up --build -d --wait
```

## Variáveis

O Compose possui valores locais padrão. Para personalizar:

```powershell
Copy-Item .env.example .env
```

Depois altere `.env`:

```text
POSTGRES_USER=estudante
POSTGRES_PASSWORD=outra-senha
POSTGRES_DB=estudo
```

O arquivo `.env` está no `.gitignore`.

Em produção, use um gerenciador de segredos; não coloque senhas reais diretamente no Compose.

## Logs

Todos os serviços:

```bash
docker compose logs -f
```

Somente a API:

```bash
docker compose logs -f api
```

Banco:

```bash
docker compose logs -f db
```

Cache:

```bash
docker compose logs -f cache
```

## Executar comandos nos containers

PostgreSQL:

```bash
docker compose exec db psql -U estudante -d estudo
```

Depois:

```sql
SELECT * FROM products;
```

Redis:

```bash
docker compose exec cache redis-cli
```

Depois:

```text
KEYS product:*
TTL product:1
GET product:1
```

## Parar

```bash
docker compose down
```

## Arquivos

- `docker-compose.yml`: define API, PostgreSQL, Redis, rede e volumes.
- `Dockerfile`: imagem da API Node.js.
- `src/server.js`: rotas e conexões.
- `database/init.sql`: tabela e dados iniciais.
- `.env.example`: exemplo de variáveis.
- `.dockerignore`: reduz o contexto da imagem.

## Desafios

1. Altere o TTL de 30 para 10 segundos.
2. Crie uma rota `POST /products`.
3. Publique PostgreSQL em `localhost:5432` para conectar um cliente gráfico.
4. Adicione Adminer como quarto serviço.
5. Pare somente o cache e observe o healthcheck da API.
6. Crie uma segunda rede e coloque banco/cache nela.

Este ambiente é didático. Produção exige senhas fortes, backups, limites de recursos, observabilidade e gerenciamento de segredos.

