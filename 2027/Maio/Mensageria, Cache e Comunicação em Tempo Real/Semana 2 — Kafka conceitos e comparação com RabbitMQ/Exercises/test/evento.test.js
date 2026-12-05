import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { criarEventoPedido, serializarEvento } from "../src/evento.js";

describe("evento de pedido", () => {
  it("cria um evento com os campos principais", () => {
    const evento = criarEventoPedido({ clienteId: "cliente-7", sequencia: 2 });

    assert.equal(evento.tipo, "pedido.criado");
    assert.equal(evento.clienteId, "cliente-7");
    assert.equal(evento.sequencia, 2);
    assert.ok(evento.id);
    assert.ok(evento.pedidoId);
  });

  it("usa clienteId como chave para preservar ordem por cliente", () => {
    const evento = criarEventoPedido({ clienteId: "cliente-3" });
    const mensagem = serializarEvento(evento);

    assert.equal(mensagem.key, "cliente-3");
    assert.deepEqual(JSON.parse(mensagem.value), evento);
    assert.deepEqual(mensagem.headers, { tipo: "pedido.criado", versao: "1" });
  });

  it("rejeita clienteId vazio", () => {
    assert.throws(
      () => criarEventoPedido({ clienteId: "  " }),
      /clienteId não pode ser vazio/,
    );
  });
});
