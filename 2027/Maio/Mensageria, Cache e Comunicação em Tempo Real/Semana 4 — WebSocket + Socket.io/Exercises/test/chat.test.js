import assert from "node:assert/strict";
import { test } from "node:test";
import {
  criarMensagem,
  HistoricoSalas,
  normalizarMensagem,
  normalizarSala,
  validarEntrada
} from "../src/chat.js";

test("normaliza o nome da sala", () => {
  assert.equal(normalizarSala(" Sala de Estudos "), "sala-de-estudos");
});

test("rejeita nome ou sala muito curtos", () => {
  assert.equal(validarEntrada({ usuario: "A", sala: "geral" }).ok, false);
  assert.equal(validarEntrada({ usuario: "Ana", sala: "x" }).ok, false);
});

test("limita o tamanho da mensagem", () => {
  assert.equal(normalizarMensagem("a".repeat(400)).length, 300);
});

test("cria uma mensagem com metadados", () => {
  const mensagem = criarMensagem({
    usuario: "Ana",
    texto: "Olá",
    sala: "geral",
    socketId: "socket-1"
  });

  assert.equal(mensagem.usuario, "Ana");
  assert.equal(mensagem.texto, "Olá");
  assert.equal(mensagem.sala, "geral");
  assert.ok(mensagem.id);
  assert.ok(mensagem.enviadaEm);
});

test("mantém históricos separados por sala", () => {
  const historico = new HistoricoSalas();
  const mensagemGeral = criarMensagem({
    usuario: "Ana",
    texto: "Mensagem geral",
    sala: "geral",
    socketId: "socket-1"
  });
  const mensagemSuporte = criarMensagem({
    usuario: "Bruno",
    texto: "Mensagem suporte",
    sala: "suporte",
    socketId: "socket-2"
  });

  historico.adicionar(mensagemGeral);
  historico.adicionar(mensagemSuporte);

  assert.deepEqual(historico.listar("geral"), [mensagemGeral]);
  assert.deepEqual(historico.listar("suporte"), [mensagemSuporte]);
});

test("descarta mensagens antigas ao atingir o limite", () => {
  const historico = new HistoricoSalas(2);

  for (const texto of ["primeira", "segunda", "terceira"]) {
    historico.adicionar(criarMensagem({
      usuario: "Ana",
      texto,
      sala: "geral",
      socketId: "socket-1"
    }));
  }

  assert.deepEqual(
    historico.listar("geral").map((mensagem) => mensagem.texto),
    ["segunda", "terceira"]
  );
});

