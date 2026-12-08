# Redis avançado: TTL, invalidação e Pub/Sub

O **Redis** é um banco de dados orientado a chaves que mantém os dados principalmente em memória. Ele é conhecido pela baixa latência e costuma ser usado como:

- cache;
- armazenamento de sessões;
- contador;
- rate limiter;
- ranking;
- armazenamento temporário;
- mecanismo de comunicação em tempo real;
- apoio para filas e processamento assíncrono.

Redis significa **Remote Dictionary Server**. Seu modelo mental básico é semelhante a um grande dicionário compartilhado:

```text
chave                         valor
-------------------------------------------------
usuario:1                     "Ana"
sessao:abc123                 JSON da sessão
cache:produto:10              JSON do produto
tentativas:login:usuario-1    3
```

Cada chave possui um tipo de valor e pode, opcionalmente, ter um tempo de expiração.

Neste tema, os conceitos principais são:

- **TTL**: tempo restante até uma chave expirar.
- **Expiração**: remoção automática de uma chave depois de um prazo.
- **Cache hit**: o valor procurado foi encontrado no cache.
- **Cache miss**: o valor não estava no cache.
- **Cache-aside**: a aplicação controla a leitura e o preenchimento do cache.
- **Invalidação**: remoção ou atualização de um valor que ficou desatualizado.
- **Pub/Sub**: publicação de mensagens para assinantes conectados a um canal.
- **Publisher**: cliente que publica uma mensagem.
- **Subscriber**: cliente que assina um canal e recebe mensagens.
- **Canal**: nome lógico usado para distribuir publicações.

---

# Por que o Redis é rápido?

O Redis trabalha principalmente com dados em memória RAM. A memória possui latência muito menor que leituras tradicionais em disco.

```text
Aplicação
    |
    | comando GET
    v
Redis em memória
    |
    | resposta
    v
Aplicação
```

Isso não significa que todo uso do Redis seja automaticamente rápido. Desempenho também depende de:

- comandos utilizados;
- tamanho das chaves e valores;
- quantidade de conexões;
- tráfego de rede;
- uso de memória;
- persistência configurada;
- distribuição de carga;
- existência de hot keys;
- operações que percorrem muitos elementos.

Redis é rápido, mas a aplicação ainda precisa escolher estruturas e padrões adequados.

---

# Redis não é apenas cache

É comum resumir Redis como cache, mas ele possui vários tipos de dados e diferentes formas de uso.

| Tipo | Ideia principal | Exemplos de uso |
|------|-----------------|-----------------|
| String | texto, número ou bytes | cache, sessão, contador |
| Hash | campos associados a uma chave | perfil, objeto, configurações |
| List | sequência ordenada | filas simples, histórico limitado |
| Set | conjunto sem repetição | permissões, usuários únicos |
| Sorted Set | conjunto ordenado por pontuação | ranking, prioridade |
| Stream | log persistido de eventos | filas, eventos, consumer groups |
| Bitmap | operações por bits | presença diária, flags |
| HyperLogLog | estimativa de cardinalidade | visitantes únicos |

O laboratório da Semana 3 usa principalmente **Strings**, pois os objetos são serializados como JSON.

```javascript
await cliente.set("cache:produto:1", JSON.stringify(produto));

const valor = await cliente.get("cache:produto:1");
const produto = JSON.parse(valor);
```

Redis não interpreta automaticamente o JSON armazenado em uma String. A serialização e a desserialização são responsabilidade da aplicação.

---

# Chaves

Uma chave identifica um valor dentro do banco Redis selecionado.

Um padrão comum é usar palavras separadas por dois-pontos:

```text
tipo:entidade:id
```

Exemplos:

```text
sessao:usuario:42
cache:produto:10
rate-limit:ip:192.168.0.10
pedido:status:900
```

No laboratório, todas as chaves recebem o prefixo `estudo:`:

```text
estudo:sessao:usuario-1
estudo:sessao:1
estudo:cache:produto:1
```

O prefixo ajuda a:

- identificar a finalidade da chave;
- evitar colisões de nomes;
- localizar dados do laboratório;
- remover apenas o que pertence ao estudo;
- separar aplicações que compartilham uma instância.

O comando de limpeza do laboratório remove somente `estudo:*`. Ele não usa `FLUSHDB`, pois `FLUSHDB` apagaria todas as chaves do banco atual.

---

# Comandos básicos

## SET

Armazena um valor:

```text
SET usuario:1 "Ana"
```

Com `node-redis`:

```javascript
await cliente.set("usuario:1", "Ana");
```

## GET

Consulta o valor de uma String:

```text
GET usuario:1
```

```javascript
const nome = await cliente.get("usuario:1");
```

Quando a chave não existe, o retorno é `nil` no CLI e `null` no cliente JavaScript.

## DEL

Remove uma ou mais chaves:

```text
DEL usuario:1
```

```javascript
const quantidade = await cliente.del("usuario:1");
```

O retorno informa quantas chaves foram removidas.

## EXISTS

Verifica se a chave existe:

```text
EXISTS usuario:1
```

O retorno é `1` quando existe e `0` quando não existe.

---

# TTL

TTL significa **Time To Live**, ou tempo de vida. Ele determina por quanto tempo uma chave continua válida.

```text
Chave criada com TTL de 30 segundos
      |
      v
30 -> 29 -> 28 -> ... -> 1 -> 0
                                |
                                v
                         chave removida
```

TTL é útil para dados que naturalmente deixam de ser válidos:

- sessões;
- tokens temporários;
- códigos de verificação;
- cache;
- bloqueios distribuídos;
- contadores de rate limiting;
- dados temporários de processamento.

Uma chave sem expiração continua existindo até ser removida ou sobrescrita.

---

# Criando uma chave com expiração

É possível criar o valor e o TTL no mesmo comando:

```text
SET sessao:1 "dados" EX 30
```

`EX 30` significa expiração em 30 segundos.

Com Node.js:

```javascript
await cliente.set(
  "estudo:sessao:usuario-1",
  JSON.stringify(sessao),
  { EX: 30 },
);
```

O envio de valor e expiração no mesmo comando é mais seguro que executar dois comandos separados:

```text
SET chave valor
EXPIRE chave 30
```

Se a aplicação encerrar entre esses dois comandos, a chave pode ficar sem expiração. `SET` com `EX` aplica valor e prazo de forma atômica.

Opções relacionadas:

| Opção | Significado |
|-------|-------------|
| `EX` | prazo em segundos |
| `PX` | prazo em milissegundos |
| `EXAT` | instante Unix em segundos |
| `PXAT` | instante Unix em milissegundos |
| `NX` | grava somente se a chave não existir |
| `XX` | grava somente se a chave existir |

Exemplo de criação condicional:

```text
SET codigo:email "847291" EX 300 NX
```

---

# Consultando o TTL

O comando `TTL` retorna o prazo restante em segundos:

```text
TTL estudo:sessao:usuario-1
```

Interpretação:

| Retorno | Significado |
|---------|-------------|
| número positivo | segundos restantes |
| `0` | menos de um segundo restante |
| `-1` | a chave existe, mas não possui expiração |
| `-2` | a chave não existe |

Para precisão em milissegundos, existe `PTTL`:

```text
PTTL estudo:sessao:usuario-1
```

No Node.js:

```javascript
const ttl = await cliente.ttl("estudo:sessao:usuario-1");
```

É importante diferenciar `-1` de `-2`:

```text
-1 -> existe para sempre, se ninguém remover
-2 -> não existe
```

---

# EXPIRE

`EXPIRE` adiciona ou atualiza a expiração de uma chave existente:

```text
EXPIRE estudo:sessao:usuario-1 60
```

```javascript
const renovada = await cliente.expire(
  "estudo:sessao:usuario-1",
  60,
);
```

Se a chave existir, o TTL passa a ser 60 segundos. Se ela não existir, o prazo não pode ser aplicado.

Isso permite criar uma sessão deslizante:

```text
Usuário faz uma requisição
        |
        v
Sessão ainda existe?
        |
       sim
        |
        v
EXPIRE sessão 30 minutos
```

Enquanto o usuário continua ativo, a sessão é renovada. Depois de um período sem atividade, ela expira.

Opções condicionais de `EXPIRE`:

| Opção | Aplica o prazo quando... |
|-------|--------------------------|
| `NX` | a chave ainda não possui TTL |
| `XX` | a chave já possui TTL |
| `GT` | o novo prazo é maior que o atual |
| `LT` | o novo prazo é menor que o atual |

---

# PERSIST

`PERSIST` remove a expiração sem remover o valor:

```text
PERSIST estudo:sessao:usuario-1
```

Depois disso:

```text
TTL estudo:sessao:usuario-1
```

Retorna:

```text
-1
```

Fluxo:

```text
chave com TTL
     |
     | PERSIST
     v
chave sem expiração
```

Use `PERSIST` apenas quando o dado realmente precisar deixar de ser temporário. Remover o TTL de chaves de cache pode fazer valores antigos ocuparem memória indefinidamente.

---

# Como a expiração acontece

Redis utiliza duas formas principais para expirar chaves:

## Expiração passiva

Quando um cliente tenta acessar uma chave vencida, o Redis percebe que o prazo terminou e remove a chave antes de responder.

```text
GET chave vencida
      |
      v
Redis verifica o prazo
      |
      v
remove e retorna ausência
```

## Expiração ativa

Redis também examina periodicamente uma amostra de chaves com TTL e remove chaves vencidas, mesmo que ninguém tente acessá-las.

Por isso, TTL não deve ser tratado como um agendador de tarefas de negócio. Ele garante que a chave deixe de ser considerada válida, mas uma aplicação não deve depender da execução de uma ação exatamente no milissegundo da expiração.

---

# Sobrescrita e TTL

Alguns comandos podem manter ou remover o TTL dependendo de como alteram a chave.

Sobrescrever com `SET` normalmente substitui o valor e remove o TTL anterior, a menos que uma opção adequada seja usada:

```text
SET chave "A" EX 60
SET chave "B"
TTL chave
```

Resultado:

```text
-1
```

Já operações que modificam uma estrutura sem substituir toda a chave podem preservar a expiração. Sempre confirme o comportamento do comando utilizado.

---

# Cache

Cache é uma camada de acesso rápido que guarda uma cópia temporária de dados obtidos de uma fonte mais lenta ou mais cara.

```text
Aplicação
   |
   | consulta
   v
Cache rápido
   |
   | se necessário
   v
Banco de dados ou API
```

Exemplos de fonte original:

- PostgreSQL;
- MySQL;
- MongoDB;
- API externa;
- arquivo;
- cálculo caro;
- outro microsserviço.

O cache normalmente não é a fonte oficial do dado. Ele contém uma representação temporária criada para reduzir latência e carga.

---

# Cache hit e cache miss

## Cache hit

O valor foi encontrado no Redis:

```text
Aplicação -> GET cache:produto:1 -> valor encontrado
```

Resultado:

- menor latência;
- nenhuma consulta à fonte principal;
- menor carga no banco.

## Cache miss

O valor não estava no Redis:

```text
Aplicação -> GET cache:produto:1 -> null
          -> consulta banco
          -> SET cache:produto:1
          -> devolve resposta
```

Um miss pode ocorrer porque:

- a chave nunca foi criada;
- o TTL terminou;
- houve invalidação;
- o Redis foi reiniciado sem recuperar o valor;
- a chave foi removida por política de memória;
- o nome da chave está incorreto.

---

# Hit rate

Hit rate mede a proporção de buscas atendidas pelo cache:

```text
hit rate = hits / (hits + misses)
```

Exemplo:

```text
900 hits
100 misses

hit rate = 900 / 1000 = 90%
```

Uma taxa alta geralmente reduz carga e latência, mas não garante sozinha que o cache esteja correto. Um cache com muitos hits pode estar entregando dados antigos se a invalidação estiver errada.

---

# Cache-aside

No padrão **cache-aside**, a aplicação controla explicitamente o cache.

## Fluxo de leitura

```text
Cliente pede produto
        |
        v
Aplicação consulta Redis
        |
    +---+---+
    |       |
   HIT     MISS
    |       |
    |       v
    |   consulta fonte
    |       |
    |       v
    |   salva no Redis com TTL
    |       |
    +---+---+
        |
        v
   devolve produto
```

Pseudocódigo:

```javascript
async function buscarProduto(id) {
  const chave = `cache:produto:${id}`;
  const valor = await redis.get(chave);

  if (valor) {
    return JSON.parse(valor);
  }

  const produto = await banco.buscarProduto(id);

  if (produto) {
    await redis.set(chave, JSON.stringify(produto), { EX: 60 });
  }

  return produto;
}
```

Vantagens:

- apenas dados realmente consultados entram no cache;
- o fluxo é simples de entender;
- falhas de cache podem ser tratadas pela aplicação;
- TTL pode ser escolhido por entidade.

Desvantagens:

- a primeira consulta sempre é mais lenta;
- a aplicação precisa implementar o padrão;
- concorrência pode causar várias consultas simultâneas em um miss;
- dados podem ficar desatualizados até o TTL ou a invalidação.

---

# Invalidação de cache

Invalidar significa impedir que uma cópia antiga continue sendo usada depois que o dado original mudou.

Exemplo:

```text
Banco: produto custa R$ 150
Cache: produto custa R$ 150

Banco atualizado para R$ 180
Cache ainda contém R$ 150
```

Sem invalidação, usuários podem receber o preço antigo.

No padrão simples do laboratório:

```text
1. Atualizar a fonte de dados
2. Executar DEL na chave do cache
3. Próxima leitura produz MISS
4. Cache é recriado com o valor novo
```

```javascript
async function atualizarProduto(id, alteracoes) {
  const produto = await banco.atualizar(id, alteracoes);
  await redis.del(`cache:produto:${id}`);
  return produto;
}
```

Esse padrão é chamado de **invalidate on write**.

---

# Por que remover em vez de atualizar o cache?

Depois de alterar o banco, existem duas possibilidades:

## Atualizar o cache

```text
UPDATE banco
SET cache com novo valor
```

Pode evitar o próximo miss, mas exige construir corretamente a nova representação em todos os lugares.

## Remover o cache

```text
UPDATE banco
DEL cache
```

É mais simples. A próxima leitura reconstrói a cópia a partir da fonte oficial.

No laboratório, usamos `DEL` para deixar o fluxo de consistência explícito.

---

# Ordem da atualização e invalidação

O fluxo mais simples é:

```text
1. atualizar banco
2. remover cache
```

Se a aplicação remover o cache primeiro e falhar antes de atualizar o banco, uma leitura concorrente pode recriar o cache com o valor antigo.

Mesmo atualizando o banco antes de remover o cache, sistemas com alta concorrência podem apresentar condições de corrida. Estratégias mais avançadas incluem:

- versionamento de chaves;
- invalidação dupla com atraso;
- eventos de mudança;
- Change Data Capture;
- locks curtos;
- atualização transacional via padrões externos;
- TTL pequeno como limite de segurança.

Não existe uma estratégia universal. A escolha depende de quanto dado antigo pode ser tolerado.

---

# TTL não substitui invalidação

TTL e invalidação trabalham juntos, mas resolvem problemas diferentes.

```text
TTL
limita por quanto tempo a chave pode sobreviver

Invalidação
remove a chave quando sabemos que o dado mudou
```

Exemplo:

```text
TTL = 10 minutos
produto muda agora
```

Sem invalidação, o cache pode entregar o valor antigo por quase dez minutos. Com invalidação, a chave é removida imediatamente.

O TTL funciona como uma proteção adicional caso alguma invalidação falhe.

---

# Estratégias de cache

## Cache-aside

A aplicação consulta o cache, busca a fonte no miss e preenche o Redis.

```text
Aplicação controla leitura e escrita do cache
```

## Read-through

A camada de cache sabe como buscar a fonte quando ocorre miss.

```text
Aplicação -> cache -> fonte
```

A aplicação enxerga uma abstração única.

## Write-through

A escrita passa pelo cache, que atualiza a fonte de dados de forma síncrona.

```text
Aplicação -> cache -> banco
```

## Write-behind

A aplicação escreve no cache, e a atualização da fonte acontece depois.

```text
Aplicação -> cache -> fila interna -> banco
```

Pode melhorar desempenho, mas adiciona risco e complexidade porque o dado ainda não chegou à fonte durável.

## Refresh-ahead

O sistema renova valores populares antes que expirem, reduzindo misses em chaves muito acessadas.

O laboratório utiliza **cache-aside com invalidação por DEL**.

---

# Problemas comuns de cache

## Cache stampede

Uma chave popular expira. Muitas requisições percebem o miss ao mesmo tempo e consultam o banco juntas.

```text
chave popular expira
       |
       +--> requisição 1 -> banco
       +--> requisição 2 -> banco
       +--> requisição 3 -> banco
       +--> requisição 4 -> banco
```

Possíveis mitigações:

- lock por chave;
- single-flight dentro da aplicação;
- renovação antecipada;
- stale-while-revalidate;
- TTL com jitter;
- limitar concorrência.

## Cache avalanche

Muitas chaves expiram aproximadamente no mesmo instante, gerando uma onda de misses.

Mitigações:

- adicionar variação aleatória ao TTL;
- evitar prazos idênticos para grandes lotes;
- aquecer gradualmente o cache;
- proteger a fonte com limites.

Exemplo de jitter:

```javascript
const ttl = 300 + Math.floor(Math.random() * 60);
```

## Cache penetration

Requisições repetidas buscam dados que não existem. Como a aplicação não salva o resultado ausente, toda tentativa chega ao banco.

Mitigações:

- cache negativo com TTL curto;
- validação de entrada;
- Bloom Filter;
- rate limiting.

Exemplo conceitual:

```text
cache:produto:999 = "NAO_ENCONTRADO"
TTL = 20 segundos
```

## Hot key

Uma única chave recebe tráfego muito maior que as outras e concentra carga em um nó.

Mitigações possíveis:

- cache local adicional;
- replicação de leitura;
- divisão da chave quando a semântica permitir;
- proteção contra tráfego abusivo;
- distribuição de dados.

## Dados grandes

Valores excessivamente grandes consomem memória, aumentam tráfego de rede e tornam serialização mais cara.

É melhor armazenar somente o necessário e monitorar tamanho de chaves e valores.

---

# Eviction x expiration

São mecanismos diferentes.

## Expiration

A chave possui um TTL definido pela aplicação e deixa de existir quando o prazo termina.

## Eviction

Redis remove chaves devido à pressão de memória, conforme a política `maxmemory-policy`.

Exemplos de políticas:

- `noeviction`;
- `allkeys-lru`;
- `allkeys-lfu`;
- `volatile-lru`;
- `volatile-ttl`;
- `allkeys-random`.

Uma chave pode ser removida antes do TTL se a política de memória permitir eviction. Por isso, cache deve tolerar misses a qualquer momento.

---

# Pub/Sub

Pub/Sub significa **Publish/Subscribe**.

Um cliente publica uma mensagem em um canal. Todos os clientes atualmente inscritos nesse canal recebem a publicação.

```text
                  +--> Subscriber A
Publisher -> Canal+--> Subscriber B
                  +--> Subscriber C
```

Os participantes são:

- **publisher**: envia mensagens;
- **channel**: nome lógico da comunicação;
- **subscriber**: recebe publicações do canal.

O publisher não precisa conhecer cada subscriber.

---

# Publicando e assinando

Comandos no Redis CLI:

Terminal 1:

```text
SUBSCRIBE estudo:notificacoes
```

Terminal 2:

```text
PUBLISH estudo:notificacoes "Pedido aprovado"
```

O retorno de `PUBLISH` informa quantos assinantes receberam a publicação naquele momento.

Com `node-redis`:

```javascript
await publicador.publish(
  "estudo:notificacoes",
  JSON.stringify(evento),
);
```

Assinatura:

```javascript
await assinante.subscribe("estudo:notificacoes", (mensagem) => {
  console.log(JSON.parse(mensagem));
});
```

---

# Pub/Sub não armazena mensagens

Redis Pub/Sub é uma comunicação efêmera.

```text
Subscriber conectado
        |
        | publicação
        v
recebe a mensagem
```

```text
Subscriber desconectado
        |
        | publicação
        v
perde a mensagem
```

Se um subscriber se conectar depois, ele não recebe publicações antigas.

Não existem no Pub/Sub tradicional:

- fila de mensagens antigas;
- replay;
- offset;
- confirmação durável;
- redelivery;
- consumer group;
- DLQ automática.

O modelo de entrega é **at-most-once**: a mensagem é entregue uma vez ou pode não ser entregue.

---

# Quando usar Pub/Sub?

Pub/Sub é adequado quando o valor da mensagem está no tempo real e perder publicações durante uma desconexão é aceitável.

Exemplos:

- indicador de digitação;
- presença online;
- atualização de dashboard;
- placar ao vivo;
- notificações efêmeras;
- sinal de invalidação de cache;
- distribuição entre servidores WebSocket;
- atualização visual que pode ser reconciliada depois.

Não é adequado quando cada mensagem precisa ser processada com garantia.

---

# Conexão dedicada para assinatura

Um cliente em modo subscriber recebe mensagens pelo socket aberto e não deve ser reutilizado como cliente normal de comandos.

Com `node-redis`, cria-se uma conexão duplicada:

```javascript
const cliente = createClient();
await cliente.connect();

const assinante = cliente.duplicate();
await assinante.connect();

await assinante.subscribe("estudo:notificacoes", callback);
```

Modelo:

```text
Conexão normal
  GET, SET, DEL, PUBLISH

Conexão assinante
  SUBSCRIBE e recebimento de mensagens
```

Separar as conexões deixa claro que uma delas está dedicada ao fluxo de assinatura.

---

# Pattern subscription

Além de `SUBSCRIBE`, existe `PSUBSCRIBE`, que permite padrões:

```text
PSUBSCRIBE pedidos:*
```

Pode receber:

```text
pedidos:criados
pedidos:pagos
pedidos:cancelados
```

Use padrões com cuidado. Uma assinatura muito ampla pode receber tráfego desnecessário.

---

# Pub/Sub x Redis Streams

Redis Streams mantém eventos armazenados e possui conceitos adequados para processamento durável.

| Pub/Sub | Redis Streams |
|---------|---------------|
| mensagem efêmera | mensagem persistida |
| somente assinantes online recebem | consumidores podem ler depois |
| sem replay | permite releitura |
| sem consumer group durável | possui consumer groups |
| at-most-once | pode modelar processamento com confirmação |
| simples para broadcast ao vivo | melhor para trabalho e histórico |

Regra mental:

```text
Precisa somente de comunicação ao vivo?
    -> Pub/Sub

Precisa armazenar, confirmar ou reprocessar?
    -> Streams ou outra tecnologia durável
```

---

# Redis Pub/Sub x RabbitMQ x Kafka

```text
Redis Pub/Sub
Publisher -> Channel -> Subscribers online

RabbitMQ
Producer -> Exchange -> Queue -> Consumer -> ACK

Kafka
Producer -> Topic/Partition -> Consumer Group -> Offset
```

| Aspecto | Redis Pub/Sub | RabbitMQ | Kafka |
|---------|---------------|----------|-------|
| Armazenamento principal | não armazena publicações | filas armazenam até processamento | log retido em partitions |
| Cliente offline | perde a publicação | mensagem pode aguardar na fila | grupo pode ler depois |
| Confirmação | não há ACK durável do processamento | ACK/NACK | commit de offset |
| Replay | não | não é o modelo principal | sim, durante retenção |
| Roteamento | canais e padrões | exchanges, bindings e routing keys | topics, keys e partitions |
| Uso típico | broadcast em tempo real | filas e comandos | eventos duráveis e streaming |

As tecnologias podem coexistir. Redis pode servir cache e presença; RabbitMQ pode distribuir tarefas; Kafka pode manter histórico de eventos.

---

# Invalidação distribuída com Pub/Sub

Imagine várias instâncias com cache local:

```text
API A possui cache local
API B possui cache local
API C possui cache local
```

Quando API A atualiza um produto, as outras instâncias precisam saber que suas cópias ficaram antigas.

```text
API A atualiza produto
      |
      v
PUBLISH cache:invalidar produto:1
      |
      +--> API A remove cache local
      +--> API B remove cache local
      +--> API C remove cache local
```

Esse padrão é útil, mas a mensagem continua efêmera. Uma instância desconectada pode perder a invalidação. Sistemas que exigem consistência mais forte precisam de versionamento, reconciliação ou eventos duráveis.

---

# Node.js e node-redis

O pacote oficial utilizado no laboratório é `redis`, também chamado de `node-redis`.

Instalação:

```bash
npm install redis
```

Conexão:

```javascript
import { createClient } from "redis";

const cliente = createClient({
  url: "redis://localhost:6379",
});

cliente.on("error", (erro) => {
  console.error(erro);
});

await cliente.connect();
```

Encerramento:

```javascript
await cliente.quit();
```

Estados úteis:

```text
cliente.isOpen   socket aberto
cliente.isReady  pronto para comandos
```

Aplicações de longa duração normalmente mantêm e reutilizam conexões. Abrir uma conexão Redis nova em toda requisição HTTP desperdiça recursos e aumenta latência.

---

# Redis com Express

No laboratório, Express expõe os conceitos por HTTP:

```text
Postman ou navegador
        |
        | HTTP
        v
Express
        |
        | comandos Redis
        v
Redis
```

O Postman não acessa o Redis diretamente. Ele chama uma rota Express, e a API executa `GET`, `SET`, `TTL`, `EXPIRE`, `DEL` ou `PUBLISH`.

Rotas:

| Método | Rota | Conceito |
|--------|------|----------|
| `POST` | `/sessoes/:id` | criar sessão com TTL |
| `GET` | `/sessoes/:id` | consultar sessão e TTL |
| `PATCH` | `/sessoes/:id/ttl` | renovar TTL |
| `DELETE` | `/sessoes/:id` | remover sessão |
| `GET` | `/produtos/:id` | cache hit e miss |
| `PUT` | `/produtos/:id` | atualizar e invalidar cache |
| `POST` | `/notificacoes` | publicar no Pub/Sub |
| `GET` | `/eventos` | receber eventos por SSE |

---

# Fluxo HTTP do TTL

Requisição:

```http
POST /sessoes/1
Content-Type: application/json

{
  "nome": "Estudante",
  "ttlSegundos": 30
}
```

Fluxo:

```text
Postman
   |
   | POST /sessoes/1
   v
Express
   |
   | SET estudo:sessao:1 JSON EX 30
   v
Redis
```

Consulta:

```http
GET /sessoes/1
```

Express executa:

```text
GET estudo:sessao:1
TTL estudo:sessao:1
```

Quando a chave expira, a rota responde `404`.

Renovação:

```http
PATCH /sessoes/1/ttl
Content-Type: application/json

{
  "ttlSegundos": 60
}
```

Comando equivalente:

```text
EXPIRE estudo:sessao:1 60
```

---

# Fluxo HTTP do cache

Primeira requisição:

```http
GET /produtos/1
```

```text
GET Redis
   |
   v
MISS
   |
   v
fonte simulada em memória
   |
   v
SET cache com TTL 60
   |
   v
resposta origem="fonte de dados"
```

Segunda requisição:

```text
GET Redis
   |
   v
HIT
   |
   v
resposta origem="cache"
```

Atualização:

```http
PUT /produtos/1
Content-Type: application/json

{
  "preco": 180
}
```

```text
Atualiza fonte simulada
        |
        v
DEL estudo:cache:produto:1
        |
        v
próxima consulta será MISS
```

---

# SSE como ponte para Pub/Sub

SSE significa **Server-Sent Events**. É uma conexão HTTP mantida aberta para que o servidor envie eventos ao navegador ou cliente.

No laboratório:

```text
Cliente abre GET /eventos
        |
        v
Express mantém SSE aberto
        |
        v
Conexão subscriber recebe Redis Pub/Sub
        |
        v
Express escreve evento no SSE
```

Publicação:

```http
POST /notificacoes
Content-Type: application/json

{
  "texto": "Pedido aprovado"
}
```

Fluxo completo:

```text
Postman A
   |
   | POST /notificacoes
   v
Express
   |
   | PUBLISH estudo:notificacoes
   v
Redis Pub/Sub
   |
   v
Subscriber da API
   |
   | SSE
   v
Postman B ou navegador em GET /eventos
```

SSE é unidirecional: servidor envia para cliente. WebSocket permite comunicação bidirecional. No laboratório, o envio ocorre por uma requisição POST e o recebimento pelo SSE.

---

# Topologia do laboratório

```text
Docker Compose
├── redis-estudo
│   ├── Redis 8
│   ├── porta 6379
│   ├── AOF habilitado
│   └── volume redis-data
│
└── redis-insight-estudo
    ├── porta 5540
    └── volume redis-insight-data

Node.js
└── Express na porta 3000
    ├── conexão normal Redis
    └── conexão dedicada de subscriber
```

Endereços:

```text
API Express:   http://localhost:3000
Redis Insight: http://localhost:5540
Redis Node.js: redis://localhost:6379
```

Dentro da rede Docker, Redis Insight usa:

```text
host: redis
port: 6379
```

`localhost` dentro do container apontaria para o próprio Redis Insight, não para o container Redis.

---

# Persistência: RDB e AOF

Redis mantém os dados em memória, mas pode persistir informações em disco.

## RDB

Cria snapshots do conjunto de dados em determinados momentos.

Vantagens:

- arquivo compacto;
- inicialização e backup simples;
- menor volume de escrita contínua.

Risco:

- alterações depois do último snapshot podem ser perdidas.

## AOF

Registra operações de escrita em um arquivo append-only.

No laboratório:

```text
redis-server --appendonly yes --appendfsync everysec
```

`appendfsync everysec` sincroniza periodicamente o AOF. É uma escolha didática que equilibra desempenho e durabilidade.

Persistência não transforma Pub/Sub em comunicação durável. AOF e RDB armazenam dados Redis, mas publicações de canais não viram um histórico para novos subscribers.

---

# Redis Insight

Redis Insight é a interface visual usada no laboratório.

Ela permite:

- listar chaves;
- pesquisar por prefixo;
- visualizar valores;
- acompanhar TTL;
- executar comandos;
- observar tipos de dados;
- inspecionar uso de memória;
- trabalhar com recursos adicionais do Redis.

Para observar TTL:

```text
1. executar npm run ttl:criar
2. abrir a chave estudo:sessao:usuario-1
3. observar o prazo diminuir
4. atualizar a tela depois da expiração
```

Canais Pub/Sub não aparecem como chaves, porque canal não é um valor armazenado no keyspace.

---

# Executando o laboratório

Abra o Docker Desktop e aguarde o engine iniciar.

Na pasta `Exercises`:

```bash
npm install
docker compose up -d --wait
```

Para usar a API HTTP:

```bash
npm run api
```

Para testar TTL pelos scripts:

```bash
npm run ttl:criar
npm run ttl:ver
npm run ttl:renovar
npm run ttl:persistir
```

Para demonstrar cache-aside:

```bash
npm run cache
```

Para Pub/Sub em terminais:

Terminal 1:

```bash
npm run assinar
```

Terminal 2:

```bash
npm run publicar -- "Pedido aprovado"
```

Inspeção e limpeza:

```bash
npm run status
npm run limpar
```

Testes:

```bash
npm test
```

---

# Arquivos do laboratório

| Arquivo | Responsabilidade |
|---------|------------------|
| `compose.yaml` | inicia Redis e Redis Insight |
| `src/redis.js` | cria, conecta e encerra clientes Redis |
| `src/ttl.js` | demonstra `SET EX`, `TTL`, `EXPIRE` e `PERSIST` |
| `src/cache-service.js` | implementa catálogo, cache e serviço cache-aside |
| `src/cache-aside.js` | executa MISS, HIT, invalidação e novo MISS |
| `src/constantes.js` | guarda o nome do canal Pub/Sub |
| `src/assinar.js` | mantém uma conexão assinante |
| `src/publicar.js` | publica mensagens no canal |
| `src/api.js` | expõe os conceitos por HTTP e SSE |
| `src/status.js` | lista chaves e TTLs do laboratório |
| `src/limpar.js` | remove somente chaves com prefixo `estudo:` |
| `test/cache-service.test.js` | testa hit, miss e invalidação |
| `postman/*.json` | Collection pronta para importar no Postman |

---

# Fluxo dos arquivos de conexão

`src/redis.js` centraliza a URL:

```text
REDIS_URL
    |
    +--> variável de ambiente, se existir
    |
    +--> redis://localhost:6379 como padrão
```

Isso permite trocar o Redis sem alterar todos os scripts:

```powershell
$env:REDIS_URL="redis://usuario:senha@servidor:6379"
npm run api
```

Credenciais reais não devem ser salvas diretamente no repositório.

---

# Erros comuns

## Docker daemon não está funcionando

Mensagem:

```text
this error may indicate that the docker daemon is not running
```

Solução:

1. abrir o Docker Desktop;
2. aguardar o engine iniciar;
3. executar novamente:

```bash
docker compose up -d --wait
```

## ECONNREFUSED na porta 6379

A aplicação Node.js não conseguiu acessar o Redis.

Verifique:

```bash
docker compose ps
docker compose logs redis
```

## Redis Insight abre, mas não conecta

Na interface executada pelo Compose, use:

```text
host: redis
port: 6379
```

Não use `localhost` para a conexão criada dentro do container Redis Insight.

## TTL retorna -2

A chave não existe. Ela pode ter expirado ou nunca ter sido criada.

```bash
npm run ttl:criar
npm run ttl:ver
```

## TTL retorna -1

A chave existe sem expiração. Isso pode ter acontecido depois de `PERSIST` ou de um `SET` que removeu o TTL anterior.

## Fila ou canal parece vazio

Pub/Sub não é fila. O canal não armazena mensagens e não aparece como chave. É necessário manter o subscriber conectado antes da publicação.

## PUBLISH retorna 0

Nenhum subscriber estava conectado ao canal naquele momento. A mensagem não ficou aguardando.

## Segunda busca continua dando MISS

Possíveis causas:

- TTL curto demais;
- chave removida entre as requisições;
- IDs diferentes;
- API reiniciada e fonte simulada recriada;
- Redis indisponível;
- nome de chave inconsistente.

## Dados antigos no cache

Verifique se a atualização executa `DEL` na mesma chave consultada pela leitura.

```text
leitura:    estudo:cache:produto:1
invalida:   estudo:cache:produto:1
```

Pequenas diferenças de prefixo criam chaves diferentes.

---

# Segurança

O laboratório expõe Redis em `localhost:6379` sem senha apenas para estudo local.

Em produção:

- não exponha Redis diretamente à internet;
- use rede privada e firewall;
- configure ACLs;
- use TLS quando necessário;
- proteja credenciais;
- aplique princípio do menor privilégio;
- limite comandos administrativos;
- monitore conexões e memória;
- mantenha versões atualizadas;
- configure backups e recuperação;
- defina `maxmemory` e política de eviction;
- não trate cache como única cópia de dados importantes.

Uma instância Redis aberta na internet pode permitir leitura, alteração ou remoção de dados.

---

# Boas práticas de TTL

- Use TTL em dados temporários.
- Prefira `SET` com `EX` ou `PX` quando valor e prazo nascem juntos.
- Não deixe chaves de cache sem expiração por acidente.
- Escolha o TTL de acordo com a tolerância a dados antigos.
- Adicione jitter quando muitas chaves forem criadas juntas.
- Monitore chaves sem TTL que deveriam expirar.
- Lembre que sobrescrever uma chave pode alterar seu TTL.
- Não use expiração como agendador exato de tarefas críticas.
- Considere o custo de reconstrução depois de um miss.

---

# Boas práticas de cache

- Defina claramente qual sistema é a fonte oficial.
- Use nomes de chave previsíveis e versionados quando necessário.
- Invalide o cache depois de atualizar a fonte.
- Use TTL como proteção adicional.
- Meça hit rate, latência e carga na fonte.
- Trate Redis indisponível sem derrubar toda a aplicação quando possível.
- Evite payloads grandes.
- Planeje stampede, avalanche e penetration.
- Não armazene dados sensíveis sem proteção adequada.
- Documente serialização e contrato do valor.
- Considere cache negativo com prazo curto para ausências repetidas.
- Teste concorrência e falhas parciais.

---

# Boas práticas de Pub/Sub

- Use Pub/Sub apenas quando perda durante desconexão for aceitável.
- Mantenha uma conexão dedicada para o subscriber.
- Use nomes de canal claros.
- Valide e versione o payload.
- Trate JSON inválido sem encerrar o subscriber.
- Monitore subscribers conectados e falhas de reconexão.
- Use Streams, RabbitMQ ou Kafka quando precisar de durabilidade.
- Não confunda quantidade retornada por `PUBLISH` com confirmação de processamento.
- Mantenha estado durável em chaves ou outro banco; use o canal como sinal.

---

# Exemplo completo de loja

Uma API consulta e atualiza produtos.

## Leitura

```text
1. Cliente solicita produto 1.
2. API consulta estudo:cache:produto:1.
3. Redis retorna null.
4. API consulta o banco.
5. API grava JSON com TTL de 60 segundos.
6. API devolve o produto.
7. Próxima consulta encontra o cache.
```

## Atualização

```text
1. Administrador muda o preço.
2. API atualiza o banco.
3. API executa DEL na chave do produto.
4. API publica produto:atualizado.
5. Serviços online recebem a notificação.
6. Próxima leitura recria o cache.
```

```text
Cliente
   |
   v
API Express
   |
   +--> Redis cache
   |       |
   |       +--> HIT: resposta rápida
   |       +--> MISS: consulta banco
   |
   +--> Banco de dados
   |
   +--> Redis Pub/Sub
           |
           +--> dashboard
           +--> serviço WebSocket
           +--> outras APIs
```

---

# Comparando os conceitos

| Conceito | Responsabilidade |
|----------|------------------|
| Key | identificar um valor |
| Value | armazenar o dado associado |
| TTL | limitar o tempo de vida |
| EXPIRE | adicionar ou renovar o prazo |
| PERSIST | remover o prazo sem apagar o valor |
| Cache hit | atender a leitura pelo cache |
| Cache miss | buscar a fonte e possivelmente preencher o cache |
| Cache-aside | colocar a aplicação no controle do cache |
| Invalidação | impedir uso de cópia desatualizada |
| Publisher | publicar uma mensagem |
| Channel | nome lógico do broadcast |
| Subscriber | receber publicações enquanto conectado |
| SSE | levar eventos do servidor ao cliente por HTTP aberto |

---

# TTL x invalidação

| TTL | Invalidação |
|-----|------------|
| acontece pelo tempo | acontece porque o dado mudou |
| remove automaticamente | aplicação executa `DEL` ou atualização |
| limita staleness | reduz staleness imediatamente |
| protege contra esquecimento | depende do fluxo de escrita |
| não conhece regra de negócio | reage à regra de negócio |

Use os dois quando a aplicação precisa de cache confiável.

---

# Cache x fonte de dados

| Cache | Fonte de dados |
|-------|----------------|
| otimizado para acesso rápido | otimizada para verdade e durabilidade |
| cópia temporária | dado oficial |
| pode desaparecer | deve preservar o estado necessário |
| aceita miss | não deve depender do cache para existir |
| normalmente possui TTL | segue ciclo de vida do negócio |

---

# Resumo

| Recurso | Resolve |
|---------|---------|
| TTL | remoção automática de dados temporários |
| `SET EX` | criação atômica de valor com prazo |
| `TTL` | inspeção do tempo restante |
| `EXPIRE` | renovação de prazo |
| `PERSIST` | transformação em chave sem expiração |
| Cache-aside | redução de latência e carga na fonte |
| `DEL` na atualização | invalidação explícita |
| TTL do cache | limite máximo para cópia antiga |
| Pub/Sub | broadcast para clientes online |
| conexão duplicada | separação entre comandos e assinatura |
| SSE | entrega HTTP em tempo real do servidor ao cliente |

---

# Fluxo mental

```text
Preciso guardar um dado temporário?
            |
            v
       SET com TTL
            |
            v
Redis remove quando expirar

Preciso acelerar leituras repetidas?
            |
            v
       Cache-aside
            |
       +----+----+
       |         |
      HIT       MISS
       |         |
       |     busca fonte
       |         |
       |     salva com TTL
       +----+----+
            |
            v
        devolve dado

O dado original mudou?
            |
            v
       atualiza fonte
            |
            v
        DEL cache

Preciso avisar clientes online?
            |
            v
          PUBLISH
            |
            v
Subscribers conectados recebem

Preciso que clientes offline recebam depois?
            |
            v
Pub/Sub não basta: usar mecanismo durável
```

---

# Referências

- Documentação oficial do Redis: https://redis.io/docs/latest/
- Redis keyspace e expiração: https://redis.io/docs/latest/develop/using-commands/keyspace/
- Comando `SET`: https://redis.io/docs/latest/commands/set/
- Comando `GET`: https://redis.io/docs/latest/commands/get/
- Comando `TTL`: https://redis.io/docs/latest/commands/ttl/
- Comando `EXPIRE`: https://redis.io/docs/latest/commands/expire/
- Comando `PERSIST`: https://redis.io/docs/latest/commands/persist/
- Cache-aside com Redis: https://redis.io/docs/latest/develop/use-cases/cache-aside/
- Redis Pub/Sub: https://redis.io/docs/latest/develop/interact/pubsub/
- Caso de uso Pub/Sub: https://redis.io/docs/latest/develop/use-cases/pub-sub/
- Pub/Sub com Node.js: https://redis.io/docs/latest/develop/use-cases/pub-sub/nodejs/
- Guia `node-redis`: https://redis.io/docs/latest/develop/clients/nodejs/
- Redis Insight no Docker: https://redis.io/docs/latest/operate/redisinsight/install/install-on-docker/
