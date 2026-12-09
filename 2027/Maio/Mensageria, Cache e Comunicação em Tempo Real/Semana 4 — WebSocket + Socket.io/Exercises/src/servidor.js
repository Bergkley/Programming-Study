import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import express from "express";
import { Server } from "socket.io";
import {
  criarMensagem,
  HistoricoSalas,
  normalizarMensagem,
  validarEntrada
} from "./chat.js";

const PORTA = Number(process.env.PORT ?? 3000);
const pastaAtual = path.dirname(fileURLToPath(import.meta.url));
const pastaPublica = path.resolve(pastaAtual, "../public");

const app = express();
const servidorHttp = createServer(app);
const io = new Server(servidorHttp);
const historico = new HistoricoSalas(50);

app.use(express.static(pastaPublica));

app.get("/api/status", (requisicao, resposta) => {
  resposta.json({
    aplicacao: "Laboratório Socket.IO",
    conexoes: io.engine.clientsCount,
    porta: PORTA
  });
});

app.get("/api/salas", (requisicao, resposta) => {
  const namespace = io.of("/");
  const salas = [...namespace.adapter.rooms.entries()]
    .filter(([nome]) => !namespace.sockets.has(nome))
    .map(([nome, sockets]) => ({
      nome,
      participantes: sockets.size,
      mensagensArmazenadas: historico.quantidade(nome)
    }));

  resposta.json({ salas });
});

async function atualizarUsuarios(sala) {
  const sockets = await io.in(sala).fetchSockets();
  const usuarios = sockets
    .map((socket) => socket.data.usuario)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));

  io.to(sala).emit("sala:usuarios", { sala, usuarios });
}

function mensagemDoSistema(texto, sala) {
  return criarMensagem({
    tipo: "sistema",
    usuario: "Sistema",
    texto,
    sala,
    socketId: "servidor"
  });
}

io.on("connection", (socket) => {
  console.log(`Conectado: ${socket.id}`);

  socket.emit("conexao:pronta", {
    socketId: socket.id,
    transporte: socket.conn.transport.name
  });

  socket.on("sala:entrar", async (dados, callback = () => {}) => {
    const entrada = validarEntrada(dados);

    if (!entrada.ok) {
      callback(entrada);
      return;
    }

    const salaAnterior = socket.data.sala;
    const usuarioAnterior = socket.data.usuario;

    if (salaAnterior && salaAnterior !== entrada.sala) {
      await socket.leave(salaAnterior);
      socket.to(salaAnterior).emit(
        "mensagem:nova",
        mensagemDoSistema(`${usuarioAnterior} saiu da sala.`, salaAnterior)
      );
      await atualizarUsuarios(salaAnterior);
    }

    socket.data.usuario = entrada.usuario;
    socket.data.sala = entrada.sala;
    await socket.join(entrada.sala);

    socket.emit("sala:historico", {
      sala: entrada.sala,
      mensagens: historico.listar(entrada.sala)
    });

    socket.to(entrada.sala).emit(
      "mensagem:nova",
      mensagemDoSistema(`${entrada.usuario} entrou na sala.`, entrada.sala)
    );
    socket.emit(
      "mensagem:nova",
      mensagemDoSistema(`Você entrou na sala ${entrada.sala}.`, entrada.sala)
    );

    await atualizarUsuarios(entrada.sala);

    callback({
      ok: true,
      usuario: entrada.usuario,
      sala: entrada.sala,
      socketId: socket.id
    });
  });

  socket.on("mensagem:enviar", (dados, callback = () => {}) => {
    const texto = normalizarMensagem(dados?.texto);
    const { usuario, sala } = socket.data;

    if (!usuario || !sala) {
      callback({ ok: false, erro: "Entre em uma sala antes de enviar mensagens." });
      return;
    }

    if (!texto) {
      callback({ ok: false, erro: "A mensagem não pode estar vazia." });
      return;
    }

    const mensagem = criarMensagem({
      usuario,
      texto,
      sala,
      socketId: socket.id
    });

    historico.adicionar(mensagem);
    io.to(sala).emit("mensagem:nova", mensagem);
    callback({ ok: true, mensagemId: mensagem.id, recebidaEm: new Date().toISOString() });
  });

  socket.on("usuario:digitando", (dados) => {
    const { usuario, sala } = socket.data;

    if (!usuario || !sala) {
      return;
    }

    socket.to(sala).emit("usuario:digitando", {
      usuario,
      ativo: Boolean(dados?.ativo)
    });
  });

  socket.on("disconnect", async (motivo) => {
    const { usuario, sala } = socket.data;
    console.log(`Desconectado: ${socket.id} (${motivo})`);

    if (!usuario || !sala) {
      return;
    }

    io.to(sala).emit(
      "mensagem:nova",
      mensagemDoSistema(`${usuario} desconectou.`, sala)
    );
    await atualizarUsuarios(sala);
  });
});

servidorHttp.listen(PORTA, () => {
  console.log(`Servidor disponível em http://localhost:${PORTA}`);
});

function finalizar() {
  io.close(() => {
    console.log("Servidor encerrado.");
  });
}

process.once("SIGINT", finalizar);
process.once("SIGTERM", finalizar);

