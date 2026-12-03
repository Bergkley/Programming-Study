import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { criarTopologia, TOPOLOGIA } from "../src/topologia.js";

function criarCanalFalso() {
  const chamadas = [];
  const registrar = (metodo) => async (...argumentos) => {
    chamadas.push({ metodo, argumentos });
  };

  return {
    chamadas,
    assertExchange: registrar("assertExchange"),
    assertQueue: registrar("assertQueue"),
    bindQueue: registrar("bindQueue"),
  };
}

describe("criarTopologia", () => {
  it("declara as exchanges principal e de dead-letter", async () => {
    const channel = criarCanalFalso();

    await criarTopologia(channel);

    const exchanges = channel.chamadas.filter(
      ({ metodo }) => metodo === "assertExchange",
    );

    assert.deepEqual(exchanges, [
      {
        metodo: "assertExchange",
        argumentos: [TOPOLOGIA.exchangeEventos, "topic", { durable: true }],
      },
      {
        metodo: "assertExchange",
        argumentos: [TOPOLOGIA.exchangeDeadLetter, "direct", { durable: true }],
      },
    ]);
  });

  it("configura a fila de pedidos para enviar falhas à DLQ", async () => {
    const channel = criarCanalFalso();

    await criarTopologia(channel);

    const declaracao = channel.chamadas.find(
      ({ metodo, argumentos }) =>
        metodo === "assertQueue" && argumentos[0] === TOPOLOGIA.filaPedidos,
    );

    assert.deepEqual(declaracao.argumentos[1].arguments, {
      "x-dead-letter-exchange": TOPOLOGIA.exchangeDeadLetter,
      "x-dead-letter-routing-key": TOPOLOGIA.rotaDeadLetter,
    });
  });

  it("liga pedidos por pedido.* e auditoria por #", async () => {
    const channel = criarCanalFalso();

    await criarTopologia(channel);

    const bindings = channel.chamadas
      .filter(({ metodo }) => metodo === "bindQueue")
      .map(({ argumentos }) => argumentos);

    assert.ok(
      bindings.some(
        ([fila, exchange, rota]) =>
          fila === TOPOLOGIA.filaPedidos &&
          exchange === TOPOLOGIA.exchangeEventos &&
          rota === "pedido.*",
      ),
    );
    assert.ok(
      bindings.some(
        ([fila, exchange, rota]) =>
          fila === TOPOLOGIA.filaAuditoria &&
          exchange === TOPOLOGIA.exchangeEventos &&
          rota === "#",
      ),
    );
  });
});
