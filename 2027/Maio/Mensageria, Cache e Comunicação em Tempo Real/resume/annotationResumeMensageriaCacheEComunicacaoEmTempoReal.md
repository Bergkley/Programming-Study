# Mensageria, Cache e Comunicação em Tempo Real - Semana 1 — RabbitMQ exchanges + filas + dead-letter

# RabbitMQ exchanges, filas e dead-letter

O **RabbitMQ** é um message broker: um servidor responsável por receber, rotear e armazenar mensagens até que alguma aplicação possa processá-las. Ele permite que partes de um sistema se comuniquem de forma **assíncrona**, sem exigir que todas estejam disponíveis ao mesmo tempo.

Neste tema, os conceitos principais são:

- **Producer**: aplicação que publica mensagens.
- **Exchange**: recebe mensagens dos producers e decide para onde enviá-las.
- **Routing key**: chave usada pela exchange para tomar a decisão de roteamento.
- **Binding**: regra que conecta uma exchange a uma fila.
- **Queue**: armazena mensagens até que sejam processadas.
- **Consumer**: aplicação que recebe e processa mensagens da fila.
- **ACK/NACK**: confirmação de sucesso ou falha no processamento.
- **DLX/DLQ**: exchange e fila usadas para mensagens que não puderam ser processadas.

---

# Por que usar mensageria?

Imagine que uma API de pedidos precise executar todas estas tarefas:

1. Salvar o pedido.
2. Processar o pagamento.
3. Atualizar o estoque.
4. Enviar um e-mail.
5. Registrar uma auditoria.

Se tudo for feito dentro da mesma requisição HTTP, o usuário precisa esperar todas as etapas. Uma falha no serviço de e-mail também pode fazer a criação inteira do pedido falhar.

Com mensageria, a API salva o pedido e publica um evento:

```text
pedido.criado
```

Outros serviços recebem esse evento e trabalham separadamente:

```text
API de pedidos
      |
      | publica pedido.criado
      v
   RabbitMQ
      |
      +--> pagamento
      +--> estoque
      +--> e-mail
      +--> auditoria
```

Isso produz alguns benefícios:

- **Desacoplamento**: o producer não precisa conhecer todos os consumers.
- **Processamento assíncrono**: tarefas demoradas podem acontecer depois da resposta HTTP.
- **Absorção de picos**: mensagens aguardam na fila quando chegam mais rápido do que podem ser processadas.
- **Isolamento de falhas**: a indisponibilidade de um consumer não precisa interromper o producer.
- **Escalabilidade**: vários consumers podem dividir o trabalho de uma fila.

Mensageria também adiciona complexidade: mensagens podem ser reenviadas, processadas mais de uma vez, ficar acumuladas ou chegar a uma DLQ. Por isso, monitoramento e idempotência são importantes.

---

# Visão geral do fluxo

```text
Producer
   |
   | mensagem + routing key
   v
Exchange
   |
   | binding
   v
Queue
   |
   | entrega
   v
Consumer
   |
   +--> ACK: processamento concluído
   |
   +--> NACK: falha; reenvia, descarta ou manda para uma DLQ
```

O producer normalmente publica em uma **exchange**, não diretamente em uma fila. A exchange aplica suas regras e pode enviar uma cópia da mensagem para zero, uma ou várias filas.

---

# Producer

O **producer** é a aplicação que cria e publica uma mensagem.

Exemplo simplificado com `amqplib`:

```javascript
channel.publish(
  "loja.eventos",
  "pedido.criado",
  Buffer.from(JSON.stringify(pedido)),
  {
    persistent: true,
    contentType: "application/json",
  },
);
```

Os principais argumentos são:

```text
loja.eventos       exchange de destino
pedido.criado      routing key
Buffer             conteúdo convertido em bytes
persistent         solicita persistência da mensagem
contentType        informa o formato do conteúdo
```

O RabbitMQ transporta bytes. A conversão para JSON é uma convenção definida pela aplicação.

---

# Mensagem

Uma mensagem possui duas partes principais:

```text
Mensagem
   |
   +--> propriedades e headers
   |
   +--> corpo (payload)
```

Exemplo de payload:

```json
{
  "id": "9aa42a25-4de6-4477-a016-a9df571c6851",
  "produto": "Livro sobre mensageria",
  "quantidade": 1,
  "deveFalhar": false
}
```

Algumas propriedades úteis são:

- `contentType`: tipo do conteúdo, como `application/json`.
- `messageId`: identificador único da mensagem.
- `timestamp`: momento da publicação.
- `persistent`: indica que a mensagem deve ser persistida quando estiver em uma fila durável.
- `headers`: metadados adicionais da aplicação.

O contrato do payload deve ser conhecido pelos producers e consumers. Em sistemas maiores, eventos costumam ter nome e versão, por exemplo `pedido.criado.v1`.

---

# Exchange

Uma **exchange** recebe mensagens publicadas e as roteia para filas ou outras exchanges. Ela não funciona como armazenamento principal de mensagens.

```javascript
await channel.assertExchange("loja.eventos", "topic", {
  durable: true,
});
```

`assertExchange` cria a exchange caso ela não exista. Se ela já existir com a mesma configuração, a operação continua normalmente.

O tipo da exchange determina como o roteamento funciona.

---

# Tipos de exchange

## Direct

A exchange `direct` exige uma correspondência exata entre a routing key da mensagem e a binding key da fila.

```text
Mensagem: pagamento.aprovado

Bindings:
pagamento.aprovado  --> recebe
pagamento.recusado  --> não recebe
pagamento.*         --> não é interpretado como curinga em direct
```

Exemplo:

```javascript
await channel.assertExchange("loja.dlx", "direct", { durable: true });
```

Use `direct` quando as rotas conhecidas precisam de correspondência exata.

## Fanout

A exchange `fanout` ignora a routing key e envia uma cópia para todas as filas ligadas a ela.

```text
              +--> fila.e-mail
evento ------>+--> fila.auditoria
              +--> fila.notificacao
```

É adequada para broadcast: todos os destinos devem receber o evento.

## Topic

A exchange `topic` compara a routing key com padrões definidos nos bindings.

As palavras são separadas por ponto:

```text
pedido.criado
pedido.cancelado
pagamento.aprovado
```

Existem dois curingas:

- `*`: representa exatamente uma palavra.
- `#`: representa zero ou mais palavras.

Exemplos:

| Binding | Recebe | Não recebe |
|---------|--------|-------------|
| `pedido.*` | `pedido.criado` | `pedido.pagamento.aprovado` |
| `pedido.#` | `pedido.criado`, `pedido.pagamento.aprovado` | `pagamento.aprovado` |
| `#.criado` | `pedido.criado`, `usuario.criado` | `pedido.cancelado` |
| `#` | qualquer routing key | nenhuma |

No laboratório, `loja.eventos` é uma exchange `topic`.

## Headers

A exchange `headers` decide o destino com base nos headers da mensagem, em vez da routing key. É útil quando o roteamento depende de vários atributos, mas costuma ser menos simples que `direct` ou `topic`.

## Default exchange

O RabbitMQ possui uma exchange padrão cujo nome é uma string vazia:

```javascript
channel.sendToQueue("minha.fila", conteudo);
```

Por baixo dos panos, `sendToQueue` publica na default exchange usando o nome da fila como routing key. Para topologias explícitas, exchanges nomeadas deixam o fluxo mais claro.

---

# Queue

Uma **queue** armazena mensagens até que um consumer possa processá-las.

```javascript
await channel.assertQueue("pedidos.processar", {
  durable: true,
});
```

Uma fila pode ter:

- nenhuma mensagem;
- mensagens prontas para entrega;
- mensagens entregues, mas ainda não confirmadas;
- nenhum consumer ou vários consumers.

No painel do RabbitMQ aparecem contadores como:

| Contador | Significado |
|----------|-------------|
| Ready | Mensagens aguardando entrega. |
| Unacked | Mensagens entregues, mas ainda sem ACK/NACK. |
| Total | Soma aproximada de Ready e Unacked. |

Se um consumer processa e confirma rapidamente, a fila pode parecer sempre vazia. Isso geralmente significa que o fluxo está funcionando.

---

# Binding

Um **binding** conecta uma exchange a uma fila e define a regra de roteamento.

```javascript
await channel.bindQueue(
  "pedidos.processar",
  "loja.eventos",
  "pedido.*",
);
```

O formato é:

```javascript
bindQueue(fila, exchange, bindingKey)
```

O fluxo criado é:

```text
loja.eventos
      |
      | pedido.*
      v
pedidos.processar
```

Uma exchange sem bindings não conhece nenhuma fila. Dependendo das opções de publicação, uma mensagem que não encontra destino pode ser descartada.

---

# Uma mensagem em várias filas

Uma exchange pode enviar uma cópia da mesma mensagem para várias filas.

```text
                     pedido.*
                  +------------> pedidos.processar
                  |
loja.eventos -----+
                  |
                  +------------> auditoria.eventos
                         #
```

Quando `pedido.criado` é publicado:

- `pedidos.processar` recebe porque `pedido.criado` combina com `pedido.*`;
- `auditoria.eventos` recebe porque `#` combina com qualquer chave.

As filas são independentes. O ACK na fila de pedidos não remove a cópia existente na fila de auditoria.

---

# Vários consumers na mesma fila

Quando dois consumers leem a mesma fila, eles dividem as mensagens:

```text
                  +--> Consumer A
pedidos.processar |
                  +--> Consumer B
```

Cada mensagem é entregue a apenas um dos consumers daquela fila. Esse padrão é conhecido como **competing consumers** e permite aumentar a capacidade de processamento.

Isso é diferente de criar duas filas. Com duas filas, cada fila pode receber sua própria cópia da mensagem.

---

# Consumer

O **consumer** fica inscrito em uma fila e recebe mensagens.

```javascript
await channel.consume(
  "pedidos.processar",
  (message) => {
    if (!message) return;

    const pedido = JSON.parse(message.content.toString());
    console.log(pedido);
    channel.ack(message);
  },
  { noAck: false },
);
```

`noAck: false` ativa confirmação manual. A mensagem permanece como `Unacked` até o consumer enviar ACK ou NACK.

---

# ACK

ACK significa **acknowledgement**, ou confirmação positiva.

```javascript
channel.ack(message);
```

Ele informa ao RabbitMQ:

> A mensagem foi processada com sucesso e pode ser removida desta fila.

O ACK deve acontecer somente depois que o trabalho relevante terminar. Confirmar antes de salvar os dados, por exemplo, pode causar perda do trabalho se a aplicação falhar logo depois.

```text
RabbitMQ entrega
      |
      v
Consumer processa
      |
      v
Trabalho concluído
      |
      v
ACK
      |
      v
RabbitMQ remove da fila
```

---

# NACK e requeue

NACK é uma confirmação negativa.

```javascript
channel.nack(message, false, false);
```

Os argumentos representam:

```text
message   mensagem rejeitada
false     não aplicar a várias mensagens
false     não recolocar na fila original
```

Com `requeue=true`:

```javascript
channel.nack(message, false, true);
```

A mensagem volta para a fila e pode ser entregue novamente. Se a falha for permanente, isso pode criar um loop rápido e consumir recursos.

Com `requeue=false`:

- se houver uma DLX configurada, a mensagem é enviada para ela;
- sem uma DLX, a mensagem é descartada.

---

# Falha do consumer e redelivery

Com confirmação manual, se a conexão ou o canal fechar antes do ACK, o RabbitMQ normalmente recoloca a mensagem na fila.

```text
Mensagem entregue
      |
      v
Consumer encerra antes do ACK
      |
      v
RabbitMQ reencaminha a mensagem
      |
      v
Mesmo consumer ou outro consumer
```

Por isso, uma mensagem pode ser processada mais de uma vez. Consumers devem ser **idempotentes** sempre que possível.

Uma operação idempotente pode ser repetida sem produzir um efeito duplicado indesejado. Um exemplo é armazenar o `messageId` e ignorar mensagens que já foram concluídas.

---

# Prefetch

O prefetch limita quantas mensagens podem ficar entregues e ainda não confirmadas por um consumer.

```javascript
await channel.prefetch(1);
```

Com `prefetch(1)`, o RabbitMQ entrega uma mensagem e espera o ACK ou NACK antes de entregar a próxima para aquele consumer.

```text
Consumer recebe mensagem 1
      |
      | ainda sem ACK
      v
RabbitMQ espera
      |
      | ACK
      v
RabbitMQ entrega mensagem 2
```

Esse valor é simples para aprendizado e distribui o trabalho de forma conservadora, mas reduz o throughput. Em produção, o valor adequado depende do tempo de processamento, consumo de memória e latência.

---

# Dead-letter exchange e dead-letter queue

Uma mensagem vira **dead letter** quando não pode continuar normalmente na fila atual.

Termos:

- **DLX (Dead-Letter Exchange)**: exchange que recebe a mensagem rejeitada.
- **DLQ (Dead-Letter Queue)**: fila ligada à DLX onde a mensagem fica armazenada.

```text
Fila principal
      |
      | mensagem rejeitada
      v
DLX
      |
      | binding
      v
DLQ
```

Uma mensagem pode virar dead letter quando:

- o consumer envia `nack` ou `reject` com `requeue=false`;
- o TTL da mensagem expira;
- a fila ultrapassa um limite de tamanho configurado;
- em quorum queues, a mensagem ultrapassa o limite de entregas.

Uma DLX é uma exchange normal. Ela pode ser `direct`, `topic`, `fanout` ou outro tipo compatível.

---

# Configurando dead-letter

No laboratório, a fila principal possui estes argumentos:

```javascript
await channel.assertQueue("pedidos.processar", {
  durable: true,
  arguments: {
    "x-dead-letter-exchange": "loja.dlx",
    "x-dead-letter-routing-key": "pedido.falhou",
  },
});
```

Eles significam:

```text
x-dead-letter-exchange
    Para qual exchange enviar a mensagem rejeitada.

x-dead-letter-routing-key
    Qual routing key usar ao publicar na DLX.
```

A DLQ é conectada assim:

```javascript
await channel.bindQueue(
  "pedidos.dlq",
  "loja.dlx",
  "pedido.falhou",
);
```

O fluxo completo é:

```text
pedidos.processar
      |
      | NACK, requeue=false
      v
loja.dlx
      |
      | pedido.falhou
      v
pedidos.dlq
```

Em ambientes maiores, configurações de DLX também podem ser aplicadas por **policies** do RabbitMQ. Policies permitem alterar regras sem redeclarar a fila; argumentos `x-` no código são simples e explícitos para este laboratório.

---

# Header x-death

Ao fazer dead-letter, o RabbitMQ adiciona informações ao header `x-death`.

Ele pode registrar:

- fila em que ocorreu a falha;
- exchange anterior;
- motivo, como `rejected` ou `expired`;
- routing keys;
- quantidade de ocorrências;
- momento da dead-letter.

No laboratório:

```javascript
message.properties.headers["x-death"]
```

Esse header ajuda a investigar por que a mensagem chegou à DLQ.

---

# DLQ não é retry automático

A DLQ apenas guarda mensagens problemáticas. Ela não corrige nem tenta processá-las novamente sozinha.

Depois de investigar uma DLQ, o sistema pode:

- corrigir os dados e republicar a mensagem;
- corrigir o consumer e executar um processo de redrive;
- arquivar a mensagem para auditoria;
- descartar conscientemente uma mensagem inválida;
- alertar a equipe responsável.

Retry e DLQ têm objetivos diferentes:

| Retry | DLQ |
|-------|-----|
| Tenta novamente uma falha possivelmente temporária. | Isola uma mensagem que não pode seguir no fluxo normal. |
| Deve ter limite e intervalo. | Deve ser monitorada e investigada. |
| Pode usar backoff. | Preserva dados e contexto da falha. |

Reenviar imediatamente uma mensagem que sempre falha cria um loop. Retentativas devem ter limite e, normalmente, algum atraso.

---

# Durabilidade e persistência

É comum confundir estes conceitos.

## Exchange e fila duráveis

```javascript
{ durable: true }
```

Indica que a exchange ou fila deve continuar existindo após a reinicialização do broker.

## Mensagem persistente

```javascript
{ persistent: true }
```

Solicita que a mensagem seja persistida quando roteada para uma fila durável.

Para resistir melhor a reinicializações, normalmente são usados em conjunto:

```text
exchange durável
      +
fila durável
      +
mensagem persistente
```

Isso não significa disponibilidade total contra qualquer falha. Replicação, tipo da fila e publisher confirms também fazem parte da confiabilidade.

---

# Publisher confirms

Publisher confirms permitem ao producer saber se o RabbitMQ aceitou a publicação.

No laboratório:

```javascript
const channel = await connection.createConfirmChannel();

channel.publish(/* ... */);

await channel.waitForConfirms();
```

Sem essa confirmação, o producer pode enviar dados pela conexão e encerrar sem saber se o broker realmente os aceitou.

ACK de consumer e publisher confirm resolvem problemas diferentes:

| Publisher confirm | Consumer ACK |
|-------------------|--------------|
| Confirma publisher → RabbitMQ. | Confirma RabbitMQ → consumer. |
| Informa que o broker aceitou a publicação. | Informa que o consumer terminou o processamento. |

---

# Topologia do laboratório

O arquivo `src/topologia.js` declara:

```text
Exchanges
  loja.eventos     tipo topic
  loja.dlx         tipo direct

Filas
  pedidos.processar
  auditoria.eventos
  pedidos.dlq
```

Bindings:

```text
loja.eventos -- pedido.* ------> pedidos.processar
loja.eventos -- # --------------> auditoria.eventos
loja.dlx ----- pedido.falhou ---> pedidos.dlq
```

Configuração de dead-letter:

```text
pedidos.processar
  x-dead-letter-exchange: loja.dlx
  x-dead-letter-routing-key: pedido.falhou
```

---

# Fluxo de sucesso no laboratório

```text
src/publicar.js
      |
      | pedido.criado
      v
loja.eventos
      |
      | pedido.*
      v
pedidos.processar
      |
      v
src/consumir-pedidos.js
      |
      | processarPedido()
      v
ACK
      |
      v
Mensagem removida da fila de pedidos
```

Ao mesmo tempo, a exchange envia uma cópia para a auditoria:

```text
loja.eventos
      |
      | #
      v
auditoria.eventos
      |
      v
src/auditar-eventos.js
      |
      v
ACK
```

---

# Fluxo de falha no laboratório

```text
npm run publicar -- falhar
      |
      v
loja.eventos
      |
      v
pedidos.processar
      |
      v
processarPedido()
      |
      | lança erro
      v
NACK com requeue=false
      |
      v
loja.dlx
      |
      | pedido.falhou
      v
pedidos.dlq
```

O comando abaixo retira uma mensagem da DLQ, mostra seu conteúdo e envia ACK:

```bash
npm run dlq
```

Depois desse ACK, a mensagem deixa de aparecer na fila.

---

# Executando o ambiente

Inicie o RabbitMQ:

```bash
docker compose up -d --wait
```

Crie a topologia:

```bash
npm run setup
```

Inicie o consumer de pedidos:

```bash
npm run consumir
```

Inicie a auditoria em outro terminal:

```bash
npm run auditar
```

Publique mensagens em um terceiro terminal:

```bash
npm run publicar
npm run publicar -- pagamento
npm run publicar -- falhar
```

Leia uma mensagem da DLQ:

```bash
npm run dlq
```

Pare o ambiente preservando os dados:

```bash
docker compose down
```

Pare e apague também o volume do laboratório:

```bash
docker compose down -v
```

O segundo comando remove exchanges, filas e mensagens armazenadas no volume.

---

# Painel administrativo

Com o container em execução, o painel está disponível em:

```text
http://localhost:15672
```

Credenciais do laboratório:

```text
usuário: estudante
senha: estudante
```

Seções importantes:

- **Overview**: taxas gerais de mensagens e conexões.
- **Connections**: conexões abertas pelas aplicações.
- **Channels**: canais AMQP dentro das conexões.
- **Exchanges**: exchanges e bindings de saída.
- **Queues and Streams**: filas, consumers e contadores de mensagens.

Para inspecionar sem remover uma mensagem, abra a fila, use **Get messages** e escolha uma opção que faça requeue. Usar ACK nessa tela remove a mensagem da fila.

---

# Por que as filas aparecem vazias?

Se os consumers estiverem ativos, eles podem processar as mensagens quase imediatamente:

```text
Publicação
   |
   v
Ready: 1
   |
   | consumer recebe
   v
Unacked: 1
   |
   | ACK
   v
Total: 0
```

Para observar uma mensagem parada:

1. Pare os consumers com `Ctrl+C`.
2. Execute `npm run publicar`.
3. Atualize a página da fila no painel.

Para observar a DLQ:

1. Deixe o consumer de pedidos ativo.
2. Execute `npm run publicar -- falhar`.
3. Abra `pedidos.dlq` no painel.
4. Não execute `npm run dlq` antes de inspecionar, pois esse comando confirma e remove a mensagem.

---

# assertExchange e assertQueue

Os métodos `assertExchange` e `assertQueue` podem ser executados várias vezes quando os nomes e propriedades permanecem iguais.

```javascript
await channel.assertQueue("pedidos.processar", {
  durable: true,
});
```

Se a fila já existir com `durable: true`, ela é reutilizada. Se o código tentar declarar a mesma fila com propriedades incompatíveis, o RabbitMQ fecha o canal com erro de precondição.

Isso explica por que producer e consumers podem chamar `criarTopologia()` ao iniciar: cada processo garante que a estrutura necessária existe.

---

# Erros comuns

## Docker daemon is not running

```text
this error may indicate that the docker daemon is not running
```

O Docker Desktop precisa estar aberto e com o engine iniciado.

## ECONNREFUSED na porta 5672

O container pode estar parado ou o listener AMQP ainda pode estar iniciando.

```bash
docker compose ps
docker compose logs rabbitmq
```

## Painel abre, mas a aplicação não conecta

As portas têm funções diferentes:

```text
5672     conexão AMQP da aplicação
15672    painel HTTP no navegador
```

## Mensagem não chega à fila

Verifique:

- nome da exchange;
- tipo da exchange;
- routing key da publicação;
- binding da fila;
- virtual host utilizado;
- existência da fila antes da publicação.

## Mensagem desaparece rapidamente

Um consumer provavelmente recebeu e confirmou a mensagem. Confira as taxas no painel e os logs do consumer.

## Mensagem fica em Unacked

O consumer recebeu a mensagem, mas ainda não enviou ACK ou NACK. Ele pode estar processando, travado ou ter perdido a conexão recentemente.

---

# Quando usar RabbitMQ?

Use quando:

- tarefas podem ser processadas de forma assíncrona;
- serviços precisam ser desacoplados;
- picos de trabalho precisam ser absorvidos por filas;
- uma mensagem precisa ser distribuída para diferentes processos;
- falhas precisam ser isoladas e investigadas;
- consumidores precisam trabalhar em velocidades diferentes.

Talvez não seja necessário quando:

- o sistema é pequeno e uma chamada HTTP direta resolve claramente;
- o resultado precisa ser retornado imediatamente na mesma requisição;
- a equipe ainda não consegue operar e monitorar um broker;
- a mensageria apenas adicionaria uma etapa sem reduzir acoplamento ou melhorar resiliência.

---

# Comparando os conceitos

| Conceito | Responsabilidade |
|----------|------------------|
| Producer | Criar e publicar mensagens. |
| Exchange | Decidir os destinos da mensagem. |
| Routing key | Identificar a rota da publicação. |
| Binding | Ligar exchange e fila com uma regra. |
| Queue | Armazenar mensagens até o processamento. |
| Consumer | Receber e processar mensagens. |
| ACK | Confirmar sucesso. |
| NACK | Informar que a mensagem não foi processada. |
| DLX | Receber e rotear dead letters. |
| DLQ | Armazenar mensagens problemáticas. |
| Publisher confirm | Confirmar que o broker aceitou a publicação. |
| Prefetch | Limitar mensagens simultâneas sem confirmação. |

---

# Direct x topic x fanout

| Direct | Topic | Fanout |
|--------|-------|--------|
| Correspondência exata. | Correspondência por padrões. | Ignora a routing key. |
| `pedido.criado` combina apenas com `pedido.criado`. | `pedido.*` combina com vários eventos de pedido. | Todas as filas ligadas recebem uma cópia. |
| Bom para rotas conhecidas. | Bom para categorias hierárquicas. | Bom para broadcast. |

---

# ACK x publisher confirm

| ACK do consumer | Publisher confirm |
|-----------------|-------------------|
| Consumer confirma processamento. | Broker confirma publicação. |
| Atua depois da entrega ao consumer. | Atua depois do envio pelo producer. |
| Remove a mensagem da fila correspondente. | Ajuda o producer a identificar publicações não confirmadas. |

---

# Requeue x dead-letter

| `requeue=true` | `requeue=false` com DLX |
|----------------|--------------------------|
| Mensagem retorna à fila original. | Mensagem é enviada para a DLX. |
| Útil para uma falha transitória controlada. | Útil para isolar falha permanente ou esgotada. |
| Sem limite pode criar loop. | Exige monitoramento da DLQ. |

---

# Boas práticas

- Use nomes que expressem o domínio, como `pedido.criado` e `pagamento.aprovado`.
- Confirme a mensagem somente depois que o processamento terminar.
- Faça consumers idempotentes, pois redeliveries podem acontecer.
- Evite `requeue=true` sem limite, atraso ou contagem de tentativas.
- Monitore tamanho da fila, mensagens `Unacked`, taxa de entrada e idade das mensagens.
- Crie alertas para DLQs; uma DLQ esquecida apenas esconde o problema.
- Inclua `messageId`, correlação e dados suficientes para rastrear o fluxo.
- Use publisher confirms quando o producer precisar saber se a publicação foi aceita.
- Configure prefetch de acordo com o custo do processamento.
- Separe falhas temporárias, que podem usar retry, de falhas permanentes, que devem ir para DLQ.
- Não coloque segredos ou dados desnecessários no payload.
- Versione contratos de eventos quando mudanças incompatíveis forem necessárias.
- Prefira policies para configurações operacionais de DLX em ambientes que precisam mudar sem redeploy.

---

# Exemplo prático

Uma loja cria um pedido:

```text
1. API salva o pedido.
2. Producer publica pedido.criado.
3. loja.eventos avalia os bindings.
4. pedidos.processar recebe uma cópia.
5. auditoria.eventos recebe outra cópia.
6. Consumer tenta processar o pedido.
```

Se funcionar:

```text
processamento concluído
        |
        v
       ACK
        |
        v
mensagem removida de pedidos.processar
```

Se falhar permanentemente:

```text
erro no processamento
        |
        v
NACK, requeue=false
        |
        v
     loja.dlx
        |
        v
    pedidos.dlq
        |
        v
investigação ou redrive
```

---

# Resumo

| Conceito | Resolve |
|----------|---------|
| Exchange + binding | Roteamento de mensagens para os destinos corretos. |
| Queue | Armazenamento temporário e desacoplamento de velocidade. |
| ACK/NACK | Controle sobre sucesso, falha e redelivery. |
| DLX + DLQ | Isolamento e investigação de mensagens problemáticas. |
| Prefetch | Controle de carga sobre o consumer. |
| Durability + persistence | Sobrevivência da topologia e das mensagens a reinicializações. |
| Publisher confirms | Confirmação de aceitação pelo broker. |

---

# Fluxo mental

```text
Preciso enviar um trabalho assíncrono...

                 |
                 v
       Producer cria a mensagem
                 |
                 v
    Exchange recebe + routing key
                 |
                 v
       Bindings escolhem as filas
                 |
                 v
       Consumer processa a mensagem
                 |
          +------+------+
          |             |
       sucesso         falha
          |             |
         ACK      NACK/requeue?
                        |
                 retry ou DLQ
```

---

# Referências

- Documentação oficial do RabbitMQ: https://www.rabbitmq.com/docs
- Exchanges: https://www.rabbitmq.com/docs/exchanges
- Consumers: https://www.rabbitmq.com/docs/consumers
- Consumer acknowledgements e publisher confirms: https://www.rabbitmq.com/docs/confirms
- Dead-letter exchanges: https://www.rabbitmq.com/docs/dlx
- Publishers: https://www.rabbitmq.com/docs/publishers
- Tutorial de topics: https://www.rabbitmq.com/tutorials/tutorial-five-javascript
- Biblioteca amqplib: https://amqp-node.github.io/amqplib/


---

# Mensageria, Cache e Comunicação em Tempo Real - Semana 2 — Kafka conceitos e comparação com RabbitMQ

# Apache Kafka conceitos e comparação com RabbitMQ

O **Apache Kafka** é uma plataforma distribuída de event streaming. Ele permite publicar, armazenar, ler e reprocessar fluxos de eventos em grande escala. Em vez de tratar cada mensagem apenas como um trabalho temporário que desaparece depois do consumo, Kafka organiza os eventos em **tópicos particionados** e os mantém por uma política de retenção.

Os principais conceitos deste tema são:

- **Evento ou record**: dado imutável registrado no Kafka.
- **Producer**: aplicação que publica eventos.
- **Topic**: categoria que organiza um fluxo de eventos.
- **Partition**: log ordenado que divide um tópico.
- **Offset**: posição de um evento dentro de uma partição.
- **Broker**: servidor Kafka que armazena partições e atende clientes.
- **Cluster**: conjunto de brokers.
- **Consumer**: aplicação que lê eventos.
- **Consumer group**: grupo de consumers que divide partições.
- **Replication factor**: quantidade de cópias de cada partição.
- **Lag**: diferença entre o final da partição e o progresso do grupo.
- **Replay**: releitura de eventos que ainda estão retidos no tópico.

Kafka e RabbitMQ permitem comunicação assíncrona, mas possuem modelos diferentes. RabbitMQ é fortemente orientado ao roteamento e entrega por filas. Kafka é orientado a logs de eventos persistentes, partições, offsets e leitura independente por grupos.

---

# Por que usar event streaming?

Imagine uma loja em que vários sistemas precisam reagir ao evento `pedido.criado`:

- pagamento;
- estoque;
- expedição;
- recomendação;
- auditoria;
- relatórios;
- detecção de fraude.

Uma API poderia chamar todos esses serviços diretamente, mas isso aumentaria o acoplamento. Também seria difícil adicionar um novo consumidor no futuro ou reconstruir um relatório com eventos antigos.

Com Kafka, a aplicação registra o fato ocorrido:

```text
pedido.criado
```

Depois, diferentes grupos podem ler o mesmo fluxo:

```text
API de pedidos
      |
      | publica pedido.criado
      v
Tópico pedidos.eventos
      |
      +--> grupo pagamento
      +--> grupo estoque
      +--> grupo auditoria
      +--> grupo analytics
```

Cada grupo controla seu próprio progresso. O grupo de auditoria pode estar no offset 100, enquanto o grupo de analytics ainda está no offset 80. Um grupo não remove o evento para os demais.

Event streaming é útil quando:

- diversos sistemas precisam reagir aos mesmos fatos;
- eventos precisam ser mantidos e relidos;
- existe grande volume de dados;
- processamento paralelo é necessário;
- sistemas precisam ser desacoplados;
- histórico e auditoria são importantes;
- novos consumidores podem surgir depois que os eventos já foram publicados.

---

# Visão geral

```text
Producer
   |
   | key + value + headers
   v
Topic
   |
   +-- Partition 0: offset 0, 1, 2, 3...
   +-- Partition 1: offset 0, 1, 2, 3...
   +-- Partition 2: offset 0, 1, 2, 3...
              |
              +--> Consumer Group A
              |
              +--> Consumer Group B
```

O producer grava eventos em um tópico. O tópico é dividido em partições. Cada partição é um log ordenado, e cada registro recebe um offset. Consumers pertencentes ao mesmo grupo dividem as partições; grupos diferentes leem o fluxo independentemente.

---

# Evento

Um evento representa um fato que já ocorreu.

Exemplos:

```text
pedido.criado
pagamento.aprovado
estoque.reservado
pedido.enviado
usuario.cadastrado
```

No laboratório, um evento possui esta forma:

```json
{
  "id": "c77e5a29-b2cf-4493-b918-77e18e8ed415",
  "tipo": "pedido.criado",
  "pedidoId": "e04b9035-ce61-455f-bec6-287608a6a64c",
  "clienteId": "cliente-1",
  "sequencia": 1,
  "valor": 59.9,
  "criadoEm": "2026-12-06T15:00:00.000Z"
}
```

Um registro Kafka pode conter:

- **key**: chave usada principalmente para particionamento;
- **value**: corpo do evento;
- **headers**: metadados adicionais;
- **timestamp**: momento associado ao registro;
- **topic**: tópico de destino;
- **partition**: partição em que foi gravado;
- **offset**: posição dentro da partição.

Eventos devem representar fatos e normalmente não são alterados depois de gravados. Uma mudança posterior é representada por outro evento.

```text
pedido.criado
      |
      v
pagamento.aprovado
      |
      v
pedido.enviado
```

---

# Broker

Um **broker** é um servidor Kafka. Ele recebe requisições de producers, armazena partições e entrega registros aos consumers.

```text
Producer
   |
   v
Broker Kafka
   |
   +--> armazena partições
   +--> responde a consumers
   +--> participa da replicação
   +--> mantém metadados do cluster
```

No laboratório existe um broker:

```text
kafka-estudo
```

As aplicações Node.js acessam esse broker em:

```text
localhost:9092
```

Um único broker é suficiente para aprender, mas não oferece tolerância à falha do servidor. Em produção, um cluster normalmente possui vários brokers.

---

# Cluster

Um **cluster Kafka** é o conjunto de brokers que trabalham juntos.

```text
Cluster Kafka
├── Broker 1
├── Broker 2
└── Broker 3
```

As partições e suas réplicas são distribuídas entre os brokers. Essa distribuição permite:

- dividir armazenamento;
- dividir tráfego de leitura e escrita;
- aumentar paralelismo;
- manter réplicas em servidores diferentes;
- continuar operando quando um broker falha, desde que existam réplicas adequadas.

No ambiente local:

```text
Cluster kafka-local
└── Broker 1
    ├── pedidos.eventos / Partition 0
    ├── pedidos.eventos / Partition 1
    └── pedidos.eventos / Partition 2
```

---

# KRaft

**KRaft** é o modo de gerenciamento de metadados do Kafka baseado no protocolo Raft. Ele substitui a antiga dependência do ZooKeeper.

Os metadados incluem informações como:

- brokers existentes;
- tópicos;
- partições;
- líderes;
- réplicas;
- configurações do cluster.

No laboratório, o mesmo processo possui dois papéis:

```yaml
KAFKA_PROCESS_ROLES: broker,controller
```

```text
kafka-estudo
├── broker
└── controller
```

Isso é chamado de modo combinado e é adequado para desenvolvimento local. Em ambientes maiores, controllers e brokers podem ser organizados separadamente.

---

# Topic

Um **topic** organiza eventos relacionados a um fluxo ou domínio.

Exemplos:

```text
pedidos.eventos
pagamentos.eventos
estoque.eventos
usuarios.eventos
```

No laboratório:

```text
pedidos.eventos
```

O topic não é uma fila tradicional. Ele funciona como um log particionado, e diferentes consumer groups podem ler os mesmos registros sem removê-los uns dos outros.

O arquivo `src/configurar.js` cria o tópico explicitamente:

```javascript
await admin.createTopics({
  topics: [
    {
      topic: "pedidos.eventos",
      numPartitions: 3,
      replicationFactor: 1,
    },
  ],
});
```

Criar tópicos explicitamente facilita controlar partições e replicação. No laboratório, a criação automática está desativada.

---

# Partition

Uma **partition** é um log ordenado e imutável dentro de um tópico.

```text
pedidos.eventos
├── Partition 0
├── Partition 1
└── Partition 2
```

Cada partição possui sua própria sequência:

```text
Partition 0
├── offset 0
├── offset 1
└── offset 2

Partition 1
├── offset 0
├── offset 1
├── offset 2
└── offset 3

Partition 2
├── offset 0
└── offset 1
```

As partições resolvem dois problemas principais:

- **Escala**: dados podem ser distribuídos entre brokers.
- **Paralelismo**: consumers do mesmo grupo podem processar partições diferentes simultaneamente.

Uma partição é a unidade de ordenação. Kafka garante a sequência dos registros dentro de uma partição, mas não estabelece uma ordem global entre partições diferentes.

```text
Partition 0: A0 -> A1 -> A2
Partition 1: B0 -> B1 -> B2
```

Kafka preserva:

```text
A0 antes de A1 antes de A2
B0 antes de B1 antes de B2
```

Mas não garante se `A1` será processado antes ou depois de `B1`.

---

# Offset

O **offset** é a posição de um registro dentro de uma partição.

```text
Topic: pedidos.eventos
Partition: 1
Offset: 5
```

O offset não é global. Cada partição possui seus próprios offsets:

```text
Partition 0, offset 2
Partition 1, offset 2
Partition 2, offset 2
```

O endereço completo de um registro é a combinação:

```text
topic + partition + offset
```

Exemplo:

```text
pedidos.eventos / partition 1 / offset 5
```

Offsets normalmente crescem sequencialmente. Um registro removido pela retenção não faz os offsets restantes serem renumerados.

---

# Key

A **key** ajuda o producer a escolher a partição do registro.

No laboratório, a chave é o cliente:

```javascript
return {
  key: evento.clienteId,
  value: JSON.stringify(evento),
};
```

Exemplo conceitual:

```text
cliente-1 -> função de particionamento -> Partition 1
cliente-2 -> função de particionamento -> Partition 0
cliente-3 -> função de particionamento -> Partition 2
```

Registros com a mesma chave usam a mesma estratégia de particionamento:

```text
cliente-1 / sequência 1 -> Partition 1
cliente-1 / sequência 2 -> Partition 1
cliente-1 / sequência 3 -> Partition 1
```

Assim, eventos do mesmo cliente permanecem ordenados dentro da partição.

A mesma chave não garante para sempre o mesmo número de partição se a quantidade de partições mudar. A função de particionamento normalmente considera a quantidade atual de partições.

Uma distribuição também pode ficar desigual quando algumas chaves possuem muito mais eventos do que outras. Isso é conhecido como **hot partition**.

---

# Producer

O **producer** cria eventos e os envia para um topic.

Fluxo:

```text
Aplicação
   |
   | cria evento
   v
Producer Kafka
   |
   | escolhe topic e partition
   v
Broker líder da partition
```

No laboratório:

```javascript
const resultado = await producer.send({
  topic: "pedidos.eventos",
  messages: [
    {
      key: evento.clienteId,
      value: JSON.stringify(evento),
    },
  ],
});
```

O resultado informa onde o evento foi gravado:

```text
chave:    cliente-2
partição: 1
offset:   5
```

O producer pode enviar um registro ou um lote. Enviar lotes normalmente aproveita melhor a rede e aumenta o throughput.

---

# Headers

Headers carregam metadados sem colocá-los diretamente no corpo do evento.

No laboratório:

```javascript
headers: {
  tipo: evento.tipo,
  versao: "1",
}
```

Usos comuns:

- tipo do evento;
- versão do contrato;
- correlation ID;
- trace ID;
- origem;
- tenant;
- tentativa de processamento.

O payload ainda precisa de um contrato claro. Headers não substituem validação ou versionamento do schema.

---

# Serialização

Kafka armazena bytes. Producer e consumer precisam concordar sobre como transformar objetos em bytes e como reconstruí-los.

No laboratório, usamos JSON:

```javascript
value: JSON.stringify(evento)
```

No consumer:

```javascript
const evento = JSON.parse(message.value.toString());
```

JSON é simples para aprendizagem, mas sistemas maiores costumam usar contratos e ferramentas como Schema Registry, Avro, JSON Schema ou Protobuf.

Um schema ajuda a controlar:

- campos obrigatórios;
- tipos;
- compatibilidade entre versões;
- evolução do evento;
- validação entre producers e consumers.

---

# Replication factor

O **replication factor** informa quantas cópias de cada partição devem existir no cluster.

Com três brokers e replication factor 3:

```text
Partition 0
├── Broker 1: leader
├── Broker 2: follower
└── Broker 3: follower
```

Uma réplica é uma cópia da mesma partição. Ela não cria uma nova sequência de offsets para o consumidor.

No laboratório:

```javascript
replicationFactor: 1
```

```text
Partition 0 -> apenas Broker 1
Partition 1 -> apenas Broker 1
Partition 2 -> apenas Broker 1
```

Isso é adequado para estudo local, mas o broker representa um ponto único de falha.

O replication factor não pode ser maior que a quantidade de brokers disponíveis.

---

# Leader e follower

Cada partição possui um **leader**. As demais réplicas são followers.

```text
Partition 0
├── Broker 1: leader
├── Broker 2: follower
└── Broker 3: follower
```

O leader coordena as operações da partição. Followers replicam o log. Se o leader falhar e houver uma réplica elegível, outra réplica pode assumir a liderança.

No laboratório, todas as partições exibem:

```text
leader=1
```

Isso acontece porque existe apenas o broker de ID 1.

---

# ISR

**ISR** significa in-sync replicas. É o conjunto de réplicas suficientemente sincronizadas com o leader.

```text
Partition 0
leader: Broker 1
ISR: [Broker 1, Broker 2, Broker 3]
```

Uma réplica muito atrasada pode sair temporariamente da ISR. A ISR participa das decisões de disponibilidade e confirmação de escrita conforme as configurações do producer e do broker.

No ambiente de um broker:

```text
replicas: [1]
ISR:      [1]
```

---

# Consumer

O **consumer** lê registros de uma ou mais partições.

```javascript
await consumer.connect();
await consumer.subscribe({ topic: "pedidos.eventos" });

await consumer.run({
  eachMessage: async ({ topic, partition, message }) => {
    const evento = JSON.parse(message.value.toString());
    console.log(topic, partition, message.offset, evento);
  },
});
```

O consumer não precisa apagar o evento do tópico. Ele avança sua posição de leitura e o Kafka mantém os registros conforme a política de retenção.

---

# Consumer group

Todo consumer participa de um **consumer group** identificado por `groupId`.

No laboratório:

```text
processadores-pedidos
```

Consumers do mesmo grupo dividem as partições:

```text
Topic com 3 partitions

Consumer Group processadores-pedidos
├── Consumer A -> Partition 0 e Partition 2
└── Consumer B -> Partition 1
```

Uma partição é atribuída a apenas um consumer por vez dentro do mesmo grupo.

Com três partições:

| Consumers ativos | Distribuição possível |
|------------------|-----------------------|
| 1 | Um consumer recebe as três partições. |
| 2 | Um recebe duas e outro recebe uma. |
| 3 | Cada consumer recebe uma partição. |
| 4 | Três trabalham e um fica sem partição. |

Adicionar consumers além do número de partições não aumenta o paralelismo daquele tópico dentro do grupo.

---

# Grupos diferentes

Consumer groups diferentes possuem offsets independentes.

```text
pedidos.eventos
      |
      +--> processadores-pedidos
      |       progresso próprio
      |
      +--> auditoria-pedidos
              progresso próprio
```

Se o grupo de processamento leu um evento, isso não impede a auditoria de ler o mesmo evento.

No laboratório:

```bash
npm run consumir
npm run auditar
```

O primeiro comando usa `processadores-pedidos`. O segundo usa `auditoria-pedidos`.

Comparando:

| Mesmo groupId | GroupIds diferentes |
|---------------|----------------------|
| Consumers dividem partições. | Cada grupo recebe sua própria leitura. |
| Usado para escalar o mesmo processamento. | Usado para finalidades independentes. |
| Uma partição pertence a um membro por vez. | A mesma partição pode ser lida por um membro de cada grupo. |

---

# Rebalance

**Rebalance** é a redistribuição das partições entre os membros de um consumer group.

Pode acontecer quando:

- um consumer entra no grupo;
- um consumer sai;
- um consumer deixa de enviar heartbeats;
- a quantidade de partições muda;
- a inscrição do grupo muda.

Exemplo:

```text
Antes
Consumer A -> P0, P1, P2

Consumer B entra

Depois do rebalance
Consumer A -> P0, P2
Consumer B -> P1
```

Durante um rebalance, o processamento pode sofrer uma pausa curta. Rebalances frequentes podem indicar instabilidade, processamento demorado ou configurações inadequadas de timeout.

---

# Heartbeat

Consumers enviam heartbeats para demonstrar que continuam ativos no grupo.

```text
Consumer
   |
   | heartbeat
   v
Group coordinator
```

Se o grupo deixa de receber heartbeats dentro do limite configurado, considera o consumer indisponível e inicia um rebalance.

Processamentos longos precisam respeitar a forma como o cliente gerencia polling, heartbeats e timeouts. O cliente JavaScript usado no laboratório gerencia heartbeats por meio da biblioteca subjacente.

---

# Commit de offset

O grupo registra seu progresso por partição.

```text
processadores-pedidos
├── Partition 0 -> offset 20
├── Partition 1 -> offset 15
└── Partition 2 -> offset 32
```

Esse progresso permite retomar a leitura depois de reiniciar:

```text
Consumer para no offset 15
      |
      v
Aplicação reinicia
      |
      v
Grupo continua a partir do offset confirmado
```

O offset confirmado normalmente representa a próxima posição que o grupo deve ler.

No laboratório, usamos o comportamento automático do cliente para confirmar o progresso. Em aplicações reais, a estratégia de commit deve estar alinhada ao momento em que o processamento realmente termina.

---

# fromBeginning

O consumer do laboratório é configurado com:

```javascript
kafkaJS: {
  groupId,
  fromBeginning: true,
}
```

`fromBeginning: true` define o comportamento quando o grupo ainda não possui um offset válido: ele começa no primeiro offset ainda disponível.

Isso não obriga um grupo existente a voltar ao início em toda execução. Se o grupo já possui offsets confirmados, ele continua de onde parou.

```text
Grupo novo
   -> sem offset
   -> começa no início

Grupo existente
   -> possui offset 20
   -> continua no offset 20
```

---

# Lag

**Consumer lag** é a quantidade de registros que um grupo ainda não alcançou.

```text
Log end offset:       100
Consumer group offset: 80
Lag:                   20
```

Fórmula simplificada:

```text
lag = fim da partição - offset do grupo
```

Lag pode aumentar quando:

- producers publicam mais rápido do que consumers processam;
- um consumer está indisponível;
- processamento ficou lento;
- existe uma hot partition;
- ocorreram rebalances frequentes;
- dependências externas estão lentas.

Lag zero significa que o grupo alcançou o final naquele momento. Não significa que nunca chegarão novos eventos.

---

# Retenção

Kafka mantém os eventos conforme a configuração de retenção do tópico.

A retenção pode considerar:

- tempo;
- tamanho acumulado;
- compactação por chave;
- combinações de políticas.

Consumir um evento não o remove imediatamente:

```text
Evento gravado
      |
      +--> Group A lê
      +--> Group B lê
      +--> Group C lê depois
      |
      v
Evento permanece até a retenção removê-lo
```

Kafka pode manter dados por um período longo, mas isso depende da configuração. Não se deve assumir retenção infinita sem configurá-la e dimensionar o armazenamento.

---

# Log compaction

**Log compaction** mantém, ao longo do tempo, pelo menos o valor mais recente para cada chave.

Exemplo conceitual:

```text
cliente-1 -> nome: Ana
cliente-2 -> nome: Bruno
cliente-1 -> nome: Ana Maria
```

Depois da compactação, o valor mais recente de `cliente-1` continua representado.

Compactação não é o mesmo que retenção apenas por tempo. Ela é útil para tópicos que representam o estado mais recente de entidades por chave.

O laboratório não ativa compactação no tópico `pedidos.eventos`, pois o objetivo é observar o histórico dos eventos.

---

# Replay

**Replay** é a releitura de eventos antigos que continuam no tópico.

Pode ser usado para:

- reconstruir uma projeção;
- corrigir um processamento;
- alimentar um novo sistema;
- recalcular relatórios;
- testar uma nova regra;
- recuperar dados derivados.

No laboratório, o replay cria um consumer group novo:

```bash
npm run reprocessar
```

O nome é semelhante a:

```text
replay-pedidos-1796570000000
```

Como esse grupo ainda não tem offsets e usa `fromBeginning`, ele lê desde o primeiro registro ainda retido.

```text
Grupo processadores-pedidos
   -> continua com seus offsets

Novo grupo replay-pedidos-...
   -> começa no início
```

Esse método não altera o progresso do grupo original.

---

# Delivery semantics

Sistemas de mensageria precisam decidir o que acontece quando uma falha ocorre entre processamento e confirmação.

## At most once

```text
No máximo uma vez
```

Uma falha pode causar perda, mas evita reprocessamento. O progresso é confirmado antes de todo o trabalho estar garantido.

## At least once

```text
Pelo menos uma vez
```

Evita perder o registro em cenários cobertos, mas uma falha pode causar processamento duplicado. Consumers devem ser idempotentes.

## Exactly once

```text
Exatamente uma vez
```

Exige coordenação entre leitura, processamento e escrita. Kafka oferece recursos transacionais, mas exatamente uma vez de ponta a ponta também depende dos sistemas externos envolvidos.

Na prática, muitos sistemas adotam at least once com processamento idempotente.

---

# Idempotência

Uma operação idempotente pode ser repetida sem produzir um efeito duplicado indesejado.

Problema:

```text
Evento pagamento.aprovado processado duas vezes
      |
      v
Cobrança duplicada
```

Possíveis estratégias:

- guardar IDs de eventos processados;
- usar chave única no banco;
- aplicar upsert;
- usar operações transacionais;
- modelar comandos com identificadores idempotentes;
- tornar a escrita repetida equivalente à primeira.

O campo `id` do evento pode participar da deduplicação.

---

# Consumer de erro e DLQ no Kafka

Kafka não aplica automaticamente o mesmo modelo de DLX do RabbitMQ. Uma estratégia comum é criar tópicos específicos:

```text
pedidos.eventos
      |
      | falha temporária
      v
pedidos.eventos.retry
      |
      | tentativas esgotadas
      v
pedidos.eventos.dlq
```

A aplicação consumer decide:

- quando tentar novamente;
- quantas tentativas fazer;
- como atrasar a tentativa;
- quais headers preservar;
- quando publicar na DLQ;
- quando confirmar o offset original.

No RabbitMQ, dead-letter pode ser uma propriedade da fila. No Kafka, retry e DLQ geralmente são padrões implementados com tópicos e lógica do consumer ou de um framework.

---

# Cliente JavaScript

O laboratório usa:

```text
@confluentinc/kafka-javascript
```

Ele fornece uma API assíncrona para:

- administrar tópicos;
- produzir eventos;
- consumir eventos;
- consultar metadados;
- listar consumer groups.

A configuração central fica em `src/kafka.js`:

```javascript
const { Kafka, logLevel } = confluentKafka.KafkaJS;

const kafka = new Kafka({
  kafkaJS: {
    clientId: "laboratorio-kafka",
    brokers: ["localhost:9092"],
    logLevel: logLevel.NOTHING,
  },
});
```

O `clientId` identifica a aplicação cliente em logs e métricas. `brokers` fornece endereços iniciais para descobrir o cluster.

---

# Admin client

O admin client gerencia e inspeciona recursos do Kafka.

No laboratório, ele é usado para:

- criar `pedidos.eventos`;
- consultar metadados;
- consultar offsets das partições;
- listar consumer groups.

```javascript
const admin = kafka.admin();
await admin.connect();
```

Depois do uso:

```javascript
await admin.disconnect();
```

Abrir e fechar uma conexão por comando deixa os scripts didáticos. Aplicações de longa duração normalmente reutilizam conexões.

---

# Topologia do laboratório

```text
Docker Compose
├── kafka-estudo
│   ├── Kafka 4.4
│   ├── KRaft
│   ├── broker ID 1
│   └── volume kafka_data
│
└── kafka-ui-estudo
    └── Kafbat UI
```

Tópico:

```text
pedidos.eventos
├── Partition 0
├── Partition 1
└── Partition 2
```

Consumer groups principais:

```text
processadores-pedidos
auditoria-pedidos
replay-pedidos-<timestamp>
```

---

# Listeners do laboratório

O broker possui listeners diferentes para clientes no Windows e containers na rede Docker.

```text
HOST://localhost:9092
DOCKER://kafka:29092
CONTROLLER://kafka:9093
```

Uso:

| Listener | Consumidor |
|----------|------------|
| `localhost:9092` | Scripts Node.js executados no Windows. |
| `kafka:29092` | Kafbat UI dentro da rede Docker. |
| `kafka:9093` | Comunicação do controller KRaft. |

Kafka retorna endereços anunciados aos clientes. Por isso `advertised.listeners` precisa usar um endereço alcançável pelo respectivo cliente.

---

# Fluxo de publicação

```text
npm run publicar -- cliente-2
      |
      v
src/publicar.js
      |
      | criarEventoPedido()
      v
key = cliente-2
value = JSON
      |
      v
pedidos.eventos
      |
      | particionador
      v
Partition escolhida
      |
      v
Offset atribuído
```

Saída aproximada:

```text
Evento publicado:
  chave:    cliente-2
  partição: 1
  offset:   5
```

---

# Fluxo de publicação em lote

```bash
npm run publicar:lote
```

O script cria doze eventos com quatro chaves:

```text
cliente-1
cliente-2
cliente-3
cliente-4
```

Cada cliente recebe sequências 1, 2 e 3.

```text
cliente-1: 1 -> 2 -> 3
cliente-2: 1 -> 2 -> 3
cliente-3: 1 -> 2 -> 3
cliente-4: 1 -> 2 -> 3
```

As quatro chaves não precisam ocupar as três partições de forma uniforme. Hashes diferentes podem apontar para a mesma partição.

---

# Fluxo de consumo

```text
npm run consumir
      |
      v
groupId = processadores-pedidos
      |
      v
subscribe pedidos.eventos
      |
      v
Kafka atribui partitions
      |
      v
eachMessage recebe eventos
      |
      v
grupo avança offsets
```

O terminal mostra:

```text
topic=pedidos.eventos
partition=1
offset=5
key=cliente-2
```

Para encerrar:

```text
Ctrl+C
```

---

# Fluxo de dois consumers

Terminal 1:

```bash
npm run consumir
```

Terminal 2:

```bash
npm run consumir
```

Ambos usam o mesmo groupId:

```text
processadores-pedidos
```

Kafka faz rebalance e divide as partições:

```text
Consumer A -> P0 e P2
Consumer B -> P1
```

Quando um consumer encerra, o outro pode receber novamente todas as partições.

---

# Fluxo de auditoria

```bash
npm run auditar
```

Esse comando executa o mesmo consumer com outro grupo:

```text
auditoria-pedidos
```

```text
pedidos.eventos
      |
      +--> processadores-pedidos
      |
      +--> auditoria-pedidos
```

A auditoria consegue ler o histórico independentemente do processamento principal.

---

# Inspeção do tópico

```bash
npm run status
```

O comando mostra dados semelhantes a:

```text
Tópico: pedidos.eventos
  partição=0 leader=1 início=0 fim=6 registros=6
  partição=1 leader=1 início=0 fim=19 registros=19
  partição=2 leader=1 início=0 fim=1 registros=1
```

Interpretação:

- `início`: menor offset ainda disponível;
- `fim`: próximo offset que seria atribuído;
- `registros`: diferença entre fim e início neste tópico sem compactação;
- `leader`: broker que lidera a partição.

Se `fim=6`, os offsets existentes normalmente vão de 0 a 5.

---

# Kafbat UI

O ambiente inclui uma interface visual:

```text
http://localhost:8080
```

Ela permite observar:

- brokers;
- topics;
- partitions;
- mensagens;
- keys;
- offsets;
- consumer groups;
- consumer lag;
- configurações do tópico.

Caminho principal:

```text
kafka-local
└── Topics
    └── pedidos.eventos
```

Kafbat UI é uma ferramenta externa de visualização. Ela não faz parte do broker Apache Kafka.

---

# Executando o ambiente

Instale as dependências:

```bash
npm install
```

Inicie os containers:

```bash
docker compose up -d --wait
```

Crie o tópico:

```bash
npm run setup
```

Publique eventos:

```bash
npm run publicar
npm run publicar -- cliente-2
npm run publicar:lote
```

Consuma:

```bash
npm run consumir
```

Inicie outro grupo:

```bash
npm run auditar
```

Consulte o status:

```bash
npm run status
```

Faça replay com um grupo novo:

```bash
npm run reprocessar
```

Pare preservando os dados:

```bash
docker compose down
```

Pare e remova o volume:

```bash
docker compose down -v
```

O segundo comando remove os registros, metadados e offsets armazenados no volume local do laboratório.

---

# Kafka x RabbitMQ

Kafka e RabbitMQ podem participar de arquiteturas orientadas a eventos, mas partem de modelos diferentes.

```text
RabbitMQ
Producer -> Exchange -> Queue -> Consumer -> ACK

Kafka
Producer -> Topic/Partition -> Consumer Group -> Offset
```

## Armazenamento

RabbitMQ normalmente remove a mensagem de uma fila depois do ACK.

```text
Queue -> Consumer -> ACK -> mensagem removida da queue
```

Kafka mantém o registro conforme a retenção, independentemente de um grupo já ter lido.

```text
Topic -> Consumer -> offset avança
      -> registro continua no log
```

## Distribuição independente

No RabbitMQ, filas diferentes recebem cópias independentes por bindings.

```text
Exchange
├── Queue processamento
└── Queue auditoria
```

No Kafka, consumer groups diferentes leem o mesmo topic com offsets independentes.

```text
Topic
├── Group processamento
└── Group auditoria
```

## Divisão de trabalho

No RabbitMQ, consumers de uma mesma fila competem por mensagens.

```text
Queue
├── Consumer A
└── Consumer B
```

No Kafka, consumers do mesmo grupo dividem partições.

```text
Group
├── Consumer A -> P0
└── Consumer B -> P1
```

## Roteamento

RabbitMQ oferece exchanges e bindings:

```text
direct
topic
fanout
headers
```

Kafka usa topics, keys e particionamento. Ele não substitui diretamente o sistema flexível de routing keys e bindings do RabbitMQ.

## Ordem

RabbitMQ preserva ordem em condições específicas de uma fila, mas concorrência, redelivery e múltiplos consumers podem afetar a ordem de processamento.

Kafka oferece ordenação por partição. Usar a mesma key ajuda eventos relacionados a chegarem à mesma partição.

## Replay

No RabbitMQ tradicional, uma mensagem confirmada deixa a fila. Replay exige armazenamento adicional ou republicação.

No Kafka, replay faz parte do modelo: o grupo pode usar outro offset ou um grupo novo enquanto os registros ainda estiverem retidos.

## Falhas

RabbitMQ possui reject, nack, requeue, DLX e DLQ como mecanismos próximos do broker.

Kafka normalmente modela retry e DLQ com tópicos adicionais e lógica do consumer.

## Escala

RabbitMQ escala consumers de filas e possui recursos de cluster, filas replicadas e roteamento.

Kafka usa partições como unidade de armazenamento, replicação, ordem e paralelismo.

---

# Tabela Kafka x RabbitMQ

| Aspecto | Kafka | RabbitMQ |
|---------|-------|----------|
| Modelo central | Log de eventos particionado | Broker com exchanges e filas |
| Destino de publicação | Topic | Exchange |
| Unidade de consumo | Partition dentro de um group | Mensagem em uma queue |
| Progresso | Offset por group e partition | ACK/NACK por entrega |
| Depois do consumo | Registro permanece pela retenção | ACK normalmente remove da fila |
| Distribuição independente | Consumer groups | Filas diferentes |
| Paralelismo | Limitado pelas partitions do topic no grupo | Vários consumers competem na fila |
| Ordem | Por partition | Associada à fila, com ressalvas de concorrência e redelivery |
| Roteamento | Topic, key e particionador | Exchanges, routing keys e bindings |
| Replay | Natural enquanto o registro estiver retido | Exige estratégia adicional depois do ACK |
| DLQ | Padrão com tópico de erro | DLX e DLQ configuráveis no broker |
| Uso comum | Event streaming, integração, analytics, logs | Filas de trabalho, comandos e roteamento flexível |

As ferramentas podem coexistir. Uma arquitetura pode usar RabbitMQ para comandos operacionais e Kafka para histórico de eventos e integrações.

---

# Topic não é exchange

É tentador comparar diretamente:

```text
Kafka topic = RabbitMQ exchange
```

Essa comparação é incompleta.

Uma exchange roteia, mas normalmente não armazena mensagens. Um topic Kafka organiza e armazena registros em partições.

```text
RabbitMQ exchange
   -> tabela de roteamento
   -> entrega para queues

Kafka topic
   -> conjunto de partitions
   -> armazenamento dos records
```

---

# Consumer group não é queue

Outra aproximação comum:

```text
Kafka consumer group = RabbitMQ queue
```

Ela ajuda a entender a distribuição independente, mas também não é equivalência completa.

Uma queue armazena mensagens. Um consumer group representa consumidores e seus offsets sobre dados armazenados nas partições do topic.

```text
RabbitMQ
Queue possui mensagens

Kafka
Topic possui records
Group possui progresso de leitura
```

---

# ACK x offset commit

| ACK no RabbitMQ | Offset commit no Kafka |
|-----------------|------------------------|
| Confirma uma entrega da fila. | Registra progresso por partição para o grupo. |
| Normalmente remove a mensagem da fila. | Não remove o registro do topic. |
| Pode usar NACK e requeue. | Pode reler conforme offsets e retenção. |

ACK e commit cumprem papéis relacionados ao progresso, mas possuem efeitos diferentes no armazenamento.

---

# Quando usar Kafka?

Kafka é uma boa escolha quando:

- vários sistemas precisam ler o mesmo fluxo;
- replay é importante;
- eventos precisam ficar armazenados;
- throughput alto é necessário;
- ordenação por chave é suficiente;
- dados alimentam analytics ou processamento em tempo real;
- novos consumers precisam ler eventos antigos;
- integrações usam um log compartilhado de eventos.

Exemplos:

- eventos de pedidos;
- transações financeiras;
- clickstream;
- telemetria;
- logs;
- CDC de banco de dados;
- eventos de IoT;
- pipelines de dados;
- atualização de projeções.

---

# Quando usar RabbitMQ?

RabbitMQ é uma boa escolha quando:

- o problema principal é uma fila de trabalho;
- routing keys e bindings complexos são importantes;
- mensagens devem desaparecer depois da confirmação;
- comandos precisam ser entregues a workers;
- prioridades, TTL e dead-letter por fila são importantes;
- replay histórico não é requisito principal.

Exemplos:

- envio de e-mail;
- geração de arquivos;
- processamento de imagens;
- comandos para workers;
- tarefas assíncronas;
- roteamento de mensagens por categoria.

---

# Kafka e RabbitMQ juntos

Não é necessário escolher sempre apenas um.

```text
API recebe pedido
      |
      v
Kafka registra pedido.criado
      |
      +--> analytics
      +--> auditoria
      +--> integrações
      |
      v
Serviço publica comando no RabbitMQ
      |
      v
Worker executa tarefa específica
```

Kafka pode registrar fatos duráveis. RabbitMQ pode distribuir comandos ou trabalhos operacionais.

---

# Monitoramento

Métricas importantes em Kafka:

- disponibilidade dos brokers;
- partições sem leader;
- réplicas fora de sincronia;
- throughput de entrada e saída;
- latência;
- uso de disco;
- consumer lag;
- frequência de rebalances;
- erros de produção e consumo;
- idade dos registros ainda não processados.

Consumer lag isolado não conta toda a história. Um lag de 1.000 pode ser grave para pagamentos em tempo real e aceitável para um processamento em lote, dependendo da taxa e do objetivo de tempo.

---

# Erros comuns

## Docker daemon is not running

```text
this error may indicate that the docker daemon is not running
```

Abra o Docker Desktop e aguarde o engine iniciar.

## ECONNREFUSED em localhost 9092

O broker está parado, ainda iniciando ou encerrou com erro.

```bash
docker compose ps
docker compose logs kafka
```

## AccessDeniedException no volume

O diretório montado precisa permitir escrita pelo usuário do container.

O laboratório usa:

```text
/var/lib/kafka/data
```

Esse caminho evita executar o broker como administrador apenas para gravar os logs.

## Interface abre, mas não encontra o broker

O container da interface precisa usar o listener da rede Docker:

```text
kafka:29092
```

Dentro de um container, `localhost:9092` apontaria para o próprio container, não para o broker.

## Consumer não mostra eventos antigos

O grupo pode já possuir offsets no final do tópico. Use um groupId novo ou execute:

```bash
npm run reprocessar
```

## Quarto consumer não recebe eventos

O tópico possui três partições. No mesmo grupo, somente três consumers podem receber uma partição simultaneamente.

## Uma partição está vazia

Poucas chaves podem gerar uma distribuição desigual. Quatro chaves não garantem ocupação uniforme de três partições.

## Tópico não existe

A criação automática está desativada. Execute:

```bash
npm run setup
```

---

# Boas práticas

- Escolha keys que preservem a ordem necessária e distribuam bem a carga.
- Evite concentrar grande volume em poucas keys.
- Defina a quantidade de partições considerando paralelismo e crescimento.
- Lembre que aumentar partições pode alterar o mapeamento das keys.
- Faça consumers idempotentes.
- Confirme offsets somente de acordo com o processamento concluído.
- Monitore consumer lag e idade do atraso.
- Use replication factor adequado em produção.
- Configure retenção conforme valor dos dados e capacidade de disco.
- Versione contratos de eventos.
- Use Schema Registry quando o ecossistema exigir governança de schemas.
- Inclua IDs de evento, correlação e rastreamento.
- Planeje retry e DLQ explicitamente.
- Evite payloads excessivamente grandes.
- Não exponha o broker sem autenticação e criptografia em produção.
- Teste o comportamento durante rebalances e reinicializações.
- Não trate um ambiente de um broker como arquitetura de produção.

---

# Exemplo prático

Uma loja registra eventos de pedidos.

```text
1. Cliente cria um pedido.
2. API salva o estado necessário.
3. Producer publica pedido.criado.
4. A key clienteId escolhe a partition.
5. Broker grava o record e atribui offset.
6. Grupo de processamento recebe o evento.
7. Grupo de auditoria também recebe.
8. Cada grupo avança seus próprios offsets.
9. Um grupo novo pode reler o histórico.
```

```text
Producer
   |
   | key=cliente-1
   v
pedidos.eventos / P1 / offset 10
   |
   +--> processadores-pedidos / offset 11
   |
   +--> auditoria-pedidos / offset 11
   |
   +--> replay futuro
```

---

# Comparando os conceitos

| Conceito | Responsabilidade |
|----------|------------------|
| Event | Representar um fato ocorrido. |
| Producer | Publicar records. |
| Topic | Organizar um fluxo de eventos. |
| Partition | Manter um log ordenado e permitir paralelismo. |
| Offset | Identificar posição dentro da partition. |
| Key | Orientar a escolha da partition. |
| Broker | Armazenar partitions e atender clientes. |
| Cluster | Agrupar brokers. |
| Leader | Coordenar a partition. |
| Replica | Copiar o log em outro broker. |
| Consumer | Ler e processar records. |
| Consumer group | Dividir partitions e manter progresso independente. |
| Lag | Medir quanto o grupo está atrás do final. |
| Retention | Definir por quanto tempo ou tamanho os dados ficam. |
| Replay | Reler records ainda retidos. |

---

# Partition x replica

| Partition | Replica |
|-----------|---------|
| Divide o topic em logs. | Copia uma partition. |
| Aumenta paralelismo. | Aumenta tolerância a falhas. |
| Possui offsets próprios. | Mantém os mesmos dados e offsets da partition copiada. |
| Pode ter um leader. | Pode ser leader ou follower. |

---

# Offset x event ID

| Offset | Event ID |
|--------|----------|
| Gerado pelo Kafka por partition. | Gerado pela aplicação. |
| Representa posição no log. | Representa identidade do evento. |
| Pode existir o mesmo número em outra partition. | Deve ser globalmente único quando usado para deduplicação. |
| Muda quando o evento é republicado. | Pode ser preservado conforme a regra de republicação. |

---

# Consumer x consumer group

| Consumer | Consumer group |
|----------|----------------|
| Processo que lê eventos. | Conjunto lógico de consumers. |
| Recebe partitions atribuídas. | Coordena divisão e offsets. |
| Pode entrar ou sair. | Continua identificado pelo groupId. |
| Executa a regra de negócio. | Representa uma finalidade de processamento. |

---

# Resumo

| Conceito | Resolve |
|----------|---------|
| Topic + partition | Organização, ordem local e paralelismo. |
| Key | Agrupamento de eventos relacionados na mesma partition. |
| Offset | Posição e retomada de leitura. |
| Broker + replication | Armazenamento distribuído e tolerância a falhas. |
| Consumer group | Escala horizontal e leituras independentes. |
| Retention + replay | Histórico e reprocessamento. |
| Lag | Visibilidade do atraso do consumidor. |

---

# Fluxo mental

```text
Preciso registrar um evento...

             |
             v
     Producer cria record
             |
             v
       Topic recebe
             |
             v
Key escolhe uma partition
             |
             v
Broker grava e atribui offset
             |
             v
Consumer groups leem separadamente
             |
      +------+------+
      |             |
Mesmo group     Groups diferentes
dividem P       leem o mesmo log
      |             |
      +------+------+
             |
             v
Offsets registram progresso
             |
             v
Retenção permite replay
```

---

# Referências

- Documentação oficial do Apache Kafka 4.4: https://kafka.apache.org/44/
- Kafka Getting Started: https://kafka.apache.org/44/getting-started/
- Kafka Quick Start: https://kafka.apache.org/44/getting-started/quickstart/
- Kafka Design: https://kafka.apache.org/44/design/design/
- Kafka Protocol e particionamento: https://kafka.apache.org/44/design/protocol/
- Cliente JavaScript da Confluent: https://docs.confluent.io/kafka-clients/javascript/current/overview.html
- Referência da API JavaScript: https://docs.confluent.io/platform/current/clients/confluent-kafka-javascript/docs/index.html
- Kafbat UI: https://ui.docs.kafbat.io/overview/getting-started


---

# Mensageria, Cache e Comunicação em Tempo Real - Semana 3 — Redis avançado TTL, invalidação, pubsub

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


---

# Mensageria, Cache e Comunicação em Tempo Real - Semana 4 — WebSocket + Socket.io

# WebSocket + Socket.IO com Express

Aplicações HTTP tradicionais seguem principalmente um modelo de requisição e resposta:

```text
Cliente faz uma requisição
          |
          v
Servidor processa
          |
          v
Servidor devolve uma resposta
          |
          v
Conversa encerrada
```

Esse modelo funciona muito bem para páginas, APIs REST, formulários e consultas. Entretanto, algumas aplicações precisam receber atualizações assim que algo acontece, sem ficar consultando o servidor repetidamente.

Exemplos:

- chats;
- notificações;
- jogos multiplayer;
- acompanhamento de pedidos;
- dashboards ao vivo;
- colaboração em documentos;
- presença online;
- indicador de digitação;
- placares;
- rastreamento de veículos;
- monitoramento de dispositivos.

Para esses casos, uma conexão persistente permite que cliente e servidor continuem trocando dados.

Os conceitos principais desta semana são:

- **WebSocket**: protocolo de comunicação bidirecional e persistente.
- **Socket.IO**: biblioteca de comunicação em tempo real baseada em eventos.
- **Engine.IO**: camada de transporte usada internamente pelo Socket.IO.
- **Socket**: representação de uma conexão de cliente.
- **Evento**: mensagem identificada por um nome.
- **Emit**: envio de um evento.
- **Listener**: função que reage a um evento.
- **Broadcast**: envio para vários clientes.
- **Room**: agrupamento lógico de sockets.
- **Acknowledgement**: confirmação enviada por callback.
- **Reconexão**: nova tentativa depois de uma queda.
- **Histórico**: armazenamento das mensagens anteriores.

---

# Comunicação em tempo real

Tempo real não significa necessariamente ausência absoluta de atraso. Significa que atualizações são entregues com baixa latência, perto do momento em que acontecem.

```text
Evento acontece no servidor
            |
            v
Servidor envia imediatamente
            |
            v
Cliente atualiza a interface

```


Uma arquitetura em tempo real normalmente precisa responder a perguntas como:


- Quem está conectado?
- Para quais clientes o evento deve ser enviado?
- O evento precisa ser armazenado?
- Um cliente desconectado precisa recebê-lo depois?
- É necessário confirmar o processamento?
- O cliente deve reconectar automaticamente?
- Como várias instâncias do servidor compartilham eventos?
- Como autenticar e autorizar cada conexão?

WebSocket e Socket.IO resolvem parte da comunicação, mas não substituem automaticamente banco de dados, fila ou autenticação.

---

# Polling

Antes de usar conexões persistentes, uma aplicação pode consultar o servidor periodicamente.

```text
Cliente -- tem novidade? --> Servidor
Cliente <-- não ----------- Servidor

Cliente -- tem novidade? --> Servidor
Cliente <-- não ----------- Servidor

Cliente -- tem novidade? --> Servidor
Cliente <-- sim ----------- Servidor
```

Exemplo:

```javascript
setInterval(async () => {
  const resposta = await fetch("/api/mensagens");
  const mensagens = await resposta.json();
  atualizarTela(mensagens);
}, 3000);
```

Problemas do polling:

- cria requisições mesmo sem novidades;
- adiciona latência de até o intervalo configurado;
- aumenta carga no servidor;
- repete headers HTTP;
- pode gerar picos sincronizados de requisições.

Ainda pode ser adequado para dados que mudam pouco ou não exigem baixa latência.

---

# Long polling

No long polling, o servidor segura a requisição até ter uma resposta ou atingir um timeout.

```text
Cliente envia requisição
          |
          v
Servidor mantém aberta
          |
     evento acontece
          |
          v
Servidor responde
          |
          v
Cliente abre outra requisição
```

Ele reduz consultas vazias, mas continua criando novas requisições depois de cada resposta.

O Engine.IO pode utilizar HTTP long-polling como transporte inicial ou fallback.

---

# Server-Sent Events

SSE, ou **Server-Sent Events**, mantém uma resposta HTTP aberta para o servidor enviar eventos ao cliente.

```text
Cliente ---- GET /eventos ----> Servidor
Cliente <--- evento 1 ---------- Servidor
Cliente <--- evento 2 ---------- Servidor
Cliente <--- evento 3 ---------- Servidor
```

Características:

- comunicação servidor → cliente;
- utiliza HTTP;
- formato `text/event-stream`;
- navegador oferece `EventSource`;
- reconexão simples;
- adequado para feeds e notificações.

SSE é unidirecional. Para enviar dados ao servidor, o cliente normalmente faz `POST`, `PUT` ou outra requisição HTTP.

Na Semana 3, o laboratório Redis utilizou:

```text
POST /notificacoes -> enviar
GET /eventos       -> receber por SSE
```

---

# WebSocket

WebSocket é um protocolo padronizado para comunicação persistente e bidirecional.

```text
Cliente <====================> Servidor
          conexão persistente
          duas direções
```

Depois que a conexão é estabelecida:

- cliente pode enviar quando quiser;
- servidor pode enviar quando quiser;
- não é necessário criar uma requisição HTTP completa para cada mensagem;
- frames podem transportar texto ou dados binários.

Esse modelo é chamado de **full-duplex**.

---

# Handshake e upgrade

Uma conexão WebSocket normalmente começa com uma requisição HTTP de upgrade.

```text
Cliente
   |
   | HTTP: Upgrade: websocket
   v
Servidor
   |
   | 101 Switching Protocols
   v
Conexão WebSocket estabelecida
```

Depois do upgrade, a conexão deixa de seguir o ciclo normal de uma requisição HTTP por mensagem e passa a trocar frames WebSocket.

Esse handshake permite reutilizar a infraestrutura HTTP inicial, incluindo domínio, cookies, TLS e proxies compatíveis.

---

# Frames WebSocket

WebSocket troca unidades chamadas frames.

Tipos importantes:

- texto;
- binário;
- ping;
- pong;
- close;
- continuação.

Ping e pong podem ajudar a detectar conexões que deixaram de responder.

Ao usar WebSocket nativo, a aplicação precisa definir seu próprio protocolo de mensagens:

```json
{
  "tipo": "mensagem:nova",
  "dados": {
    "texto": "Olá"
  }
}
```

Também precisa implementar regras como reconexão, rooms e acknowledgements quando necessárias.

---

# API WebSocket do navegador

Exemplo simplificado:

```javascript
const socket = new WebSocket("ws://localhost:3000");

socket.addEventListener("open", () => {
  socket.send(JSON.stringify({ tipo: "saudacao" }));
});

socket.addEventListener("message", (evento) => {
  console.log(JSON.parse(evento.data));
});

socket.addEventListener("close", () => {
  console.log("Conexão encerrada");
});
```

O WebSocket nativo oferece uma base menor. Funcionalidades de nível mais alto precisam ser adicionadas pela aplicação.

---

# Socket.IO

Socket.IO é uma biblioteca para comunicação em tempo real orientada a eventos.

Em vez de trabalhar diretamente com frames, a aplicação utiliza nomes de eventos:

```javascript
socket.emit("mensagem:enviar", {
  texto: "Olá",
});
```

No outro lado:

```javascript
socket.on("mensagem:enviar", (dados) => {
  console.log(dados.texto);
});
```

Socket.IO fornece recursos como:

- eventos nomeados;
- serialização de dados;
- acknowledgements;
- reconexão no cliente;
- rooms;
- namespaces;
- broadcast;
- middlewares;
- fallback de transporte;
- heartbeat;
- integração com adapters.

---

# Socket.IO não é WebSocket puro

Socket.IO pode usar WebSocket como transporte, mas possui protocolo próprio.

```text
WebSocket
└── protocolo de transporte padronizado

Socket.IO
├── protocolo Socket.IO
├── Engine.IO
├── polling ou WebSocket
├── eventos nomeados
├── rooms
└── acknowledgements
```

Consequências:

- cliente Socket.IO deve conversar com servidor Socket.IO;
- cliente WebSocket nativo não interpreta automaticamente Socket.IO;
- ferramentas de WebSocket puro não reproduzem diretamente os eventos Socket.IO;
- versões incompatíveis de cliente e servidor podem causar problemas.

```text
WebSocket client ---> Socket.IO server
        não é compatibilidade automática
```

---

# WebSocket x Socket.IO

| WebSocket | Socket.IO |
|-----------|-----------|
| protocolo padronizado | biblioteca e protocolo próprio |
| API de baixo nível | API orientada a eventos |
| texto e binário | eventos e payloads serializáveis |
| reconexão deve ser implementada | cliente possui reconexão automática |
| rooms devem ser implementadas | rooms integradas |
| ACK de aplicação deve ser criado | acknowledgements integrados |
| menor abstração | mais recursos prontos |
| cliente nativo do navegador | exige cliente Socket.IO |

Escolha WebSocket puro quando precisar do protocolo padrão e quiser controlar a camada de aplicação. Escolha Socket.IO quando eventos, reconexão, rooms e broadcast facilitarem o projeto.

---

# Engine.IO

Engine.IO é a camada de transporte usada pelo Socket.IO.

Fluxo comum:

```text
Cliente conecta
      |
      v
HTTP long-polling
      |
      | testa upgrade
      v
WebSocket
```

Na interface do laboratório, o painel de conexão mostra o transporte atual:

```text
polling
```

e, quando o upgrade funciona:

```text
websocket
```

O Socket.IO também mantém heartbeat para detectar conexões quebradas.

---

# Express e Socket.IO

Express continua responsável pelas rotas HTTP e arquivos estáticos. Socket.IO é anexado ao mesmo servidor HTTP.

```javascript
import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";

const app = express();
const servidorHttp = createServer(app);
const io = new Server(servidorHttp);

servidorHttp.listen(3000);
```

Arquitetura:

```text
                Servidor HTTP
                /           \
               /             \
          Express           Socket.IO
      páginas e APIs       conexão persistente
```

O projeto não usa `app.listen()` porque esse método criaria e iniciaria outro servidor HTTP. Socket.IO precisa estar anexado ao mesmo servidor que fica escutando a porta.

---

# Arquivos estáticos com Express

O laboratório entrega HTML, CSS e JavaScript pelo Express:

```javascript
app.use(express.static(pastaPublica));
```

Quando o navegador abre:

```text
http://localhost:3000
```

Express entrega:

```text
public/index.html
public/style.css
public/app.js
```

O cliente Socket.IO é servido automaticamente em:

```text
/socket.io/socket.io.js
```

No HTML:

```html
<script src="/socket.io/socket.io.js"></script>
<script src="/app.js"></script>
```

---

# Servidor Socket.IO

O servidor escuta novas conexões:

```javascript
io.on("connection", (socket) => {
  console.log(`Conectado: ${socket.id}`);
});
```

Cada `socket` representa uma conexão específica.

```text
Navegador A -> socket A
Navegador B -> socket B
Celular C   -> socket C
```

O objeto `io` representa o servidor Socket.IO e permite enviar para múltiplos sockets.

---

# Cliente Socket.IO

No navegador:

```javascript
const socket = io({
  autoConnect: false,
});
```

`autoConnect: false` impede a conexão imediata. O laboratório conecta apenas quando a pessoa envia o formulário de entrada:

```javascript
socket.connect();
```

Isso permite observar claramente o estado desconectado e o momento da conexão.

---

# Socket ID

Cada conexão recebe um identificador:

```text
socket.id
```

Ele é útil para:

- identificar a conexão atual;
- diagnosticar eventos;
- enviar para uma conexão específica;
- criar rooms privadas temporárias.

Entretanto, Socket ID não deve ser tratado como identidade permanente de usuário.

```text
Usuário reconecta
       |
       v
pode receber outro Socket ID
```

A identidade real deve vir de autenticação, sessão ou token.

---

# Eventos

Eventos organizam a comunicação.

```text
nome do evento + payload
```

Exemplo:

```javascript
socket.emit("produto:atualizado", {
  id: 10,
  preco: 180,
});
```

Listener:

```javascript
socket.on("produto:atualizado", (produto) => {
  atualizarProdutoNaTela(produto);
});
```

Boas práticas para nomes:

```text
entidade:ação

mensagem:enviar
mensagem:nova
sala:entrar
sala:usuarios
usuario:digitando
```

Nomes claros funcionam como parte do contrato entre cliente e servidor.

---

# Emit e listener

`emit` envia:

```javascript
socket.emit("mensagem:enviar", { texto: "Olá" });
```

`on` escuta:

```javascript
socket.on("mensagem:enviar", (dados) => {
  console.log(dados);
});
```

`once` escuta apenas uma ocorrência:

```javascript
socket.once("configuracao:inicial", callback);
```

`off` remove listener:

```javascript
socket.off("mensagem:nova", callback);
```

Remover listeners é importante quando componentes são desmontados ou handlers são registrados novamente, evitando duplicidade e vazamento de memória.

---

# Payload

Socket.IO serializa objetos, arrays, strings e outros valores compatíveis.

```javascript
socket.emit("mensagem:enviar", {
  texto: "Olá",
  destinatario: "geral",
});
```

O servidor nunca deve confiar no payload recebido.

Validações importantes:

- tipo dos campos;
- presença obrigatória;
- tamanho máximo;
- formato;
- autorização;
- sala permitida;
- conteúdo malicioso;
- limite de frequência.

No laboratório, nomes, salas e mensagens são normalizados antes do uso.

---

# Normalização do laboratório

Nome:

```text
remove espaços extras
limita a 24 caracteres
```

Sala:

```text
" Sala de Estudos "
        |
        v
"sala-de-estudos"
```

Mensagem:

```text
remove espaços externos
reduz espaços repetidos
limita a 300 caracteres
```

Normalização facilita comparação e evita nomes diferentes representando a mesma sala.

---

# Broadcast

Broadcast é o envio para vários clientes.

## Somente o socket atual

```javascript
socket.emit("evento", dados);
```

## Todos os sockets conectados

```javascript
io.emit("evento", dados);
```

## Todos, menos o remetente

```javascript
socket.broadcast.emit("evento", dados);
```

## Todos de uma room, incluindo remetente

```javascript
io.to("geral").emit("evento", dados);
```

## Room, menos o remetente

```javascript
socket.to("geral").emit("evento", dados);
```

Escolher o emissor errado pode duplicar mensagens ou enviá-las para clientes indevidos.

---

# Rooms

Room é um agrupamento lógico de sockets.

```text
Room geral
├── socket A
├── socket B
└── socket C

Room suporte
├── socket D
└── socket E
```

Entrada:

```javascript
await socket.join("geral");
```

Saída:

```javascript
await socket.leave("geral");
```

Envio:

```javascript
io.to("geral").emit("mensagem:nova", mensagem);
```

Rooms são um conceito do servidor. O cliente pede para entrar, mas o servidor deve validar e decidir se a entrada é permitida.

---

# Casos de uso de rooms

```text
pedido:123
usuario:42
empresa:10
partida:abc
documento:900
suporte
geral
```

Exemplos:

- cada usuário entra em uma room privada;
- cada empresa recebe apenas seus eventos;
- participantes de uma partida recebem atualizações;
- pessoas editando um documento compartilham alterações;
- atendentes são separados por setor.

Um socket pode participar de várias rooms simultaneamente.

---

# Rooms internas do adapter

O adapter mantém estruturas que relacionam sockets e rooms.

Cada socket também participa automaticamente de uma room com seu próprio Socket ID. Por isso, ao listar rooms públicas, o laboratório filtra nomes que correspondem a IDs de socket.

```javascript
const namespace = io.of("/");

const salas = [...namespace.adapter.rooms.entries()]
  .filter(([nome]) => !namespace.sockets.has(nome));
```

Essas estruturas existem em memória quando é usado o adapter padrão.

---

# Acknowledgement

Acknowledgement é uma confirmação por callback.

Cliente:

```javascript
socket.emit("mensagem:enviar", dados, (resposta) => {
  console.log(resposta);
});
```

Servidor:

```javascript
socket.on("mensagem:enviar", (dados, callback) => {
  callback({
    ok: true,
    mensagemId: "123",
  });
});
```

Fluxo:

```text
Cliente -- evento + callback --> Servidor
Cliente <-- callback(resposta) -- Servidor
```

No laboratório, o ACK confirma que o servidor validou, criou e publicou a mensagem.

Ele não confirma necessariamente que:

- todos os clientes exibiram a mensagem;
- a mensagem foi salva em banco;
- outro serviço processou o conteúdo;
- a mensagem sobreviverá a uma reinicialização.

O significado do ACK deve ser definido pelo contrato da aplicação.

---

# Timeout de acknowledgement

O cliente pode definir um tempo máximo:

```javascript
socket.timeout(5000).emit(
  "mensagem:enviar",
  dados,
  (erro, resposta) => {
    if (erro) {
      console.log("Sem confirmação");
      return;
    }

    console.log(resposta);
  },
);
```

O timeout evita esperar indefinidamente. Porém, ausência de ACK não prova que o servidor não processou o evento. A resposta pode ter sido perdida depois do processamento.

Operações críticas precisam de idempotência e identificadores para evitar duplicidade em tentativas.

---

# Entrega de mensagens

Socket.IO não deve ser confundido com uma fila durável.

Por padrão:

- o servidor não mantém histórico automaticamente;
- cliente desconectado pode perder broadcasts;
- reiniciar o processo remove estado em memória;
- acknowledgement não cria persistência;
- rooms não são banco de dados.

```text
Cliente online
    -> recebe broadcast

Cliente offline
    -> pode perder broadcast
```

Quando mensagens não podem ser perdidas, use armazenamento durável e um protocolo de sincronização.

---

# Histórico de mensagens

O histórico não é automático no Socket.IO. O laboratório implementa uma classe `HistoricoSalas`.

```text
Map
├── geral   -> [mensagem 1, mensagem 2, ...]
├── suporte -> [mensagem 1, mensagem 2, ...]
└── pedidos -> [mensagem 1, mensagem 2, ...]
```

Cada sala guarda no máximo 50 mensagens.

Ao passar do limite:

```text
51 mensagens
     |
     v
remove a mais antiga
     |
     v
mantém as últimas 50
```

Isso impede crescimento ilimitado da memória durante o estudo.

---

# Fluxo do histórico

Ao enviar:

```text
mensagem:enviar
       |
       v
servidor valida
       |
       v
cria objeto da mensagem
       |
       v
historico.adicionar(mensagem)
       |
       v
io.to(sala).emit("mensagem:nova")
```

Ao entrar:

```text
sala:entrar
     |
     v
socket.join(sala)
     |
     v
historico.listar(sala)
     |
     v
socket.emit("sala:historico")
     |
     v
novo cliente renderiza mensagens anteriores
```

`socket.emit` envia o histórico somente ao participante que acabou de entrar. Não é necessário reenviá-lo a todos da sala.

---

# Limitação do histórico em memória

O histórico atual existe apenas dentro do processo Node.js.

```text
Servidor reinicia
       |
       v
Map é recriado vazio
       |
       v
histórico perdido
```

Também há problema quando existem várias instâncias:

```text
Servidor A possui histórico A
Servidor B possui histórico B
```

Para persistência real, pode-se usar:

- Redis List;
- Redis Stream;
- PostgreSQL;
- MongoDB;
- Kafka para eventos duráveis;
- outro banco adequado.

O adapter Redis do Socket.IO distribui eventos entre servidores, mas não substitui automaticamente um armazenamento de histórico.

---

# Presença online

Presença indica quem está conectado.

No laboratório:

```javascript
const sockets = await io.in(sala).fetchSockets();
```

Depois, os nomes são obtidos de `socket.data.usuario` e enviados:

```javascript
io.to(sala).emit("sala:usuarios", {
  sala,
  usuarios,
});
```

Fluxo:

```text
usuário entra ou sai
        |
        v
servidor consulta sockets da room
        |
        v
cria lista de nomes
        |
        v
envia sala:usuarios
```

Em produção, várias abas do mesmo usuário podem gerar várias conexões. É preciso definir se presença representa usuário, dispositivo, aba ou sessão.

---

# socket.data

`socket.data` guarda informações associadas à conexão:

```javascript
socket.data.usuario = entrada.usuario;
socket.data.sala = entrada.sala;
```

Esses dados ficam disponíveis nos listeners do socket.

```text
socket.data
├── usuario
└── sala
```

É estado em memória. Não deve ser considerado armazenamento permanente.

Dados sensíveis devem ser tratados com cuidado, principalmente em logs e adapters distribuídos.

---

# Indicador de digitação

O cliente emite:

```javascript
socket.emit("usuario:digitando", {
  ativo: true,
});
```

Servidor distribui para os outros da sala:

```javascript
socket.to(sala).emit("usuario:digitando", {
  usuario,
  ativo: true,
});
```

O evento não volta para o remetente porque usa `socket.to()`.

Indicador de digitação é efêmero. Não precisa ser persistido nem entregue depois.

Para evitar excesso de eventos, o cliente usa um temporizador e envia `ativo: false` depois de um período sem digitação.

---

# Disconnect

Quando a conexão termina:

```javascript
socket.on("disconnect", (motivo) => {
  console.log(motivo);
});
```

Possíveis causas incluem:

- pessoa fechou a página;
- cliente chamou `disconnect()`;
- servidor foi encerrado;
- timeout de ping;
- rede caiu;
- transporte falhou.

No laboratório, o servidor:

1. registra a desconexão;
2. avisa a room;
3. atualiza a lista de participantes.

Sockets deixam suas rooms automaticamente ao desconectar.

---

# Reconexão

O cliente Socket.IO pode tentar reconectar depois de uma queda inesperada.

```text
conectado
   |
rede cai
   |
desconectado
   |
tentativas com atraso
   |
reconectado
```

Reconectar o transporte não restaura automaticamente todo estado da aplicação.

Depois de reconectar, talvez seja necessário:

- autenticar novamente;
- entrar novamente em rooms;
- buscar dados atuais;
- sincronizar mensagens perdidas;
- atualizar presença;
- obter novo Socket ID.

O cliente do laboratório mantém os dados de entrada e solicita novamente a entrada na sala após conectar.

---

# connect_error

Falhas de conexão podem ser observadas:

```javascript
socket.on("connect_error", (erro) => {
  console.error(erro.message);
});
```

Causas comuns:

- servidor parado;
- porta incorreta;
- CORS;
- autenticação rejeitada;
- proxy sem suporte adequado;
- versões incompatíveis;
- caminho Socket.IO diferente;
- firewall.

Mostrar uma mensagem clara ajuda o usuário a distinguir “chat vazio” de “servidor indisponível”.

---

# Namespaces

Namespace cria uma separação lógica de conexões dentro do mesmo servidor.

```javascript
const admin = io.of("/admin");
const chat = io.of("/chat");
```

Clientes conectam a um namespace específico:

```javascript
const socket = io("/chat");
```

Diferença mental:

```text
Namespace
  separa lógica e conexão Socket.IO

Room
  agrupa sockets dentro de um namespace
```

Use rooms para grupos dinâmicos comuns. Use namespaces quando houver separação maior de handlers, middlewares ou finalidade.

O laboratório usa apenas o namespace padrão `/`.

---

# Middlewares e autenticação

Um middleware Socket.IO pode validar a conexão:

```javascript
io.use((socket, next) => {
  const token = socket.handshake.auth.token;

  if (!tokenValido(token)) {
    next(new Error("Não autorizado"));
    return;
  }

  next();
});
```

Cliente:

```javascript
const socket = io({
  auth: {
    token,
  },
});
```

Depois de autenticar, o servidor ainda precisa autorizar cada ação:

```text
autenticado
    não significa
autorizado para qualquer sala
```

Exemplo:

```text
usuário 42 tenta entrar em empresa:99
        |
        v
servidor verifica permissão
        |
    permitido ou rejeitado
```

O laboratório não possui autenticação porque o foco é comunicação local.

---

# CORS

Quando cliente e servidor usam origens diferentes, pode ser necessário configurar CORS.

Exemplo conceitual:

```javascript
const io = new Server(servidorHttp, {
  cors: {
    origin: "https://frontend.exemplo.com",
    credentials: true,
  },
});
```

Não use `origin: "*"` indiscriminadamente quando houver credenciais ou dados privados.

No laboratório, frontend e backend usam `http://localhost:3000`, então compartilham a mesma origem.

---

# Segurança

Uma conexão persistente não elimina validações de segurança.

Boas práticas:

- autenticar no handshake;
- autorizar entrada em rooms;
- validar todos os payloads;
- limitar tamanho de mensagens;
- aplicar rate limiting;
- escapar conteúdo ao renderizar;
- usar HTTPS/WSS em produção;
- não confiar em Socket ID como identidade;
- evitar dados sensíveis em logs;
- tratar eventos desconhecidos;
- monitorar conexões abusivas;
- encerrar sockets revogados;
- atualizar dependências.

O laboratório renderiza mensagens com `textContent`, evitando interpretar o texto como HTML.

---

# Rate limiting em eventos

Uma conexão aberta pode enviar muitos eventos rapidamente.

```text
cliente malicioso
    -> mensagem:enviar milhares de vezes
```

Proteções possíveis:

- contador por usuário;
- contador por Socket ID;
- janela de tempo;
- Redis para rate limit distribuído;
- limite de tamanho;
- bloqueio temporário;
- desconexão em abuso.

Rate limiting HTTP não protege automaticamente todos os eventos Socket.IO.

---

# Escalando Socket.IO

Com uma instância:

```text
Clientes -> Servidor A
```

Rooms e sockets ficam na memória do processo A.

Com várias instâncias:

```text
             Load balancer
              /          \
             v            v
        Servidor A    Servidor B
```

Um cliente conectado ao A não está automaticamente visível ao B.

Para distribuir broadcasts, usa-se um adapter compartilhado, como o Redis Adapter:

```text
Servidor A ----+
               |
               v
             Redis
               ^
               |
Servidor B ----+
```

O adapter propaga eventos entre instâncias. Estado de negócio e histórico ainda precisam de armazenamento próprio.

---

# Sticky sessions

Quando HTTP long-polling está habilitado em múltiplas instâncias, as requisições relacionadas a uma conexão precisam chegar à instância correta. Isso normalmente exige sticky sessions no balanceador.

```text
cliente X -> sempre Servidor A durante a sessão
cliente Y -> sempre Servidor B durante a sessão
```

Sem afinidade adequada, uma requisição de polling pode chegar a um servidor que não conhece aquela sessão.

WebSocket já mantém uma conexão TCP específica, mas o handshake, fallback e reconexões ainda exigem configuração correta da infraestrutura.

---

# Redis Adapter x histórico Redis

São responsabilidades diferentes.

| Redis Adapter | Histórico no Redis |
|---------------|--------------------|
| distribui eventos entre servidores | armazena mensagens |
| sincroniza broadcast e rooms conforme o adapter | permite buscar dados antigos |
| usa Redis como meio de coordenação | usa estruturas como List ou Stream |
| não cria automaticamente replay | aplicação implementa leitura e retenção |

Uma arquitetura pode utilizar os dois.

---

# WebSocket x SSE x polling

| Recurso | Polling | SSE | WebSocket |
|---------|---------|-----|-----------|
| Direção | cliente consulta | servidor → cliente | duas direções |
| Conexão | várias requisições | resposta longa | conexão persistente |
| API do navegador | `fetch` | `EventSource` | `WebSocket` |
| Complexidade | baixa | baixa/média | média |
| Binário | via HTTP comum | não é foco | sim |
| Uso típico | atualizações ocasionais | feeds e notificações | chat e interação bidirecional |

Socket.IO adiciona uma camada de recursos sobre seus transportes.

---

# Socket.IO x Redis Pub/Sub

Socket.IO conecta clientes à aplicação. Redis Pub/Sub conecta processos por canais efêmeros.

```text
Navegador <-> Socket.IO Server <-> Redis Pub/Sub <-> outro servidor
```

| Socket.IO | Redis Pub/Sub |
|-----------|---------------|
| conexão com clientes | comunicação entre clientes Redis |
| eventos, rooms e ACKs | canais e publicações |
| pode usar WebSocket | usa protocolo Redis |
| estado de sockets | não conhece navegador ou room Socket.IO diretamente |
| biblioteca de tempo real | mecanismo de fan-out efêmero |

O Redis Adapter combina esses conceitos para distribuir eventos Socket.IO entre processos.

---

# Socket.IO x RabbitMQ x Kafka

```text
Socket.IO
servidor <-> clientes conectados

RabbitMQ
producer -> exchange -> queue -> consumer

Kafka
producer -> topic/partition -> consumer group
```

| Aspecto | Socket.IO | RabbitMQ | Kafka |
|---------|-----------|----------|-------|
| Foco | comunicação em tempo real com clientes | filas e roteamento | log durável de eventos |
| Cliente offline | pode perder eventos | fila pode aguardar | grupo pode ler depois |
| Persistência | não automática | mensagens em filas | registros retidos |
| ACK | callback de aplicação | ACK/NACK do broker | commit de offset |
| Agrupamento | rooms | queues e bindings | topics e groups |
| Replay | exige implementação | não é modelo principal | natural durante retenção |

As tecnologias podem coexistir:

```text
Kafka registra evento durável
       |
       v
Serviço processa
       |
       v
Socket.IO atualiza usuários online
```

---

# Fluxo completo do laboratório

```text
Navegador A                            Navegador B
     |                                     |
     | GET /                               | GET /
     v                                     v
                Express
          entrega HTML/CSS/JS
                     |
     +---------------+---------------+
     |                               |
     v                               v
Socket.IO Client A             Socket.IO Client B
     |                               |
     +----------- conexão -----------+
                     |
                     v
              Socket.IO Server
                     |
             +-------+-------+
             |               |
             v               v
          Rooms       Histórico em Map
```

---

# Fluxo de entrada na sala

```text
Usuário preenche nome e sala
            |
            v
cliente chama socket.connect()
            |
            v
servidor recebe connection
            |
            v
cliente emite sala:entrar
            |
            v
servidor normaliza e valida
            |
            v
socket.join(sala)
            |
            +--> envia sala:historico ao novo cliente
            +--> avisa entrada aos outros
            +--> atualiza sala:usuarios
            |
            v
callback confirma entrada
```

---

# Fluxo de envio de mensagem

```text
Formulário de mensagem
        |
        v
mensagem:enviar
        |
        v
servidor verifica usuário e sala
        |
        v
normaliza texto
        |
        v
cria ID e timestamp
        |
        v
salva no histórico da sala
        |
        v
io.to(sala).emit("mensagem:nova")
        |
        v
todos da sala recebem
        |
        v
callback confirma mensagemId
```

---

# Objeto de mensagem

O laboratório cria mensagens com:

```javascript
{
  id,
  tipo,
  usuario,
  texto,
  sala,
  socketId,
  enviadaEm,
}
```

Responsabilidade dos campos:

| Campo | Finalidade |
|-------|------------|
| `id` | identificar a mensagem |
| `tipo` | diferenciar usuário e sistema |
| `usuario` | nome exibido |
| `texto` | conteúdo normalizado |
| `sala` | escopo da mensagem |
| `socketId` | conexão que originou |
| `enviadaEm` | horário ISO de criação |

Um sistema real também poderia ter `usuarioId`, status de entrega, edição, exclusão e versão.

---

# Rotas HTTP do laboratório

## Status

```http
GET /api/status
```

Resposta aproximada:

```json
{
  "aplicacao": "Laboratório Socket.IO",
  "conexoes": 2,
  "porta": 3000
}
```

## Salas

```http
GET /api/salas
```

Resposta aproximada:

```json
{
  "salas": [
    {
      "nome": "geral",
      "participantes": 2,
      "mensagensArmazenadas": 8
    }
  ]
}
```

Essas rotas são HTTP comuns. Mensagens usam Socket.IO.

---

# Eventos do laboratório

| Direção | Evento | Responsabilidade |
|---------|--------|------------------|
| servidor → cliente | `conexao:pronta` | informar Socket ID e transporte |
| cliente → servidor | `sala:entrar` | solicitar entrada em room |
| cliente → servidor | `mensagem:enviar` | enviar texto com ACK |
| servidor → cliente | `mensagem:nova` | distribuir nova mensagem |
| servidor → cliente | `sala:historico` | entregar mensagens anteriores |
| servidor → cliente | `sala:usuarios` | atualizar participantes |
| duas direções | `usuario:digitando` | estado efêmero de digitação |
| interno | `disconnect` | tratar fim da conexão |

---

# Arquivos do laboratório

| Arquivo | Responsabilidade |
|---------|------------------|
| `package.json` | scripts e dependências |
| `src/servidor.js` | Express, HTTP, Socket.IO, rooms e eventos |
| `src/chat.js` | normalização, mensagens e histórico |
| `public/index.html` | estrutura visual |
| `public/app.js` | cliente Socket.IO no navegador |
| `public/style.css` | aparência responsiva |
| `test/chat.test.js` | regras puras e histórico |
| `README.md` | execução e experiências práticas |

---

# Executando o laboratório

Abra um terminal em `Exercises`:

```bash
npm install
npm start
```

Abra:

```text
http://localhost:3000
```

Modo de desenvolvimento:

```bash
npm run dev
```

Testes:

```bash
npm test
```

O projeto não precisa de Docker para funcionar.

---

# Experiência prática

## Mesma sala

```text
Aba 1: Ana   / sala geral
Aba 2: Bruno / sala geral
```

Mensagens são recebidas nas duas abas.

## Salas diferentes

```text
Aba 1: Ana   / sala geral
Aba 2: Bruno / sala suporte
```

Mensagens ficam isoladas.

## Histórico

1. Ana entra em `geral`.
2. Ana envia mensagens.
3. Bruno entra depois em `geral`.
4. Bruno recebe até 50 mensagens anteriores.
5. Reiniciar o servidor apaga o histórico.

## Presença

Abrir e fechar abas atualiza a lista de participantes.

## Transporte

Observar possível mudança:

```text
polling -> websocket
```

---

# Testes automatizados

Os testes verificam regras que não dependem de navegador ou rede:

- normalização da sala;
- rejeição de nome curto;
- rejeição de sala curta;
- limite de 300 caracteres;
- criação de ID e timestamp;
- isolamento de histórico por sala;
- limite das mensagens armazenadas.

Separar regras puras da camada de rede facilita testes rápidos.

```text
src/chat.js
    lógica testável sem servidor

src/servidor.js
    integração HTTP e Socket.IO
```

---

# Postman e Socket.IO

Postman pode testar as rotas HTTP:

```text
GET http://localhost:3000/api/status
GET http://localhost:3000/api/salas
```

Uma conexão WebSocket pura no Postman não equivale automaticamente a um cliente Socket.IO, porque os protocolos são diferentes.

Para testar eventos Socket.IO, prefira:

- a interface do laboratório;
- um cliente `socket.io-client`;
- testes de integração com biblioteca compatível;
- ferramenta que suporte especificamente Socket.IO.

---

# Erros comuns

## Porta 3000 ocupada

Mensagem semelhante:

```text
EADDRINUSE: address already in use :::3000
```

Encerre o processo anterior ou defina outra porta:

```powershell
$env:PORT=3001
npm start
```

Depois acesse:

```text
http://localhost:3001
```

## A página abre, mas não conecta

Verifique:

- servidor ainda está executando;
- console do navegador;
- URL e porta;
- `connect_error`;
- firewall;
- compatibilidade cliente/servidor.

## Mensagem não chega em outra aba

Verifique se as duas abas estão na mesma room normalizada.

```text
"Sala Geral" -> sala-geral
"geral"      -> geral
```

Esses nomes representam rooms diferentes.

## Histórico vazio

Possíveis motivos:

- ninguém enviou mensagem na room;
- servidor reiniciou;
- pessoa entrou em outra room;
- histórico ultrapassou o limite e mensagens antigas foram removidas;
- mensagem de sistema não é armazenada no histórico.

## Mensagem aparece duplicada

Possíveis causas:

- listener registrado mais de uma vez;
- cliente adiciona localmente e também recebe broadcast;
- retry sem idempotência;
- componente não removeu listener.

No laboratório, a mensagem é renderizada quando chega por `mensagem:nova`, inclusive para o remetente.

## Cliente reconecta, mas não recebe sala

Reconexão de transporte não garante restauração automática do estado. Emita novamente `sala:entrar` e sincronize dados.

## `app.listen()` e Socket.IO não funcionam juntos

Use:

```javascript
const servidorHttp = createServer(app);
const io = new Server(servidorHttp);
servidorHttp.listen(3000);
```

## WebSocket do Postman não entende eventos

Socket.IO não é WebSocket puro. Use cliente Socket.IO compatível.

---

# Boas práticas

- Defina contratos claros de eventos.
- Use nomes consistentes.
- Valide payloads no servidor.
- Autentique a conexão.
- Autorize cada room e ação.
- Limite tamanho e frequência.
- Não use Socket ID como identidade permanente.
- Use acknowledgements com significado documentado.
- Adicione timeout aos ACKs importantes.
- Torne operações críticas idempotentes.
- Remova listeners que não são mais usados.
- Sincronize estado após reconexão.
- Persista dados que não podem ser perdidos.
- Limite históricos em memória.
- Monitore conexões, latência e erros.
- Configure proxy e load balancer corretamente.
- Use TLS em produção.
- Planeje adapter e sticky sessions ao escalar.
- Teste desconexões e reinicializações.
- Não trate broadcast como entrega garantida.

---

# Monitoramento

Métricas úteis:

- conexões atuais;
- conexões por namespace;
- participantes por room;
- taxa de conexão e desconexão;
- falhas de handshake;
- tentativas de reconexão;
- transporte usado;
- latência de acknowledgements;
- eventos por segundo;
- bytes enviados e recebidos;
- erros de validação;
- memória usada por histórico;
- mensagens descartadas;
- saúde do adapter distribuído.

Logs devem incluir contexto suficiente, sem expor tokens ou dados sensíveis.

---

# Quando usar WebSocket?

WebSocket é adequado quando:

- comunicação precisa acontecer nas duas direções;
- atualizações são frequentes;
- baixa latência é importante;
- cliente e servidor permanecem conectados;
- protocolo padrão é desejado;
- aplicação pode implementar recursos adicionais.

Exemplos:

- jogo;
- chat;
- colaboração;
- telemetria interativa;
- terminal remoto.

---

# Quando usar Socket.IO?

Socket.IO é adequado quando:

- eventos nomeados simplificam o domínio;
- rooms são necessárias;
- reconexão automática é útil;
- acknowledgements ajudam;
- fallback de transporte é desejado;
- existe ecossistema cliente compatível;
- integração com adapters será usada.

Ele não é automaticamente a melhor opção quando interoperabilidade com WebSocket padrão é requisito.

---

# Quando usar SSE?

SSE é uma boa opção quando:

- fluxo principal é servidor → cliente;
- dados são textuais;
- HTTP simples é suficiente;
- `EventSource` atende o navegador;
- cliente pode enviar por REST separadamente.

Exemplos:

- notificações;
- progresso de tarefas;
- feed;
- logs ao vivo;
- resposta incremental.

---

# Comparando os conceitos

| Conceito | Responsabilidade |
|----------|------------------|
| HTTP | requisição e resposta |
| Polling | consultar periodicamente |
| SSE | servidor enviar por conexão HTTP aberta |
| WebSocket | canal bidirecional persistente |
| Socket.IO | eventos e recursos de alto nível |
| Engine.IO | gerenciar transporte e heartbeat |
| Socket | representar uma conexão |
| Evento | nomear uma mensagem |
| Room | agrupar sockets |
| Broadcast | enviar para múltiplos clientes |
| ACK | confirmar tratamento de evento |
| Namespace | separar lógica de conexão |
| Adapter | coordenar distribuição de eventos |
| Histórico | manter mensagens anteriores |

---

# Room x namespace

| Room | Namespace |
|------|-----------|
| grupo dentro de namespace | canal lógico de conexão |
| entrada e saída frequentes | separação maior de aplicação |
| cliente não acessa diretamente sua lista | cliente conecta ao caminho do namespace |
| ideal para salas, usuários e documentos | ideal para módulos como `/admin` e `/chat` |

---

# Emit x broadcast x ACK

| Recurso | Pergunta respondida |
|---------|---------------------|
| `socket.emit` | enviar para este socket? |
| `io.emit` | enviar para todos? |
| `io.to(room).emit` | enviar para todos da room? |
| `socket.to(room).emit` | enviar para os outros da room? |
| acknowledgement | servidor tratou o evento conforme o contrato? |

---

# Exemplo prático: acompanhamento de pedido

```text
1. Usuário autentica.
2. Socket entra em usuario:42.
3. Sistema processa pedido 900.
4. Backend persiste novo estado.
5. Backend emite pedido:atualizado para usuario:42.
6. Interface atualiza imediatamente.
7. Se o usuário estava offline, consulta estado atual pela API ao voltar.
```

```text
Banco de dados
      |
      | estado oficial
      v
Backend
      |
      | Socket.IO: pedido:atualizado
      v
Room usuario:42
      |
      v
Navegador online
```

O banco guarda o estado oficial. Socket.IO acelera a atualização da interface.

---

# Resumo

| Recurso | Resolve |
|---------|---------|
| WebSocket | comunicação bidirecional persistente |
| Socket.IO | eventos, reconexão, rooms e ACKs |
| Express | páginas e APIs HTTP |
| `createServer(app)` | compartilhar servidor HTTP |
| `socket.emit/on` | enviar e receber eventos |
| `io.to(room)` | broadcast segmentado |
| acknowledgement | resposta associada ao evento |
| timeout | limitar espera por confirmação |
| `socket.data` | estado temporário da conexão |
| `fetchSockets()` | consultar participantes |
| histórico limitado | mostrar mensagens anteriores sem crescer indefinidamente |
| adapter Redis | distribuir eventos entre instâncias |

---

# Fluxo mental

```text
Preciso apenas de requisição e resposta?
              |
             sim
              |
              v
             HTTP

Preciso receber atualizações do servidor?
              |
      +-------+-------+
      |               |
uma direção       duas direções
      |               |
      v               v
     SSE          WebSocket
                      |
                      v
Preciso de rooms, eventos e reconexão prontos?
                      |
                     sim
                      |
                      v
                  Socket.IO
                      |
          +-----------+-----------+
          |                       |
      cliente online         cliente offline
          |                       |
          v                       v
    recebe broadcast       precisa sincronizar
                                  |
                                  v
                         API ou armazenamento

Preciso manter mensagens depois do restart?
                      |
                     sim
                      |
                      v
            banco ou sistema durável
```

---

# Referências

- Documentação oficial do Socket.IO: https://socket.io/docs/v4/
- Inicialização do servidor: https://socket.io/docs/v4/server-initialization/
- Emissão de eventos: https://socket.io/docs/v4/emitting-events/
- Broadcasting: https://socket.io/docs/v4/broadcasting-events/
- Rooms: https://socket.io/docs/v4/rooms/
- Namespaces: https://socket.io/docs/v4/namespaces/
- Middlewares: https://socket.io/docs/v4/middlewares/
- Entrega de mensagens: https://socket.io/docs/v4/delivery-guarantees/
- Reconexão do cliente: https://socket.io/docs/v4/client-options/
- Uso com múltiplos nós: https://socket.io/docs/v4/using-multiple-nodes/
- Redis Adapter: https://socket.io/docs/v4/redis-adapter/
- API do servidor: https://socket.io/docs/v4/server-api/
- API do cliente: https://socket.io/docs/v4/client-api/
- Express: https://expressjs.com/
- Arquivos estáticos no Express: https://expressjs.com/en/starter/static-files.html
- WebSocket API: https://developer.mozilla.org/docs/Web/API/WebSocket
- Server-Sent Events: https://developer.mozilla.org/docs/Web/API/Server-sent_events


---
