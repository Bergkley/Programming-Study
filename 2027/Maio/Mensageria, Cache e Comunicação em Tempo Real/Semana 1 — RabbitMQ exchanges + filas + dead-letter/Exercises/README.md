# Laboratório RabbitMQ: exchanges, filas e dead-letter

Ambiente pequeno para visualizar o caminho de uma mensagem no RabbitMQ. O exemplo representa eventos de uma loja e usa somente Node.js, `amqplib` e um container RabbitMQ.

## O que você vai observar

```text
publicar.js
    |
    | routing key: pedido.criado ou pagamento.aprovado
    v
[loja.eventos] (exchange topic)
    | pedido.*                         | #
    v                                  v
[pedidos.processar]               [auditoria.eventos]
    |
    | NACK + requeue=false
    v
[loja.dlx] (exchange direct)
    | pedido.falhou
    v
[pedidos.dlq]
```

- **Producer:** publica uma mensagem em uma exchange; ele não conhece as filas.
- **Exchange:** roteia a mensagem usando a routing key e os bindings.
- **Queue:** armazena a mensagem até um consumer tratá-la.
- **Binding:** regra que liga uma fila a uma exchange. Em uma exchange `topic`, `*` representa uma palavra e `#` representa zero ou mais palavras.
- **ACK:** confirma que a mensagem foi tratada; o RabbitMQ pode removê-la da fila.
- **NACK:** informa que o processamento falhou. Com `requeue=false`, a configuração de dead-letter envia a mensagem para a DLQ.
- **DLQ:** fila separada para inspecionar mensagens problemáticas sem travar o fluxo normal.

## Pré-requisitos

- Node.js 20 ou superior
- Docker com Docker Compose

## Executar o laboratório

Abra um terminal nesta pasta e instale as dependências:

```bash
npm install
docker compose up -d
npm run setup
```

O painel do RabbitMQ ficará em <http://localhost:15672>:

- usuário: `estudante`
- senha: `estudante`

### 1. Caminho feliz: publicar e confirmar com ACK

No terminal 1, inicie o consumer:

```bash
npm run consumir
```

No terminal 2, publique um pedido:

```bash
npm run publicar
```

O consumer exibe `[ACK]`, confirmando o processamento.

### 2. Dead-letter: rejeitar com NACK

Mantenha o consumer aberto e publique um pedido preparado para falhar:

```bash
npm run publicar -- falhar
```

O consumer usa `nack(..., false, false)`. A mensagem sai de `pedidos.processar`, passa por `loja.dlx` e chega a `pedidos.dlq`. Leia e confirme uma mensagem da DLQ com:

```bash
npm run dlq
```

> `npm run dlq` retira uma mensagem da DLQ porque envia um ACK depois de exibi-la. Para apenas observar, use a aba **Queues and Streams** do painel web.

### 3. Um evento, bindings diferentes

No terminal 1, inicie a auditoria:

```bash
npm run auditar
```

No terminal 2, publique dois tipos de evento:

```bash
npm run publicar
npm run publicar -- pagamento
```

`auditoria.eventos` recebe ambos porque está ligada com `#`. `pedidos.processar` recebe apenas `pedido.criado` porque seu binding é `pedido.*`.

## Arquivos principais

- `src/topologia.js`: declara exchanges, filas e bindings.
- `src/publicar.js`: producer e exemplos de routing keys.
- `src/consumir-pedidos.js`: consumer com ACK e NACK.
- `src/auditar-eventos.js`: demonstra a mesma exchange entregando para outra fila.
- `src/ler-dlq.js`: inspeciona e confirma uma mensagem da DLQ.

## Comandos úteis

```bash
npm test                 # testa a regra que decide sucesso ou falha
docker compose logs -f   # acompanha os logs do RabbitMQ
docker compose down      # para o container e preserva os dados
docker compose down -v   # para e apaga filas, exchanges e mensagens deste lab
```

## Desafios para continuar estudando

1. Crie a routing key `pedido.cancelado` e veja quais filas recebem o evento.
2. Troque o binding `pedido.*` por `pedido.criado` e compare o resultado.
3. Adicione um segundo consumer de pedidos e observe o RabbitMQ alternar mensagens entre eles.
4. Em `consumir-pedidos.js`, troque temporariamente o último argumento do `nack` para `true` e observe por que isso cria um loop de reentrega.

As credenciais deste projeto são deliberadamente simples e servem apenas para desenvolvimento local.
