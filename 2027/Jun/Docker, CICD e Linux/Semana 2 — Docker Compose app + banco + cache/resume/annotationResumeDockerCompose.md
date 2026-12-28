# Docker Compose

# App + Banco + Cache

O **Docker Compose** é a ferramenta para **definir e executar aplicações com vários containers** a partir de um único arquivo (`compose.yaml`). Em vez de rodar cada container com um longo `docker run` e conectá-los manualmente, descreve-se tudo de forma declarativa e sobe-se o conjunto com um comando.

Um cenário clássico, e o foco deste tema, é a arquitetura de três peças:

- **App**: a API/aplicação (ex.: Node.js/TypeScript).
- **Banco**: o armazenamento persistente (ex.: PostgreSQL).
- **Cache**: um armazenamento em memória para acelerar leituras (ex.: Redis).

Os três pilares principais desse tema são:

- **Services**: cada container do conjunto.
- **Rede e dependências**: como os serviços se enxergam e em que ordem sobem.
- **Volumes e configuração**: persistência de dados, variáveis de ambiente e segredos.

---

# Por que usar Docker Compose?

Imagine um projeto que depende de uma API, um PostgreSQL e um Redis.

Sem Compose:

- cada dev instala PostgreSQL e Redis na própria máquina, em versões diferentes;
- vários `docker run` longos, difíceis de lembrar e de compartilhar;
- ordem de inicialização e rede configuradas manualmente;
- "na minha máquina funciona" se torna comum.

Com Compose:

- **um único comando** (`docker compose up`) sobe todo o ambiente;
- o ambiente é **versionado** junto com o código;
- todos os devs rodam as **mesmas versões** de banco e cache;
- onboarding rápido: clonar o repositório e subir.

---

# Visão geral

```
docker compose up

        │

        ▼

┌─────────────────────────────────┐
│          Rede interna           │
│                                 │
│   app  ──►  db (PostgreSQL)     │
│    │                            │
│    └────►  cache (Redis)        │
│                                 │
└─────────────────────────────────┘
        │
        ▼
   Porta 3000 exposta
   ao seu computador
```

```
Compose

        │

 ┌──────┼────────┐

 ▼      ▼        ▼

Services  Rede +      Volumes +
          depends_on  variáveis
```

---

# Estrutura básica do compose.yaml

```yaml
services:

  app:
    build: .
    ports:
      - "3000:3000"

  db:
    image: postgres:16-alpine

  cache:
    image: redis:7-alpine
```

- **services**: lista de containers do conjunto.
- **build**: constrói a imagem a partir de um Dockerfile (tema anterior).
- **image**: usa uma imagem pronta de um registry.
- **ports**: publica uma porta do container no seu computador (`host:container`).

Nas versões atuais do Docker, o campo `version:` no topo do arquivo é **obsoleto** e pode ser omitido. O comando também é `docker compose` (com espaço), não mais `docker-compose`.

---

# Exemplo completo: app + PostgreSQL + Redis

```yaml
services:

  app:
    build:
      context: .
      target: producao
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgresql://app:${DB_PASSWORD}@db:5432/appdb
      REDIS_URL: redis://cache:6379
      NODE_ENV: production
    depends_on:
      db:
        condition: service_healthy
      cache:
        condition: service_healthy
    restart: unless-stopped

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: appdb
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d appdb"]
      interval: 5s
      timeout: 3s
      retries: 10
    restart: unless-stopped

  cache:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes"]
    volumes:
      - redisdata:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10
    restart: unless-stopped

volumes:
  pgdata:
  redisdata:
```

```bash
docker compose up -d
```

Vamos entender cada parte.

---

# Rede: como os serviços se encontram

O Compose cria automaticamente uma **rede interna** onde todos os serviços se enxergam pelo **nome do serviço**, que funciona como hostname (DNS interno).

```
Dentro da rede do Compose

app   →  conecta em   db:5432

app   →  conecta em   cache:6379
```

```typescript
// na aplicação
const pool = new Pool({
  connectionString: process.env.DATABASE_URL, // ...@db:5432/appdb
});

const redis = createClient({
  url: process.env.REDIS_URL, // redis://cache:6379
});
```

**Ponto de atenção clássico:** dentro de um container, `localhost` é **o próprio container**. A aplicação **não** deve usar `localhost:5432` para falar com o banco, e sim `db:5432`.

---

# ports x expose

| ports | expose |
|----------|----------|
| Publica a porta **para o seu computador** (host) | Apenas documenta a porta para **outros containers** |
| `"3000:3000"` → acessível em `localhost:3000` | Não abre nada para fora |
| Necessário para acessar o serviço pelo navegador | Dispensável na rede interna do Compose |

Na rede interna, `app` já acessa `db:5432` **sem** publicar a porta. Publicar `5432:5432` só é necessário se você quiser conectar ao banco **de fora** (ex.: um cliente SQL no seu computador).

```yaml
db:
  ports:
    - "127.0.0.1:5432:5432"   # só acessível pela própria máquina
```

Evite expor banco e cache publicamente (`0.0.0.0`) sem necessidade: em produção, normalmente **só a aplicação** tem porta publicada.

---

# Volumes: persistência de dados

Sem volume, os dados do banco vivem na **camada de escrita do container** e são perdidos quando ele é removido (conceito visto no tema de camadas do Docker).

```yaml
db:
  volumes:
    - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

```
Container do banco removido

        │

        ▼

Sem volume → dados perdidos

Com volume nomeado → dados mantidos

e reutilizados no próximo "up"
```

Tipos de volume:

- **Volume nomeado** (`pgdata:/var/lib/...`): gerenciado pelo Docker; ideal para dados de banco.
- **Bind mount** (`./codigo:/app`): mapeia uma pasta do seu computador; ideal para desenvolvimento (código ao vivo).

```bash
docker compose down        # remove containers, MANTÉM os volumes
docker compose down -v     # remove containers E volumes (apaga os dados!)
```

---

# depends_on e healthcheck

Subir **na ordem** não significa estar **pronto**. O container do PostgreSQL pode estar "rodando" e ainda não aceitar conexões.

```
depends_on simples

↓

Espera o container INICIAR

(não espera o banco estar pronto)

depends_on + condition: service_healthy

↓

Espera o healthcheck passar

(banco realmente aceitando conexões)
```

```yaml
app:
  depends_on:
    db:
      condition: service_healthy

db:
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U app -d appdb"]
    interval: 5s
    timeout: 3s
    retries: 10
```

- **healthcheck**: comando que o Docker executa periodicamente para saber se o serviço está saudável.
- **service_healthy**: o `app` só inicia depois que `db` e `cache` estiverem saudáveis.

Mesmo com `depends_on`, é boa prática a aplicação ter **retry de conexão** na inicialização: bancos podem reiniciar em qualquer momento.

---

# Variáveis de ambiente e segredos

Evite escrever senhas direto no `compose.yaml`. Use um arquivo `.env` (que **não vai para o Git**), lido automaticamente pelo Compose.

```bash
# .env
DB_PASSWORD=uma-senha-forte
```

```yaml
environment:
  POSTGRES_PASSWORD: ${DB_PASSWORD}
```

Também é possível usar `env_file`:

```yaml
app:
  env_file:
    - .env.app
```

```
# .gitignore
.env
.env.*
```

Valores padrão e obrigatórios na interpolação:

```yaml
${PORT:-3000}                              # usa 3000 se PORT não existir
${DB_PASSWORD:?defina DB_PASSWORD no .env} # falha se não existir
```

Para produção, prefira **secrets** do orquestrador ou do provedor de nuvem, em vez de `.env` em disco.

---

# Cache com Redis: o papel na arquitetura

O Redis guarda dados **em memória**, com acesso muito mais rápido que o banco. Usos comuns:

- **cache de consultas** (evitar repetir queries pesadas);
- **sessões** de usuário;
- **rate limiting** (contadores por IP/usuário, tema visto anteriormente);
- **filas** e mensageria simples.

O padrão mais usado é o **cache-aside**:

```
Requisição

        │

        ▼

Busca no Redis (cache)

   │           │
 Achou        Não achou

   ▼            ▼

Retorna      Busca no PostgreSQL

direto       guarda no Redis (com TTL)

             retorna
```

```typescript
async function buscarProduto(id: string) {

  const chave = `produto:${id}`;

  const emCache = await redis.get(chave);
  if (emCache) return JSON.parse(emCache);

  const produto = await db.produto.findUnique({ where: { id } });

  await redis.set(chave, JSON.stringify(produto), { EX: 60 });

  return produto;

}
```

- **TTL** (`EX: 60`): o dado expira em 60 segundos, limitando o tempo de desatualização.
- Ao alterar o dado, **invalide** a chave (`redis.del(chave)`): mesma ideia de invalidação vista em React Query e ISR.

---

# Ambiente de desenvolvimento: Compose com hot reload

Em desenvolvimento, é comum montar o código local no container e rodar em modo `dev`.

```yaml
# compose.yaml  (base)
services:
  app:
    build: .
    environment:
      DATABASE_URL: postgresql://app:${DB_PASSWORD}@db:5432/appdb
      REDIS_URL: redis://cache:6379
    depends_on:
      db:
        condition: service_healthy
      cache:
        condition: service_healthy
```

```yaml
# compose.override.yaml  (carregado automaticamente em desenvolvimento)
services:
  app:
    build:
      target: build
    command: npm run dev
    volumes:
      - ./src:/app/src
    ports:
      - "3000:3000"

  db:
    ports:
      - "127.0.0.1:5432:5432"
```

O arquivo `compose.override.yaml` é **mesclado automaticamente** com o `compose.yaml`. Para produção, usa-se um arquivo específico:

```bash
docker compose -f compose.yaml -f compose.prod.yaml up -d
```

Também é possível usar **profiles** para serviços opcionais (ex.: ferramentas de debug):

```yaml
adminer:
  image: adminer
  profiles: ["debug"]
  ports:
    - "8080:8080"
```

```bash
docker compose --profile debug up
```

---

# Migrations e inicialização do banco

Como aplicar migrations (tema de Prisma) quando o banco sobe? Uma abordagem é um serviço **efêmero** que roda uma vez e termina.

```yaml
migrate:
  build:
    context: .
    target: build
  command: npx prisma migrate deploy
  environment:
    DATABASE_URL: postgresql://app:${DB_PASSWORD}@db:5432/appdb
  depends_on:
    db:
      condition: service_healthy

app:
  depends_on:
    migrate:
      condition: service_completed_successfully
```

- **service_completed_successfully**: o `app` só sobe depois que o `migrate` terminar **com sucesso**.
- Em produção, muitos times rodam as migrations em uma etapa separada do pipeline de deploy.

Para dados iniciais simples, a imagem do PostgreSQL executa scripts em `/docker-entrypoint-initdb.d/` **apenas na primeira inicialização** (quando o volume está vazio).

---

# Comandos essenciais

```bash
docker compose up -d              # sobe tudo em segundo plano
docker compose up -d --build      # reconstrói as imagens antes
docker compose ps                 # status dos serviços
docker compose logs -f app        # acompanha os logs de um serviço
docker compose exec db psql -U app appdb   # abre um shell/comando em um serviço
docker compose exec cache redis-cli
docker compose restart app        # reinicia um serviço
docker compose stop               # para (mantém containers)
docker compose down               # remove containers e rede (mantém volumes)
docker compose down -v            # remove também os volumes (apaga dados)
docker compose config             # valida e mostra o arquivo final já interpolado
```

O `docker compose logs` conecta com o tema de **logs estruturados**: logs em JSON no stdout do container são coletados e agregados facilmente.

---

# Compose em produção?

O Compose é excelente para **desenvolvimento, testes (CI) e implantações simples** em um único servidor. Para produção em maior escala, normalmente se avança para orquestradores (Kubernetes, ECS, Nomad), que oferecem alta disponibilidade, escalonamento e deploys sem downtime.

| Compose | Orquestradores (Kubernetes etc.) |
|----------|----------|
| Um host, configuração simples | Vários hosts, configuração mais complexa |
| Ideal para dev, CI e apps pequenas | Ideal para alta disponibilidade e escala |
| Reinício e saúde básicos (`restart`, `healthcheck`) | Auto-recuperação, rolling updates, auto scaling |

Mesmo em produção simples, em um único servidor, o Compose pode funcionar bem, desde que se cuide de **backups dos volumes**, segredos e atualizações.

---

# Bancos de dados em container: cuidados

- Use **volume nomeado** para os dados, sempre.
- Faça **backups** regulares (`pg_dump`), pois o volume não é backup.
- Fixe a **versão major** do banco (`postgres:16`): trocar a versão major sobre o mesmo volume exige procedimento de upgrade.
- Muitos times usam banco em container apenas em **dev/CI** e **banco gerenciado** (RDS, Cloud SQL) em produção.

---

# Quando usar Docker Compose?

Utilize quando:

- a aplicação depende de **vários serviços** (banco, cache, fila, etc.);
- quiser um ambiente de desenvolvimento **padronizado** para toda a equipe;
- precisar subir dependências em **testes de integração/E2E no CI** (conecta com Cypress e Jest);
- quiser uma implantação simples em **um único servidor**.

**Evite como solução final** quando a aplicação precisar de alta disponibilidade, vários servidores ou escala automática.

---

# Comparando os conceitos

| Conceito | Objetivo |
|---------|----------|
| service | Define um container do conjunto |
| rede interna | Permite que serviços se encontrem pelo nome |
| volume | Persiste dados além da vida do container |
| depends_on + healthcheck | Controla a ordem e a prontidão da inicialização |
| .env | Mantém configuração e segredos fora do arquivo versionado |
| profiles / override | Ajusta o ambiente (dev, debug, produção) |

---

# Exemplo prático

Fluxo de um novo dev entrando no projeto.

```
git clone do repositório

        │

        ▼

cp .env.example .env

(preenche DB_PASSWORD)

        │

        ▼

docker compose up -d --build

        │

        ▼

db sobe → healthcheck OK

cache sobe → healthcheck OK

migrate roda → conclui com sucesso

app sobe → conecta em db e cache

        │

        ▼

http://localhost:3000

funcionando, com o mesmo

ambiente de todo o time
```

---

# Compose x docker run

| docker run | Docker Compose |
|----------|----------|
| Um container por comando | Vários containers em um arquivo |
| Rede e volumes manuais | Rede e volumes declarados e criados automaticamente |
| Comandos longos, difíceis de compartilhar | Arquivo versionado no repositório |
| Bom para testes rápidos e isolados | Bom para ambientes completos e reproduzíveis |

---

# down x down -v x stop

É comum perder dados por confundir os três.

| Comando | O que faz |
|---------|----------|
| `docker compose stop` | Para os containers (mantém containers, rede e volumes) |
| `docker compose down` | Remove containers e rede (**mantém** os volumes) |
| `docker compose down -v` | Remove containers, rede **e volumes** (os dados do banco são apagados) |

---

# Banco x Cache

| PostgreSQL (banco) | Redis (cache) |
|----------|----------|
| Armazenamento **durável**, fonte da verdade | Armazenamento em **memória**, rápido, descartável |
| Consultas complexas, relações, transações | Acesso por chave, estruturas simples |
| Dados devem sobreviver a falhas | Dados podem ser recriados a partir do banco |
| Mais lento por consulta | Muito mais rápido por consulta |

---

# Boas práticas

- Use **volume nomeado** para os dados do banco (e do Redis, se precisar persistir).
- Use **healthcheck** + `depends_on: condition: service_healthy` para ordem de inicialização confiável.
- Use o **nome do serviço** (`db`, `cache`) como host, nunca `localhost`, entre containers.
- Não publique portas de banco e cache em `0.0.0.0` sem necessidade; prefira `127.0.0.1` ou nenhuma.
- Mantenha segredos no `.env` (fora do Git) e forneça um `.env.example` sem valores reais.
- Fixe versões das imagens (`postgres:16-alpine`, `redis:7-alpine`).
- Use `restart: unless-stopped` em serviços que devem se recuperar de falhas.
- Separe configurações de **dev** (`compose.override.yaml`) e **prod** (`compose.prod.yaml`).
- Aplique **migrations** como etapa separada e controlada.
- Defina **TTL** nas chaves de cache e planeje a **invalidação** quando o dado mudar.
- Faça **backup** dos volumes de dados; volume não é backup.
- Valide com `docker compose config` antes de subir.

---

# Resumo

| Conceito | Resolve |
|---------|----------|
| Services | Descrever cada peça (app, banco, cache) de forma declarativa |
| Rede interna | Comunicação entre serviços pelo nome |
| Volumes | Persistência dos dados do banco e do cache |
| depends_on + healthcheck | Inicialização na ordem e no momento certos |
| .env / override / profiles | Configuração por ambiente, sem expor segredos |

---

# Fluxo mental

```
Minha aplicação depende de
banco, cache e mais...

            │

   ┌────────┼────────┐

   ▼        ▼        ▼

Subir tudo   Os serviços   Não perder
com um       se falarem    dados e
comando      e iniciarem   segredos
             na ordem

   │        │        │

compose.yaml  rede interna   volumes +
+ services    + depends_on   .env
              + healthcheck

            │
            ▼
   Precisa de escala e
   alta disponibilidade?
            │
            ▼
   Orquestrador (Kubernetes etc.)
```

---

# Referências

- Documentação oficial do Docker Compose: https://docs.docker.com/compose/
- Compose file reference: https://docs.docker.com/reference/compose-file/
- Controlar a ordem de inicialização: https://docs.docker.com/compose/how-tos/startup-order/
- Variáveis de ambiente no Compose: https://docs.docker.com/compose/how-tos/environment-variables/
- Imagem oficial do PostgreSQL: https://hub.docker.com/_/postgres
- Imagem oficial do Redis: https://hub.docker.com/_/redis
- Redis — padrão cache-aside e TTL: https://redis.io/docs/latest/develop/use/client-side-caching/
- vídeo : https://www.youtube.com/watch?v=D_ha0g9yS2E


