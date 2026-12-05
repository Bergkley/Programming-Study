# Laboratório Kafka: tópicos, partições, offsets e consumer groups

Ambiente pequeno para observar como o Apache Kafka armazena eventos em um log distribuído. O exemplo representa eventos de pedidos e usa Node.js, o cliente JavaScript da Confluent, um broker Kafka em modo KRaft e a interface Kafbat UI.

## O que você vai observar

```text
Producer
   |
   | key=clienteId
   v
Tópico pedidos.eventos
   |
   +-- Partição 0: offsets 0, 1, 2...
   +-- Partição 1: offsets 0, 1, 2...
   +-- Partição 2: offsets 0, 1, 2...
             |
             +--> grupo processadores-pedidos
             |       +--> Consumer A
             |       +--> Consumer B
             |
             +--> grupo auditoria-pedidos
                     +--> sua própria leitura e seus próprios offsets
```

- **Tópico:** categoria onde os eventos são registrados.
- **Partição:** log ordenado que permite distribuir armazenamento e processamento.
- **Offset:** posição de um registro dentro de uma partição.
- **Chave:** ajuda a escolher a partição; a mesma chave permanece na mesma partição.
- **Consumer group:** consumers do mesmo grupo dividem as partições.
- **Grupos diferentes:** cada grupo lê os eventos de forma independente.
- **Replay:** mover o offset para trás permite reler eventos que continuam no tópico.

## Pré-requisitos

- Node.js 20 ou superior
- Docker Desktop com Docker Compose

## Iniciar o laboratório

Abra um terminal nesta pasta:

```bash
npm install
docker compose up -d --wait
npm run setup
```

Interfaces locais:

- Kafka para as aplicações: `localhost:9092`
- Kafbat UI no navegador: <http://localhost:8080>

Na interface, entre em **Topics > pedidos.eventos** para visualizar partições e mensagens. Em **Consumers**, observe grupos e lag.

## 1. Publicar e visualizar um evento

```bash
npm run publicar
```

Informe outra chave acrescentando o cliente:

```bash
npm run publicar -- cliente-2
```

O terminal mostra a partição e o offset escolhidos.

## 2. Chaves e ordem por partição

Publique doze eventos usando quatro chaves repetidas:

```bash
npm run publicar:lote
npm run status
```

Abra as mensagens na interface e compare `Key`, `Partition` e `Offset`. Eventos do mesmo cliente usam a mesma chave e chegam à mesma partição, preservando a ordem dentro dela. Kafka não oferece uma ordem global entre todas as partições.

## 3. Um consumer group

No terminal 1:

```bash
npm run consumir
```

Esse consumer usa o grupo `processadores-pedidos`. Na primeira execução, ele lê desde o começo. Depois, o grupo continua a partir de seus offsets confirmados.

Publique mais eventos no terminal 2:

```bash
npm run publicar:lote
```

## 4. Dois consumers no mesmo grupo

Mantenha o terminal 1 aberto e execute em outro terminal:

```bash
npm run consumir
```

Os dois processos possuem o mesmo `groupId`, por isso dividem as três partições. Uma partição pertence a apenas um consumer por vez dentro do mesmo grupo.

Com três partições:

- até três consumers podem trabalhar em paralelo;
- um quarto consumer do mesmo grupo fica sem partição enquanto os outros estiverem ativos;
- se um consumer sair, o grupo faz um rebalanceamento.

## 5. Outro grupo recebe os mesmos eventos

Em outro terminal:

```bash
npm run auditar
```

Esse comando usa o grupo `auditoria-pedidos`. Ele possui offsets independentes e pode ler todos os eventos, mesmo que `processadores-pedidos` já os tenha processado.

Você também pode escolher qualquer grupo:

```bash
npm run consumir -- meu-grupo
```

## 6. Replay de eventos

Execute:

```bash
npm run reprocessar
```

O comando cria um consumer group novo com um nome como `replay-pedidos-1764880000000`. Como o grupo ainda não possui offsets e `fromBeginning` está ativo, ele lê todos os eventos ainda retidos no tópico. O grupo original e seus offsets não são alterados.

Para escolher um nome específico para o grupo de replay:

```bash
npm run reprocessar -- replay-aula-1
```

## Kafka x RabbitMQ neste estudo

| RabbitMQ | Kafka |
|----------|-------|
| Exchange roteia mensagens para filas. | Producer grava eventos em tópicos particionados. |
| ACK normalmente remove a mensagem da fila. | Consumo avança o offset; o evento continua no log durante a retenção. |
| Duas filas recebem cópias independentes. | Dois consumer groups leem o mesmo log independentemente. |
| Vários consumers de uma fila dividem mensagens. | Consumers do mesmo grupo dividem partições. |
| Routing keys e bindings controlam destinos. | Chaves controlam a escolha da partição. |
| Muito usado para filas de trabalho e roteamento flexível. | Muito usado para eventos, replay, integração e alto volume. |

Essa comparação ajuda a formar um modelo mental, mas os produtos não são equivalentes e ambos oferecem recursos além desta introdução.

## Arquivos principais

- `compose.yaml`: Kafka 4.4 em KRaft e a interface Kafbat UI.
- `src/configurar.js`: cria explicitamente o tópico com três partições.
- `src/publicar.js`: publica um evento e mostra partição e offset.
- `src/publicar-lote.js`: demonstra chaves repetidas e distribuição entre partições.
- `src/consumir.js`: consome eventos usando um `groupId` configurável.
- `src/inspecionar.js`: mostra partições, offsets finais e consumer groups.
- `src/reprocessar.js`: cria um grupo novo para demonstrar replay desde o início.

## Comandos úteis

```bash
npm test
npm run status
docker compose ps
docker compose logs -f kafka
docker compose down
docker compose down -v
```

`docker compose down` preserva os eventos no volume. `docker compose down -v` remove o volume e todo o estado deste laboratório.

## Desafios

1. Execute três consumers do mesmo grupo e identifique qual partição cada um recebeu.
2. Inicie um quarto consumer do mesmo grupo e observe que ele não recebe partição.
3. Publique vários eventos com `cliente-1` e confirme que ficam na mesma partição.
4. Crie outro tópico chamado `pagamentos.eventos`.
5. Altere o grupo e observe que o novo grupo consegue ler eventos antigos.
6. Compare o que acontece ao consumir uma mensagem no RabbitMQ e um evento no Kafka.

Este ambiente usa um broker e fator de replicação 1 apenas para aprendizagem local. Produção exige uma arquitetura diferente, com múltiplos brokers, replicação, segurança e monitoramento.
