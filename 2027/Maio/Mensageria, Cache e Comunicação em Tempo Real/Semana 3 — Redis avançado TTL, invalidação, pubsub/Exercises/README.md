# Laboratório Redis: TTL, invalidação e Pub/Sub

Ambiente pequeno para aprender três usos comuns do Redis: expirar dados automaticamente, acelerar leituras com cache e enviar notificações em tempo real. O laboratório usa Node.js, Redis e Redis Insight.

## O que você vai observar

```text
TTL
Aplicação -- SET com EX --> Redis -- tempo termina --> chave removida

Cache-aside
Aplicação -- GET --> cache
                  ├─ HIT  --> devolve o valor
                  └─ MISS --> busca na fonte --> SET com TTL --> devolve o valor

Invalidação
Aplicação -- atualiza fonte de dados --> DEL da chave antiga no cache

Pub/Sub
Publicador -- PUBLISH --> canal --> assinante conectado
                                  └─ assinante desconectado perde a mensagem
```

- **TTL:** tempo de vida de uma chave, contado em segundos.
- **Cache hit:** o valor procurado já estava no Redis.
- **Cache miss:** o valor não estava no Redis e precisou vir da fonte de dados.
- **Invalidação:** remoção do cache quando o dado original muda.
- **Canal:** nome usado para conectar publicadores e assinantes no Pub/Sub.
- **Pub/Sub:** comunicação em tempo real sem armazenamento das mensagens.

## Pré-requisitos

- Node.js 20 ou superior
- Docker Desktop com Docker Compose

## Iniciar o laboratório

Abra um terminal nesta pasta:

```bash
npm install
docker compose up -d --wait
```

Confira os containers:

```bash
docker compose ps
```

O Redis fica disponível para o Node.js em `localhost:6379`.

## Usar via HTTP com Express

Com o Redis em execução, inicie a API:

```bash
npm run api
```

Abra <http://localhost:3000> para visualizar a lista de rotas.

Para importar todas as requisições no Postman, use o arquivo `postman/Redis Semana 3.postman_collection.json`. A Collection já contém a variável `baseUrl` configurada como `http://localhost:3000` e separa os exemplos em TTL, Cache e Pub/Sub.

| Método | Rota | Conceito |
|--------|------|----------|
| `POST` | `/sessoes/:id` | cria uma sessão com TTL |
| `GET` | `/sessoes/:id` | consulta a sessão e o TTL restante |
| `PATCH` | `/sessoes/:id/ttl` | renova o TTL |
| `DELETE` | `/sessoes/:id` | remove a sessão |
| `GET` | `/produtos/:id` | demonstra `MISS` e `HIT` |
| `PUT` | `/produtos/:id` | atualiza o produto e invalida o cache |
| `POST` | `/notificacoes` | publica no Redis Pub/Sub |
| `GET` | `/eventos` | recebe notificações por SSE |

No PowerShell, crie e consulte uma sessão:

```powershell
Invoke-RestMethod -Method Post `
  -Uri http://localhost:3000/sessoes/1 `
  -ContentType "application/json" `
  -Body '{"nome":"Estudante","ttlSegundos":30}'

Invoke-RestMethod http://localhost:3000/sessoes/1
```

Faça duas buscas para observar `fonte de dados` e depois `cache`:

```powershell
Invoke-RestMethod http://localhost:3000/produtos/1
Invoke-RestMethod http://localhost:3000/produtos/1
```

Atualize o preço. A API altera a fonte simulada e remove a versão antiga do Redis:

```powershell
Invoke-RestMethod -Method Put `
  -Uri http://localhost:3000/produtos/1 `
  -ContentType "application/json" `
  -Body '{"preco":180}'
```

Para testar comunicação em tempo real, abra <http://localhost:3000/eventos> e publique em outro terminal:

```powershell
Invoke-RestMethod -Method Post `
  -Uri http://localhost:3000/notificacoes `
  -ContentType "application/json" `
  -Body '{"texto":"Pedido 42 foi aprovado"}'
```

SSE significa **Server-Sent Events**. O navegador mantém uma requisição HTTP aberta e o Express envia novos eventos por essa conexão sempre que o assinante Redis recebe uma publicação.

## Abrir o Redis Insight

Acesse <http://localhost:5540> no navegador. Na primeira abertura, aceite os termos e adicione uma conexão com estes dados:

- nome: `Redis estudo`
- host: `redis`
- porta: `6379`
- usuário e senha: deixe vazios

Use `redis`, e não `localhost`, porque o Redis Insight está em outro container e acessa o Redis pelo nome do serviço do Docker Compose.

No Redis Insight, a tela **Browser** permite ver as chaves e o TTL diminuindo em tempo real.

## 1. Criar uma sessão com TTL

Crie uma chave que expira depois de 30 segundos:

```bash
npm run ttl:criar
```

Consulte rapidamente o valor e o tempo restante:

```bash
npm run ttl:ver
```

Espere 30 segundos e consulte novamente. A chave terá sido removida automaticamente.

O comando usado pelo programa equivale a:

```text
SET estudo:sessao:usuario-1 "..." EX 30
TTL estudo:sessao:usuario-1
```

## 2. Renovar ou remover a expiração

Crie a sessão e renove o TTL para 60 segundos:

```bash
npm run ttl:criar
npm run ttl:renovar
npm run ttl:ver
```

Para manter a chave sem prazo de expiração:

```bash
npm run ttl:persistir
npm run ttl:ver
```

Interpretação do retorno de `TTL`:

| Retorno | Significado |
|---------|-------------|
| `30`, `29`, `28`... | segundos restantes |
| `-1` | a chave existe, mas não expira |
| `-2` | a chave não existe |

## 3. Cache-aside e invalidação

Execute:

```bash
npm run cache
```

O programa faz quatro operações:

1. Primeira busca: `MISS`; lê o produto da fonte simulada e salva no Redis.
2. Segunda busca: `HIT`; devolve diretamente o valor do Redis.
3. Atualização: muda o preço na fonte e executa `DEL` no cache.
4. Nova busca: `MISS`; lê o preço atualizado e recria o cache.

A fonte de dados é um `Map` em memória para manter o foco no padrão de cache. Em uma aplicação real ela poderia ser PostgreSQL, MySQL, MongoDB ou uma API.

O TTL de 60 segundos protege contra dados esquecidos no cache. A invalidação com `DEL` evita servir um preço antigo logo após uma atualização.

## 4. Pub/Sub em dois terminais

No terminal 1, inicie o assinante:

```bash
npm run assinar
```

No terminal 2, publique uma mensagem:

```bash
npm run publicar -- "Pedido 42 foi aprovado"
```

O terminal 1 recebe a mensagem imediatamente. O publicador também informa quantos assinantes receberam.

Agora encerre o assinante com `Ctrl+C` e publique outra mensagem. O resultado será `0`, porque o Redis Pub/Sub entrega somente para assinantes conectados naquele instante. Ele não armazena mensagens para leitura posterior.

Para eventos que não podem ser perdidos e precisam de reprocessamento, use uma solução durável, como Redis Streams, Kafka ou uma fila adequada.

## Inspecionar e limpar

Liste somente as chaves deste laboratório:

```bash
npm run status
```

Remova somente as chaves com prefixo `estudo:`:

```bash
npm run limpar
```

O laboratório não usa `FLUSHDB`, pois esse comando apagaria todas as chaves do banco Redis.

## Arquivos principais

- `compose.yaml`: inicia Redis 8 e Redis Insight.
- `src/api.js`: expõe TTL, cache, invalidação e Pub/Sub por HTTP com Express.
- `src/redis.js`: cria e encerra conexões com o Redis.
- `src/constantes.js`: guarda o nome do canal usado pelo Pub/Sub.
- `src/ttl.js`: demonstra `SET EX`, `TTL`, `EXPIRE` e `PERSIST`.
- `src/cache-service.js`: contém o padrão cache-aside e a invalidação.
- `src/cache-aside.js`: executa o fluxo de `MISS`, `HIT`, `DEL` e novo `MISS`.
- `src/assinar.js`: assina o canal usando uma conexão dedicada.
- `src/publicar.js`: publica uma mensagem no canal.
- `src/status.js`: mostra as chaves e seus TTLs.
- `src/limpar.js`: remove apenas as chaves do laboratório.
- `test/cache-service.test.js`: testa o cache sem depender do Docker.

## Comandos úteis

```bash
npm test
npm run status
docker compose ps
docker compose logs -f redis
docker compose down
docker compose down -v
```

`docker compose down` preserva os dados. `docker compose down -v` remove os volumes do Redis e do Redis Insight.

## Redis, RabbitMQ e Kafka

| Tecnologia | Ideia principal neste estudo |
|------------|-------------------------------|
| Redis | dados rápidos em memória, TTL, cache e comunicação efêmera |
| RabbitMQ | filas de trabalho, confirmação e roteamento de mensagens |
| Kafka | log durável de eventos, partições, offsets e replay |

Redis Pub/Sub não substitui automaticamente RabbitMQ ou Kafka. A escolha depende de precisar apenas de comunicação ao vivo ou também de durabilidade, confirmação e reprocessamento.

## Desafios

1. Troque o TTL da sessão de 30 para 10 segundos.
2. Adicione um segundo produto ao catálogo.
3. Remova a invalidação e observe o preço antigo continuar no cache.
4. Abra dois assinantes e confirme que ambos recebem a mesma publicação.
5. Publique sem assinantes e confirme que a mensagem não aparece depois.
6. Crie outro canal chamado `estudo:pedidos`.

Este ambiente não possui senha porque foi criado apenas para aprendizagem local. Não exponha a porta `6379` na internet e não copie essa configuração diretamente para produção.
