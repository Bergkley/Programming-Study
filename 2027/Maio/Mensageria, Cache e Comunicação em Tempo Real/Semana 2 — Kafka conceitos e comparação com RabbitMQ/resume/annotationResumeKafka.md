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
