import { randomUUID } from "node:crypto";

export function criarPedido({ deveFalhar = false } = {}) {
  return {
    id: randomUUID(),
    produto: "Livro sobre mensageria",
    quantidade: 1,
    deveFalhar,
    criadoEm: new Date().toISOString(),
  };
}

export function processarPedido(pedido) {
  if (!pedido || typeof pedido.id !== "string") {
    throw new Error("Pedido inválido: id ausente");
  }

  if (pedido.deveFalhar === true) {
    throw new Error("Falha simulada para estudar a dead-letter queue");
  }

  return { pedidoId: pedido.id, status: "processado" };
}
