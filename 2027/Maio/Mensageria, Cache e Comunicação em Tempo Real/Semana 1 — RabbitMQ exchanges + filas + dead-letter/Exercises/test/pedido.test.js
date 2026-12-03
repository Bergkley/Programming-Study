import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { criarPedido, processarPedido } from "../src/pedido.js";

describe("processarPedido", () => {
  it("processa um pedido válido", () => {
    const pedido = criarPedido();

    assert.deepEqual(processarPedido(pedido), {
      pedidoId: pedido.id,
      status: "processado",
    });
  });

  it("gera a falha usada para demonstrar a DLQ", () => {
    const pedido = criarPedido({ deveFalhar: true });

    assert.throws(() => processarPedido(pedido), /Falha simulada/);
  });

  it("rejeita mensagens sem id", () => {
    assert.throws(() => processarPedido({}), /id ausente/);
  });
});
