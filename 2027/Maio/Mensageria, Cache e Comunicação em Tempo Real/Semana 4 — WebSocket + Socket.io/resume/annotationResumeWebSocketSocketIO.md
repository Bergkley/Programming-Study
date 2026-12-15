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
