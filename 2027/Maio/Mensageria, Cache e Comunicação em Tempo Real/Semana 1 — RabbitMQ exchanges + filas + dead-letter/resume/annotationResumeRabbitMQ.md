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
