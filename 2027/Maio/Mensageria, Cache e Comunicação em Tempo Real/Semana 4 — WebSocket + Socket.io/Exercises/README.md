# Laboratório WebSocket + Socket.IO com Express

Ambiente visual para aprender comunicação bidirecional em tempo real. O Express entrega a página e duas rotas HTTP; o Socket.IO reutiliza o mesmo servidor HTTP para manter os clientes conectados e trocar eventos.

## Fluxo geral

```text
Navegador A                            Navegador B
Socket.IO Client                       Socket.IO Client
      |                                      |
      +---------- conexão persistente -------+
                         |
                Servidor HTTP do Node.js
                  /                 \
             Express              Socket.IO
          página e APIs      eventos, salas e broadcast
```

O projeto representa um chat apenas para tornar os conceitos visíveis. As mensagens ficam somente em memória e não são armazenadas.

## Conceitos demonstrados

- **Conexão persistente:** cliente e servidor continuam conectados depois que a página carrega.
- **Evento:** mensagem nomeada, como `mensagem:enviar` ou `sala:entrar`.
- **Emit:** envio de um evento com dados.
- **Listener:** função que reage quando um evento chega.
- **Broadcast:** envio de um evento para vários clientes conectados.
- **Sala:** grupo lógico que recebe somente os eventos destinados a ele.
- **Acknowledgement:** callback que confirma que o servidor recebeu e tratou o evento.
- **Reconexão:** tentativa automática do Socket.IO quando a conexão cai inesperadamente.
- **Transporte:** conexão usada pelo Engine.IO; normalmente começa com polling e tenta atualizar para WebSocket.
- **Histórico:** as 50 mensagens mais recentes de cada sala são mantidas em memória.

## WebSocket x Socket.IO

| WebSocket | Socket.IO |
|-----------|-----------|
| É um protocolo padronizado. | É uma biblioteca e possui protocolo próprio. |
| Trabalha com mensagens de texto ou binárias. | Trabalha com eventos nomeados e dados serializáveis. |
| Reconexão e salas precisam ser implementadas. | Oferece reconexão, salas, broadcast e acknowledgements. |
| Um cliente WebSocket nativo consegue se conectar. | Exige um cliente Socket.IO compatível. |

Socket.IO pode usar WebSocket como transporte, mas não é um servidor WebSocket puro. Um cliente WebSocket nativo não entende automaticamente os eventos do Socket.IO.

## Express e Socket.IO juntos

Sim, Express pode ser usado. A diferença importante é que o Socket.IO precisa receber o servidor HTTP criado manualmente:

```text
Express app
    ↓
createServer(app)
    ↓
new Server(servidorHttp)
    ↓
servidorHttp.listen(3000)
```

Não usamos `app.listen()` porque isso criaria outro servidor HTTP separado daquele que foi entregue ao Socket.IO.

## Executar

Pré-requisitos:

- Node.js 20 ou superior
- npm

Abra um terminal na pasta `Exercises` e execute:

```bash
npm install
npm start
```

Para reiniciar automaticamente durante alterações:

```bash
npm run dev
```

Abra <http://localhost:3000>.

## Experiência 1: conexão e transporte

1. Informe um nome e a sala `geral`.
2. Clique em **Conectar e entrar**.
3. Observe o Socket ID e o transporte no painel lateral.
4. Observe o transporte mudar de `polling` para `websocket`, quando o upgrade estiver disponível.

Cada aba recebe um Socket ID diferente porque representa uma conexão diferente.

Ao entrar, o cliente recebe primeiro o evento `sala:historico`. Ele contém até 50 mensagens anteriores daquela sala. Mensagens de outras salas não são incluídas.

## Experiência 2: broadcast na mesma sala

1. Abra uma segunda aba em <http://localhost:3000>.
2. Entre como `Bruno` na sala `geral`.
3. Envie mensagens nas duas abas.

Fluxo:

```text
Ana emite mensagem:enviar
          ↓
Servidor valida e cria a mensagem
          ↓
io.to("geral").emit("mensagem:nova")
          ↓
Ana e Bruno recebem a mesma mensagem
```

## Experiência 3: salas isoladas

1. Deixe uma aba na sala `geral`.
2. Na outra aba, entre na sala `suporte`.
3. Envie uma mensagem.

Clientes da sala `geral` não recebem eventos enviados para `suporte`.

```text
Sala geral:   Ana, Carlos  ← recebe somente eventos de geral
Sala suporte: Bruno        ← recebe somente eventos de suporte
```

## Experiência 4: acknowledgement

Ao enviar uma mensagem, o cliente envia um callback junto com o evento. Depois de validar e publicar a mensagem, o servidor chama esse callback com o ID criado.

```text
Cliente -- mensagem:enviar --> Servidor
Cliente <-- { ok, mensagemId } -- Servidor
```

O acknowledgement acontece por meio do callback passado em `socket.emit()`. O timeout é de cinco segundos: se o servidor não confirmar nesse período, a interface informa que a mensagem não foi confirmada.

## Experiência 5: indicador de digitação e desconexão

Enquanto uma pessoa digita, as outras pessoas da mesma sala recebem `usuario:digitando`. Esse evento usa `socket.to(sala)`, portanto não volta para o próprio remetente.

Ao fechar uma aba ou clicar em **Desconectar**, o servidor recebe `disconnect`, avisa a sala e atualiza a lista de participantes.

## Rotas HTTP do Express

```text
GET http://localhost:3000/api/status
GET http://localhost:3000/api/salas
```

- `/api/status`: mostra a quantidade de conexões atuais.
- `/api/salas`: mostra as salas e a quantidade de participantes.

Essas são requisições HTTP comuns. As mensagens do chat usam a conexão persistente do Socket.IO.

## Eventos do laboratório

| Direção | Evento | Objetivo |
|---------|--------|----------|
| Servidor → cliente | `conexao:pronta` | informa Socket ID e transporte |
| Cliente → servidor | `sala:entrar` | adiciona o socket a uma sala |
| Cliente → servidor | `mensagem:enviar` | envia uma mensagem com acknowledgement |
| Servidor → cliente | `mensagem:nova` | distribui uma mensagem para a sala |
| Servidor → cliente | `sala:historico` | entrega mensagens anteriores ao novo participante |
| Servidor → cliente | `sala:usuarios` | atualiza a lista de participantes |
| Duas direções | `usuario:digitando` | compartilha o estado de digitação |
| Interno | `disconnect` | informa que a conexão terminou |

## Arquivos

- `src/servidor.js`: configura Express, servidor HTTP, Socket.IO, salas e eventos.
- `src/chat.js`: valida nomes, salas e mensagens.
- `public/index.html`: interface do laboratório.
- `public/app.js`: cliente Socket.IO do navegador.
- `public/style.css`: estilos da interface.
- `test/chat.test.js`: testes das regras que não dependem de rede.

## Testes

```bash
npm test
```

## Desafios

1. Crie uma terceira sala chamada `pedidos`.
2. Adicione o horário completo nas mensagens.
3. Implemente uma mensagem privada usando o Socket ID.
4. Guarde as últimas mensagens em memória e envie o histórico ao entrar.
5. Troque o armazenamento em memória pelo Redis.
6. Use o Redis Adapter para estudar vários servidores Socket.IO.

Este ambiente usa um único processo e não possui autenticação ou banco de dados. Ele foi criado para aprendizagem local, não para produção.

O histórico existe somente na memória do processo. Ao reiniciar o servidor, as mensagens são apagadas. Para persistência real, o próximo passo seria salvar o histórico no Redis, em um banco de dados ou em outra solução durável.
